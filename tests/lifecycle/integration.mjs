import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const pg=new PGlite();
const read=f=>readFileSync(new URL(f,import.meta.url),'utf8');
const exec=q=>pg.exec(q);
const scalar=async(q,params=[])=>Object.values((await pg.query(q,params)).rows[0])[0];
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const admin=(a,p={})=>scalar('select public.admin_accounts($1,$2::jsonb)',[a,JSON.stringify(p)]);
const worker=(a,p={})=>scalar('select public.account_cleanup_worker($1,$2::jsonb)',[a,JSON.stringify(p)]);
const review=(kind,n)=>admin('preview',{kind,id:id(n)});
const act=(a,p,delta={})=>admin(a,{kind:p.kind,id:p.id,token:p.token,confirmation:p.challenge,reason:'testing',...delta});
const size=async(t,n)=>assert.equal(await scalar('select count(*)::int from '+t),n,t);
const login=(n,s=n)=>exec("set mock.user_id='"+id(n)+"';set mock.session_id='"+id(s)+"'");
before(async()=>{
 await exec(read('fixture.sql'));
 await exec(read('../../sql/20261213213731_account_lifecycle.sql'));
 await exec(read('../../sql/20261214165000_account_email_block.sql'));
 await exec(read('../../sql/20261214173000_admin_account_profile_edit.sql'));
 await exec(read('seed.sql'));
 await exec(read('../../sql/20261217203708_business_item_checkout_links.sql').split('CREATE OR REPLACE FUNCTION private.launch_content_guard')[0]);
 await exec(read('../../sql/20261220190500_item_packages.sql').split('-- Extend the installed functions')[0]);
 await exec(read('../../sql/20261221111800_item_package_procedures.sql'));
 await exec(read("../../sql/20261221163500_quick_packages.sql"));
 await exec(read('../../sql/20261220195000_item_photos.sql').split('-- Update installed functions')[0]);

 await exec('create schema cron;create table cron.job(jobid bigint,jobname text);create table cron.job_run_details(jobid bigint,start_time timestamptz,status text)');
 await exec(read('../../sql/20261213230000_issue_centre.sql'));
 await exec(read('../../sql/20261213230100_issue_centre_hardening.sql'));
 await exec(read('../../sql/20261222085000_media_cleanup.sql'));

});
after(()=>pg.close());
function scenario(title,fn){test(title,async()=>{
 await exec('begin');
 try{await fn()}finally{await exec('rollback')}
})}
scenario('active admin only, paginated directory filters, no worker rights',async()=>{
 assert.equal((await admin('list',{kind:'business',query:'one'})).rows.length,1);
 assert.equal((await admin('list',{kind:'person'})).rows.length,5);
 assert.equal(await scalar("select has_function_privilege('anon','public.admin_accounts(text,jsonb)','execute')"),false);
 assert.equal(await scalar("select has_function_privilege('authenticated','private.account_erase_person(uuid,uuid)','execute')"),false);
 await assert.rejects(worker('take'),/Worker only/);
});
scenario('ordinary login denied',async()=>{await login(32);await assert.rejects(review('person',32),/administrator/)});
scenario('expired admin session denied',async()=>{
 await exec("update auth.sessions set not_after=now()-interval '1 minute'");await assert.rejects(review('person',32),/administrator/)
});
scenario('deletion never accepts a stale impact preview',async()=>{
 const p=await review('business',4);
 await exec("insert into items(id,business_id) values(gen_random_uuid(),'"+id(4)+"')");
 await assert.rejects(act('delete',p),/changed/);
});
scenario('incorrect challenge fails',async()=>await assert.rejects(act('delete',await review('business',4),{confirmation:'DELETE'}),/blocked/));
scenario('wrong target rejected even with correct token',async()=>await assert.rejects(act('suspend',await review('business',4),{id:id(5)}),/changed/));
scenario('business suspension and restore preserve catalogue and prior state',async()=>{
 await exec("update businesses set access_status='paused' where slug='one'");
 await act('suspend',await review('business',4));
 assert.equal((await review('business',4)).status,'suspended');
 assert.equal((await act('restore',await review('business',4))).status,'paused');
 await size('items',2);await size('private.account_holds',0);
});
scenario('affiliate suspension and restoration never approve pending application',async()=>{
 await exec("update private.affiliate_accounts set status='pending'");
 await act('suspend',await review('affiliate',11));
 assert.equal((await act('restore',await review('affiliate',11))).status,'pending');
 await size('private.affiliate_referrals',1);
});
scenario('suspend login, revoke sessions and restore only our own ban',async()=>{
 await act('suspend',await review('person',32));
 await size("auth.sessions where user_id='"+id(32)+"'",0);
 await act('restore',await review('person',32));
 await size('auth.users where banned_until is not null',0);
});
scenario('admin and all shared identities are protected',async()=>{
 for(const n of [1,2,3,31])assert.ok(['administrator','shared_login'].includes((await review('person',n)).blocked));
 await assert.rejects(act('delete',await review('person',2)),/Protected/);
});
scenario('visitor self-delete rejects affiliate even with valid session',async()=>{
 await login(2,16);await assert.rejects(exec('select private.delete_visitor_account()'),/Separate deletion/);
});
scenario('standalone visitor self-delete keeps boolean contract',async()=>{
 await login(32);assert.equal(await scalar('select private.delete_visitor_account()'),true);await size('auth.users',4);
});
scenario('standalone personal deletion clears login, session and selections only for intended ID',async()=>{
 await exec("insert into saved_selections(kind,user_id,target_key) values('web','"+id(32)+"','one')");
 await act('delete',await review('person',32));
 await size('auth.users',4);await size('auth.sessions',2);await size('saved_selections',2);await size('businesses',3);
});
scenario('unpaid balance or pending payout blocks affiliate deletion',async()=>{
 await exec("update private.affiliate_commissions set amount_bani=100");
 assert.equal((await review('affiliate',11)).blocked,'settlement');
 await exec("update private.affiliate_commissions set amount_bani=0;insert into private.affiliate_payout_requests(id,status,affiliate_id) values(gen_random_uuid(),'pending','"+id(11)+"')");
 await assert.rejects(act('delete',await review('affiliate',11)),/blocked/);
});
scenario('affiliate erasure severs attribution, leaves customers and paid receipts',async()=>{
 await act('delete',await review('affiliate',11));await size('private.affiliate_accounts',0);
 await size('private.affiliate_signup_claims',0);await size('private.affiliate_referrals',0);await size('private.affiliate_clicks',0);
 await size('private.affiliate_subscription_receipts',1);await size('businesses',3);await size('auth.users',5);
});
scenario('media with mismatched owner or shared reference blocks deletion',async()=>{
 await exec("update storage.objects set owner_id='"+id(3)+"'");
 assert.equal((await review('business',4)).blocked,'media_conflict');
 await exec("update storage.objects set owner_id='"+id(1)+"';update businesses set logo_url='/"+id(1)+"/"+id(4)+"/image.jpg' where slug='two'");
 assert.equal((await review('business',4)).blocked,'media_conflict');
});
scenario('missing worker heartbeat blocks destructive business action',async()=>{
 await exec('update private.account_control set heartbeat=null');
 await assert.rejects(act('delete',await review('business',4)),/blocked/);
});
scenario('one business only, same owner preserved, foreign keys and scoped storage retry',async()=>{
 await exec("insert into storage.objects(id,owner_id,name) select gen_random_uuid(),owner_id,replace(name,'"+id(4)+"','"+id(5)+"') from storage.objects");
 await exec(`update items set image_url='cover.jpg',extra_images=jsonb_build_array('https://eyzcrtrnpngixcpdvzlg.supabase.co/storage/v1/object/public/brochure-images/${id(1)}/'||business_id||'/${id(71)}.jpg'),price=100,packages='{"unit":"piece","rows":[{"qty":2,"total":180}]}';
 update brosura_workspace_drafts set item_patches='{"draft":{"packages":{"unit":"piece","rows":[{"qty":3,"total":240}]}}}'`);
 await exec("insert into private.access_audit(id,business_id) values(gen_random_uuid(),'"+id(4)+"');insert into private.billing_notes(id,business_id) values(gen_random_uuid(),'"+id(4)+"');insert into private.sms_jobs(id,campaign_id,user_id,status) values(gen_random_uuid(),'"+id(9)+"','"+id(2)+"','queued')");
 const p=await review('business',4);
 assert.equal(p.counts.media,1);
 assert.equal((await act('delete',p)).state,'pending');
 await size("businesses where slug in ('two','three')",2);
 await size('businesses',2);await size('items',1);await size('auth.users',5);
 await size("items where packages is not null and jsonb_array_length(extra_images)=1 and business_id='"+id(5)+"'",1);
 await size("brosura_workspace_drafts where item_patches is not null and business_id='"+id(5)+"'",1);
 await size("brosura_workspace_drafts where business_id='"+id(4)+"'",0);
 await size('saved_selections',1);await size('subscriptions',1);await size('private.device_push_jobs',0);
 await size('private.device_push_subscriptions',1);await size('private.sms_jobs',0);
 await size('private.affiliate_commissions',1);await size('private.affiliate_referrals',0);
 await size('private.affiliate_signup_claims',0);await size('private.affiliate_clicks',0);
 await size('private.affiliate_accounts',1);await size('private.account_evidence',4);
 assert.equal((await admin('history')).rows[0].state,'pending');
 await exec("set mock.role='service_role';update private.account_events set due=now()");
 const first=await worker('take');assert.equal(first.paths.length,1);assert.equal(first.business,id(4));
 assert.deepEqual(await worker('take'),{});
 assert.equal((await worker('fail',first)).state,'pending');
 await exec("update private.account_events set due=now()");
 const second=await worker('take');assert.notEqual(second.lease,first.lease);
 // Test-only mock of a successful Storage API response in the in-memory fixture.
 await pg.query('delete from storage.objects where name=$1',[second.paths[0]]);
 assert.equal((await worker('ack',second)).state,'complete');await size('storage.objects',1);
 await size('private.account_cleanup',0);
 await assert.rejects(worker('ack',first),/Stale lease/);
});


scenario('disabled controls allow review but refuse admin mutations',async()=>{
 await exec('update private.account_control set enabled=false');
 const p=await review('affiliate',11);
 assert.equal(p.enabled,false);await assert.rejects(act('suspend',p),/unavailable/);
});
scenario('suspension invalidates the original login even after restoration',async()=>{
 await act('suspend',await review('person',32));
 await act('restore',await review('person',32));await login(32);
 await assert.rejects(exec('select private.account_request_check()'),/expired/);
});
scenario('suspended affiliate cannot operate the portal but retains personal access',async()=>{
 await act('suspend',await review('affiliate',11));
 await login(2,16);await exec("set request.path='/rpc/visitor_inbox';select private.account_request_check()");
 await exec("set request.path='/rpc/affiliate_portal'");
 await assert.rejects(exec('select private.account_request_check()'),/suspended/);
});
scenario('archive payment identity, prohibit recycling a deleted referral code',async()=>{
 await act('delete',await review('affiliate',11));
 await size('private.account_evidence',1);
 await assert.rejects(exec("insert into private.affiliate_referral_codes(code,affiliate_id) values('exampleaffiliate',gen_random_uuid())"),/Retired/);
});
scenario('a delivery lease or unsettled credits blocks business deletion',async()=>{
 await exec("update private.notification_worker_control set campaign_id='"+id(10)+"',lease_until=now()+interval '2 minutes'");
 assert.equal((await review('business',4)).blocked,'in_flight');
 await exec("insert into private.business_billing(business_id,balance_bani,source) values('"+id(4)+"',100,'manual')");
 assert.equal((await review('business',4)).blocked,'settlement');
});
scenario('eight consecutive worker failures need explicit retry, without duplicating the deletion',async()=>{
 const response=await act('delete',await review('business',4));
 await exec("set mock.role='service_role'");
 for(let n=1;n<=8;n++){
  await exec("update private.account_events set due=now()");
  const job=await worker('take');assert.equal(job.id,response.event);
  assert.equal((await worker('fail',job)).state,n===8?'failed':'pending');
 }
 assert.deepEqual(await worker('take'),{});
 await exec("set mock.role='authenticated'");
 assert.equal((await admin('retry',{id:response.event})).state,'pending');
 await size('private.account_events',1);await size('private.account_cleanup',1);
});
scenario('an unexpected downstream blocker rolls back the entire business transaction',async()=>{
 await exec("create table test_guard(bid uuid references businesses);insert into test_guard values ('"+id(4)+"')");
 const p=await review('business',4);
 await exec('savepoint pre_delete');
 await assert.rejects(act('delete',p),e=>e.code==='23503');
 await exec('rollback to pre_delete');
 await size('businesses',3);await size('private.affiliate_signup_claims',1);
 await size('private.account_cleanup',0);await size('private.account_events',0);await size('saved_selections',2);
});

scenario('permanent email block revokes sessions, survives deletion and rejects case-insensitive re-registration',async()=>{
 await exec("update auth.users set email='BlockMe@example.invalid' where id='"+id(32)+"'");
 const p=await review('person',32);
 assert.equal(p.can_block,true);
 assert.equal((await act('block',p,{confirmation:p.block_challenge})).status,'blocked');
 await size("auth.sessions where user_id='"+id(32)+"'",0);
 assert.equal((await review('person',32)).status,'blocked');
 assert.equal((await review('person',32)).can_restore,false);
 assert.equal((await admin('list',{kind:'person',query:'BlockMe'})).rows[0].status,'blocked');
 await act('delete',await review('person',32));
 await size("auth.users where id='"+id(32)+"'",0);
 await size("private.retired_references where kind='blocked_email'",1);
 await exec("insert into auth.users(id,email) values(gen_random_uuid(),'another@example.invalid')");
 await assert.rejects(exec("insert into auth.users(id,email) values(gen_random_uuid(),'blockme@EXAMPLE.invalid')"),/unavailable/);
});
scenario('blocked identity cannot be unsuspended',async()=>{
 await exec("update auth.users set email='block@example.invalid' where id='"+id(32)+"'");
 const p=await review('person',32);await act('block',p,{confirmation:p.block_challenge});
 await assert.rejects(act('restore',await review('person',32)),/Permanent email block/);
});
scenario('ordinary deletion leaves email available for registration',async()=>{
 await exec("update auth.users set email='reuse@example.invalid' where id='"+id(32)+"'");
 await act('delete',await review('person',32));
 await exec("insert into auth.users(id,email) values(gen_random_uuid(),'reuse@example.invalid')");
 await size("auth.users where email='reuse@example.invalid'",1);
});
scenario('protected shared login cannot be blocked',async()=>{
 await exec("update auth.users set email='shared@example.invalid' where id='"+id(2)+"'");
 const p=await review('person',2);assert.equal(p.can_block,false);
 await assert.rejects(act('block',p,{confirmation:p.block_challenge}),/Protected identity/);
});
scenario('block requires its own exact confirmation',async()=>{
 await exec("update auth.users set email='wrong@example.invalid' where id='"+id(32)+"'");
 const p=await review('person',32);await assert.rejects(act('block',p),/Email block not allowed/);
});
scenario('blocked email cannot be assigned to another existing account',async()=>{
 await exec("update auth.users set email='blocked@example.invalid' where id='"+id(32)+"'");
 const p=await review('person',32);await act('block',p,{confirmation:p.block_challenge});
 await assert.rejects(exec("update auth.users set email='BLOCKED@example.invalid' where id='"+id(2)+"'"),/unavailable/);
});

scenario('admin edits ordinary profile without changing credentials or other metadata',async()=>{
 await exec("update auth.users set email='fixture@example.invalid',raw_user_meta_data='{\"contact_phone\":\"123\",\"full_name\":\"Old\"}' where id='"+id(32)+"'");
 const p=await review('person',32);assert.equal(p.details.name,'Old');assert.equal(p.can_edit,true);
 await act('edit',p,{fields:{name:'Corrected',language:'en'}});
 const q=await review('person',32);assert.equal(q.details.name,'Corrected');assert.equal(q.details.email,'fixture@example.invalid');assert.equal(q.details.phone,'123');
 assert.equal(q.details.language,'en');await size("private.account_events where action='edit'",1);
});
scenario('profile editing cannot change email or admin identity',async()=>{
 const p=await review('person',32);await assert.rejects(act('edit',p,{fields:{name:'X',language:'en',email:'other@example.invalid'}}),/Invalid profile fields/);
});
scenario('administrator identity cannot be edited using account controls',async()=>{
 const p=await review('person',31);assert.equal(p.can_edit,false);await assert.rejects(act('edit',p,{fields:{name:'X',language:'en'}}),/Protected/);
});
scenario('business profile correction preserves slug, draft and account state',async()=>{
 const p=await review('business',4);await act('edit',p,{fields:{name:'Corrected business',city:'Chișinău'}});
 const q=await review('business',4);assert.equal(q.details.name,'Corrected business');assert.equal(q.details.city,'Chișinău');assert.equal(q.details.slug,'one');assert.equal(q.status,'active');await size('items',2);
});
scenario('affiliate profile correction preserves referral code and status',async()=>{
 const p=await review('affiliate',11);await act('edit',p,{fields:{name:'Corrected affiliate'}});
 const q=await review('affiliate',11);assert.equal(q.details.name,'Corrected affiliate');assert.equal(q.details.referral_code,p.details.referral_code);assert.equal(q.status,p.status);
});
scenario('stale profile edits are rejected',async()=>{
 const p=await review('person',32);await exec("update auth.users set raw_user_meta_data='{\"full_name\":\"Concurrent\"}' where id='"+id(32)+"'");await assert.rejects(act('edit',p,{fields:{name:'X',language:'en'}}),/changed/);
});

scenario('packages require real savings, distinct quantities and safe checkout links',async()=>{
 const valid=(rows,promo=null,unit='piece')=>scalar("select private.valid_item_packages($1::jsonb,100,$2)",[JSON.stringify({unit,rows}),promo]);
 const row={qty:2,total:160,url:'https://example.com/checkout'};
 assert.equal(await valid([row]),true);
 assert.equal(await valid([row],80),false);
 assert.equal(await valid([row],null,'procedure'),true);
 assert.equal(await valid([row],80,'procedure'),false);
 assert.equal(await valid([row],null,'unsupported'),false);
 for(const rows of [[],[row,row],[{...row,qty:1}],[{...row,total:200}],[{...row,total:0}],[{...row,url:'javascript:void(0)'}],Array.from({length:6},(_,i)=>({...row,qty:i+2}))])assert.equal(await valid(rows),false);
});

scenario('item galleries require a cover and at most four distinct business-owned extras',async()=>{
 const photo=(n,b=4)=>'https://eyzcrtrnpngixcpdvzlg.supabase.co/storage/v1/object/public/brochure-images/'+id(1)+'/'+id(b)+'/'+id(n)+'.jpg';
 const valid=(extras,main=photo(1))=>scalar("select private.valid_item_photos($1,$2,$3::jsonb)",[id(4),main,JSON.stringify(extras)]);
 assert.equal(await valid([2,3,4,5].map(n=>photo(n))),true);
 assert.equal(await valid([photo(2)],null),false);
 for(const extras of [[photo(1)],[photo(2),photo(2)],[photo(2,5)],[2,3,4,5,6].map(n=>photo(n)),[null],['https://example.com/image.jpg'],{}])assert.equal(await valid(extras),false);
});

scenario('quick packages update only the visible owned item and reconcile its draft',async()=>{
 await login(1);
 const p={unit:'procedure',rows:[{qty:2,total:160}]};
 const save=(next,expected=null,b=4)=>scalar('select public.brosura_quick_packages_v1($1,$2,100,$3,$4)',[id(b),id(7),expected&&JSON.stringify(expected),next&&JSON.stringify(next)]);
 const live=()=>scalar("select packages from items where id='"+id(7)+"'");
 const draft=()=>scalar("select item_patches->'"+id(7)+"' from brosura_workspace_drafts where business_id='"+id(4)+"'");
 await exec(`update businesses set published=true,access_status='active';
 update items set published=true,moderation_hidden=false,price=100;
 update brosura_workspace_drafts set item_patches='{"${id(7)}":{"title_ro":"draft","packages":null}}' where business_id='${id(4)}'`);
 assert.equal((await save(p)).live,true);
 assert.deepEqual(await live(),p);
 assert.deepEqual(await draft(),{title_ro:'draft'});
 assert.equal((await save(null,p)).live,true);
 assert.equal(await live(),null);
 await exec("update items set published=false;update brosura_workspace_drafts set item_patches='{\""+id(7)+"\":{\"published\":true}}'");
 assert.equal((await save(p)).live,false);
 assert.equal(await live(),null);
 assert.deepEqual((await draft()).packages,p);
 assert.equal(await scalar("select has_function_privilege('anon','public.brosura_quick_packages_v1(uuid,uuid,numeric,jsonb,jsonb)','execute')"),false);
});
for(const [name,change] of Object.entries({
 discount:'update items set offer_price=80',moderation:'update items set moderation_hidden=true',
 suspended:"update businesses set access_status='suspended'",owner:"set mock.user_id='"+id(3)+"'",
 stale:'update items set price=110',deleted:'update items set deleted_at=now()',foreignItem:'',
 expired:'',invalid:'',stalePackages:''
}))scenario('reject quick packages · '+name,async()=>{
 await login(1);
 await exec("update businesses set published=true,access_status='active';update items set published=true,moderation_hidden=false,price=100;"+change);
 const p={unit:'piece',rows:[{qty:2,total:name==='invalid'?201:175}],...(name==='expired'?{end:'2020-01-01T00:00:00.000Z'}:{})};
 await assert.rejects(scalar('select public.brosura_quick_packages_v1($1,$2,100,$4,$3)',[id(4),id(name==='foreignItem'?8:7),JSON.stringify(p),name==='stalePackages'?JSON.stringify(p):null]),/permitted|changed|Invalid package/);
});

const mediaKey=(n=71,ext='jpg')=>[id(1),id(4),id(n)+'.'+ext].join('/');
const mediaUrl=(...a)=>'https://eyzcrtrnpngixcpdvzlg.supabase.co/storage/v1/object/public/brochure-images/'+mediaKey(...a);
const video=mediaUrl(72,'mp4'),image=mediaUrl();
async function prepareMedia(){
 await exec(`set mock.role='service_role';update businesses set access_status='active';
 insert into storage.objects(id,name,owner_id) values(gen_random_uuid(),'${mediaKey(72,'mp4')}','${id(1)}');
 update brosura_workspace_drafts set business_patch='{"brochure_content":{"videos":["${video}"]}}' where business_id='${id(4)}'`);
}
const removeDraft=()=>exec("update brosura_workspace_drafts set business_patch='{}' where business_id='"+id(4)+"'");
const simulateStorage=key=>pg.query('delete from storage.objects where name=$1',[key]);
scenario('media removal uses scoped worker, verifies partial success and reports only fixed storage errors',async()=>{
 await prepareMedia();
 await exec(`update businesses set logo_url='${image}' where id='${id(4)}';update businesses set logo_url=null where id='${id(4)}'`);
 await removeDraft();
 await size('private.media_cleanup',2);
 const job=await worker('take');
 assert.deepEqual(job.paths.sort(),[mediaKey(),mediaKey(72,'mp4')]);
 assert.equal(job.business,id(4));assert.equal(job.owner,id(1));
 assert.deepEqual(await worker('take'),{});
 await simulateStorage(mediaKey());
 await worker('ack',{id:job.id,lease:job.lease});
 await size('private.media_cleanup where failed and due>now()',1);
 await size("private.ops_incidents where code='storage_error' and occurrences=1",1);
 const issues=async()=> (await scalar('select public.admin_issue_centre()')).issues.map(x=>x.code);
 assert.ok((await issues()).includes('media_cleanup_pending'));
 assert.ok((await issues()).includes('storage_error'));
 await exec('update private.media_cleanup set due=now()');
 const next=await worker('take');
 assert.deepEqual(next.paths,[mediaKey(72,'mp4')]);
 await simulateStorage(next.paths[0]);
 await worker('ack',next);
 await size('private.media_cleanup',0);
 await size('storage.objects',0);
 assert.ok(!(await issues()).includes('media_cleanup_pending'));
 await assert.rejects(worker('ack',job),/Stale lease/);
});
scenario('draft removal protects published video and a restored draft cancels queued removal',async()=>{
 await prepareMedia();
 await exec(`update businesses set brochure_content='{"videos":["${video}"]}' where id='${id(4)}'`);
 await removeDraft();
 assert.deepEqual(await worker('take'),{});
 await exec(`update businesses set brochure_content='{}' where id='${id(4)}';
 update brosura_workspace_drafts set business_patch='{"brochure_content":{"videos":["${video}"]}}' where business_id='${id(4)}'`);
 await size('private.media_cleanup',0);
 await removeDraft();
 const j=await worker('take');
 assert.deepEqual(j.paths,[mediaKey(72,'mp4')]);
 await assert.rejects(exec(`update businesses set brochure_content='{"videos":["${video}"]}' where id='${id(4)}'`),/Media unavailable/);
});
scenario('media cleanup protects galleries, comparisons, saved design and item drafts until last use',async()=>{
 await prepareMedia();
 await exec(`update businesses set cover_url='${image}',design='{"banner":"${image}"}',
 brochure_content='{"gallery":["${image}"],"comparisons":[{"before":"${image}"}]}' where id='${id(4)}';
 insert into brochure_design_drafts(business_id,design) values('${id(4)}','{"coverImage":"${image}"}');
 update items set image_url='${image}',published=false where id='${id(7)}';
 update brosura_workspace_drafts set item_patches='{"${id(7)}":{"extra_images":["${image}"]}}' where business_id='${id(4)}';
 update businesses set cover_url=null,design='{}',brochure_content='{}' where id='${id(4)}'`);
 assert.deepEqual(await worker('take'),{});
 await exec("update items set deleted_at=now() where id='"+id(7)+"'");
 assert.deepEqual(await worker('take'),{});
 await exec("delete from brochure_design_drafts");
 assert.deepEqual(await worker('take'),{});
 await exec("update brosura_workspace_drafts set item_patches='{}'");
 assert.deepEqual((await worker('take')).paths,[mediaKey()]);
});
scenario('inactive businesses, expired leases, retry and storage ownership mismatch',async()=>{
 await prepareMedia();await removeDraft();
 await exec("update businesses set access_status='paused' where id='"+id(4)+"'");
 assert.deepEqual(await worker('take'),{});
 await exec("update businesses set access_status='active';update private.media_cleanup set due=now()");
 const job=await worker('take');await worker('fail',job);
 await size('private.media_cleanup where failed',1);
 await exec('update private.media_cleanup set due=now()');
 assert.ok((await worker('take')).lease);
 await exec('update private.media_cleanup set due=now()');
 assert.deepEqual(await worker('take'),{});
 await exec("update storage.objects set owner_id='"+id(3)+"';update private.media_cleanup set due=now()");
 assert.deepEqual(await worker('take'),{});
 await size('storage.objects',2);
 await size('private.media_cleanup where failed',1);
});
scenario('media queue is private and cascades to the existing account cleanup flow',async()=>{
 await prepareMedia();await removeDraft();
 await size('private.media_cleanup',1);
 for(const role of ['anon','authenticated']){
  assert.equal(await scalar("select has_function_privilege('"+role+"','private.dispatch_cleanup(text,jsonb)','execute')"),false);
  assert.equal(await scalar("select has_table_privilege('"+role+"','private.media_cleanup','select')"),false);
 }
 await exec("set mock.role='authenticated'");
 const p=await review('business',4);
 await act('delete',p);
 await size('private.media_cleanup',0);
 await size('private.account_cleanup',1);
 await size("businesses where id='"+id(5)+"'",1);
 await size("auth.users where id='"+id(1)+"'",1);
 await assert.rejects(worker('take'),/Worker only/);
});
scenario('cross-business references and rolled back edits prevent physical deletion',async()=>{
 await prepareMedia();
 await exec('savepoint undo');await removeDraft();await exec('rollback to undo');
 await size('private.media_cleanup',0);
 await exec(`update businesses set brochure_content='{"videos":["${video}"]}' where id='${id(5)}'`);
 await removeDraft();assert.deepEqual(await worker('take'),{});
 await size('storage.objects',2);
 await size('private.media_cleanup',0);
});
scenario('media cleanup never accepts a stale retry or a replacement object',async()=>{
 await prepareMedia();await removeDraft();
 await exec('update storage.objects set id=gen_random_uuid()');
 assert.deepEqual(await worker('take'),{});
 await size('private.media_cleanup where failed',1);
 await size('storage.objects',2);
});

scenario('worker adapter removes only the detached MP4 from a disposable local bucket',async()=>{
 const {runCleanup}=await import('../../supabase/functions/account-cleanup/worker.mjs');
 const {mkdtempSync,writeFileSync,existsSync,unlinkSync,rmSync}=await import('node:fs');
 const {tmpdir}=await import('node:os'),{join}=await import('node:path');
 const dir=mkdtempSync(join(tmpdir(),'media-test-')),mp4=join(dir,'clip.mp4'),keep=join(dir,'image.jpg');
 try{
  writeFileSync(mp4,'synthetic video');writeFileSync(keep,'synthetic image');
  await prepareMedia();
  await exec(`update businesses set logo_url='${image}' where id='${id(4)}'`);
  await removeDraft();
  await runCleanup(worker,async paths=>{
   assert.deepEqual(paths,[mediaKey(72,'mp4')]);
   unlinkSync(mp4);
   await simulateStorage(paths[0]);
  });
  assert.ok(existsSync(keep)&&!existsSync(mp4));
  await size('storage.objects',1);await size('private.media_cleanup',0);
  await runCleanup(worker,async()=>assert.fail('unexpected second delete'));
  await size('private.ops_incidents',0);
 }finally{rmSync(dir,{recursive:true,force:true})}
});

scenario('Business captures a lifetime MDL rate, gates renewals and credits the actual payment once',async()=>{
 // Install the real trial and receipt routines on the isolated lifecycle schema.
 await exec(`
  create function private.business_can_campaign(uuid) returns boolean language sql as 'select false';
  create function private.business_can_push(uuid) returns boolean language sql as 'select false';
  insert into private.billing_settings(id) values(true) on conflict do nothing;
  alter table private.affiliate_subscription_receipts alter column id set default gen_random_uuid();
  alter table private.affiliate_audit alter column id add generated by default as identity (start with 1000);
  alter table private.business_billing alter column plan set default 'standard', alter column manual_override set default true;
  insert into private.business_billing(business_id) values('${id(5)}');
 `);
 const foundation=read('../../sql/affiliate_foundation.sql');
 await exec(foundation.slice(foundation.indexOf('create function private.affiliate_calculate('),foundation.indexOf('-- Wrapper used for unlimited agreements')));
 await exec(read('../../sql/business_introductory_trial.sql'));
 await exec(read('../../sql/20261222180000_business_rate_lock.sql'));
 await exec(`
  create trigger billing_on_business_create after insert on public.businesses for each row execute function private.billing_on_business_create();
  insert into public.businesses(id,owner_id,slug,access_status,created_at) values('${id(60)}','${id(3)}','promo','active',statement_timestamp());
  alter table private.business_billing alter column standard_monthly_bani set default 16900;
  insert into public.businesses(id,owner_id,slug,access_status) values('${id(61)}','${id(3)}','regular','active');
 `);
 const quote=n=>scalar('select private.business_standard_quote($1)',[id(n)]);
 assert.equal((await quote(5)).eligible,false);
 assert.equal((await quote(60)).amount_bani,9900);
 assert.equal((await quote(61)).amount_bani,16900);
 assert.equal(await scalar("select (private.billing_snapshot($1)->>'trial_ends_at')::timestamptz=(select created_at from public.businesses where id=$1)+interval '40 days'",[id(60)]),true);
 for(const role of ['anon','authenticated','service_role'])for(const fn of ['business_standard_quote(uuid)','record_verified_standard_payment(uuid,text,text,text,bigint,timestamptz)'])
  assert.equal(await scalar("select has_function_privilege($1,'private.'||$2,'execute')",[role,fn]),role==='service_role');
 await exec(`update private.business_billing set manual_override=false where business_id='${id(60)}'`);
 assert.equal((await quote(60)).eligible,false);
 await exec(`
  update private.business_billing set trial_ends_at=now(),manual_override=true where business_id='${id(60)}';
  update private.affiliate_terms set model='recurring',rate_bps=1000,paid_months=12,fixed_bani=0 where id='${id(12)}';
  insert into private.affiliate_referrals(business_id,affiliate_id,terms_id,attributed_at,trial_ends_at)
  values('${id(60)}','${id(11)}','${id(12)}',now()-interval '40 days',now());
 `);
 assert.equal((await quote(60)).eligible,false);
 await exec(`update private.business_billing set manual_override=false where business_id='${id(60)}'`);
 assert.equal((await quote(60)).eligible,true);
 const confirm=(amount,currency='MDL',early=false)=>scalar("select private.record_verified_standard_payment($1,'maib','fixture',$2,$3,now()-$4::interval)",[id(60),currency,amount,early?'1 second':'0 seconds']);
 for(const args of [[8900],[16900],[9900,'EUR'],[9900,'MDL',true]]){
  await exec('savepoint invalid_payment');
  await assert.rejects(confirm(...args),/mismatch|Invalid confirmed|not due/);
  await exec('rollback to savepoint invalid_payment');
 }
 const paid=await confirm(9900);
 assert.equal(paid.duplicate,false);
 assert.equal((await confirm(9900)).duplicate,true);
 assert.equal((await quote(60)).eligible,false);
 assert.equal(await scalar('select recurring_bani::int from private.affiliate_commissions where receipt_id=$1',[paid.receipt_id]),990);
 await exec(`delete from public.businesses where id='${id(61)}'`);
 assert.equal(await quote(61),null);
 assert.equal((await quote(60)).amount_bani,9900);
});
