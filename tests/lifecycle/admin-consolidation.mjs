import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite();
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');
const migration=file=>read('../../sql/'+file);
const run=sql=>db.exec(sql);
const scalar=async (sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const admin=(action,options={})=>scalar('select public.admin_accounts($1,$2::jsonb)',[action,JSON.stringify(options)]);
const directory=(options={})=>scalar("select private.affiliate_portal_api('admin_list',null,$1::jsonb)",[JSON.stringify(options)]);
const review=(kind,n)=>admin('preview',{kind,id:id(n)});
const apply=(action,r,extra={})=>admin(action,{kind:r.kind,id:r.id,token:r.token,reason:'testing',
 confirmation:action==='block'?r.block_challenge:r.challenge,...extra});
const consumer=(reopen=false)=>scalar('select public.consumer_account_access($1)',[reopen]);
const login=async (n,s=n,aal='aal1')=>{
 await run("set mock.user_id='"+id(n)+"';set mock.session_id='"+id(s)+"';set mock.aal='"+aal+"'");
};
const access=path=>scalar("select set_config('request.path',$1,true)",[path]).then(()=>run('select private.account_request_check()'));
const count=table=>scalar('select count(*)::int from '+table);

before(async()=>{
 await run(read('fixture.sql'));
 await run(migration('20261213213731_account_lifecycle.sql'));
 await run(migration('20261214165000_account_email_block.sql'));
 await run(migration('20261214173000_admin_account_profile_edit.sql'));
 await run(read('seed.sql'));
 await run(`
  alter table auth.sessions add column aal text;
  create table auth.mfa_factors(user_id uuid,status text,factor_type text,id uuid,created_at timestamptz,friendly_name text);
  create or replace function auth.jwt() returns jsonb language sql as
   $$select jsonb_build_object('session_id',current_setting('mock.session_id'),'aal',current_setting('mock.aal',true))$$;
  alter table private.affiliate_accounts add column if not exists application_answers jsonb;
  create function private.billing_snapshot(uuid) returns jsonb language sql as $$select '{}'::jsonb$$;
 `);
 await run(migration('20261213231000_admin_mfa.sql'));
 await run(migration('20261214190000_affiliate_referral_history.sql'));
 await run(migration('20261228152500_admin_account_consolidation.sql'));
 await run(`
  alter table auth.users add column is_anonymous boolean not null default false;
  alter table private.notification_campaigns add constraint notification_campaigns_scope_check
   check(scope in ('all','business','category','item'));
 `);
 await run(migration('20261228164500_admin_notice_and_name_history.sql'));
 await run(migration('20261228194100_business_history_and_brochure_address.sql'));
 await run(`
  update public.businesses set created_at=now() where id='${id(4)}';
  update private.affiliate_referrals set attributed_at=now(),referral_code='exampleaffiliate' where business_id='${id(4)}';
  insert into public.businesses(id,owner_id,slug,name,access_status) values
   ('${id(55)}','${id(2)}','shared-triple','Shared Triple','active');
  insert into auth.sessions(id,user_id) values ('${id(56)}','${id(1)}');
  update auth.users set email='shared-owner@example.invalid', raw_user_meta_data='{"full_name":"Original identity"}' where id='${id(2)}';
  insert into public.profiles(id,display_name,language) values ('${id(2)}','Consumer Original','ro');
 `);
 await login(31);
});
after(()=>db.close());

function scenario(name,check){
 test(name,async()=>{
  await run('begin');
  try{await check()}finally{await run('rollback')}
 });
}

scenario('three roles share a login and keep independent holds, edits and data',async()=>{
 await apply('suspend',await review('consumer',2));
 await apply('block',await review('business',55));
 await apply('suspend',await review('affiliate',11));
 await apply('block',await review('affiliate',11));
 assert.equal((await review('consumer',2)).status,'suspended');
 assert.equal((await review('business',55)).status,'blocked');
 assert.equal((await review('affiliate',11)).status,'blocked');
 assert.equal((await directory({query:'shared-owner@example.invalid',status:'blocked'})).accounts[0].id,id(11));
 assert.equal(await count('auth.users where banned_until is not null'),0);
 assert.equal(await count("auth.sessions where user_id='"+id(2)+"'"),1);
 assert.equal(await count("public.saved_selections where user_id='"+id(2)+"'"),2);
 assert.equal(await count('private.affiliate_commissions'),1);

 await apply('edit',await review('consumer',2),{fields:{name:'Consumer Edited',language:'en'}});
 await apply('edit',await review('business',55),{fields:{name:'Business Edited',city:'Chișinău'}});
 await apply('edit',await review('affiliate',11),{fields:{name:'Affiliate Edited'}});
 assert.equal(await scalar("select raw_user_meta_data->>'full_name' from auth.users where id=$1",[id(2)]),'Original identity');
 assert.equal((await apply('unblock',await review('affiliate',11))).status,'suspended');
 assert.equal((await apply('restore',await review('affiliate',11))).status,'active');
 assert.equal((await review('business',55)).status,'blocked');
 assert.equal((await review('consumer',2)).status,'suspended');
 assert.equal((await apply('unblock',await review('business',55))).status,'active');
 assert.equal((await apply('restore',await review('consumer',2))).status,'active');
 await login(2,16);
 assert.deepEqual(await consumer(),{status:'active',name:'Consumer Edited'});
 await access('/rpc/affiliate_portal');
 await access('/rpc/brosura_workspace_v1');
});

scenario('deletion preserves the business name in admin and affiliate history and isolates the shared login',async()=>{
 const businessName='Synthetic Studio';
 await db.query('update public.businesses set name=$1,custom_slug=$2 where id=$3',[businessName,'synthetic-brochure',id(4)]);
 await run(`update private.affiliate_commissions set amount_bani=12345 where receipt_id='${id(14)}'`);
 const preview=await review('business',4);
 assert.equal(preview.details.slug,'one');
 assert.equal(preview.details.custom_slug,'synthetic-brochure');
 await apply('block',await review('consumer',1));
 await apply('suspend',await review('business',4));
 assert.equal((await apply('restore',await review('business',4))).status,'active');
 assert.equal((await review('consumer',1)).status,'blocked');
 const result=await apply('delete',await review('business',4));
 assert.equal(result.state,'pending');
 assert.equal(await count("public.businesses where id='"+id(5)+"'"),1);
 assert.equal(await count("auth.sessions where user_id='"+id(1)+"'"),1);
 assert.equal(await count('private.affiliate_commissions'),1);
 const history=await admin('history',{kind:'business',query:id(4),action:'delete',actor:id(31)});
 assert.equal(history.rows[0].target_id,id(4));
 assert.equal(history.rows[0].is_live,null);
 assert.equal(history.rows[0].account_name,businessName);
 assert.deepEqual(history.rows[0].new_value,{status:'deleted'});
 const searchable=(await admin('history',{kind:'business',query:'synthetic studio',action:'delete'})).rows;
 assert.deepEqual(searchable.map(row=>row.target_id),[id(4)]);

 const archived=await scalar('select business_name from private.affiliate_referral_history where affiliate_id=$1',[id(11)]);
 assert.equal(archived,businessName);
 await login(2,16);
 const portal=await scalar("select private.affiliate_portal_api('me',null,'{}')");
 assert.equal(portal.referrals[0].business_name,businessName);
 assert.equal(portal.referrals[0].business_id,null);
 assert.equal(portal.referrals[0].access_status,'deleted');
 assert.equal(portal.commissions[0].business_name,businessName);
 assert.equal(portal.commissions[0].amount_bani,12345);
 const report=await scalar('select private.affiliate_link_report_api(null,null,null,0)');
 assert.equal(report.totals.converted,1);
 assert.equal(report.totals.commission_bani,12345);
});

scenario('shared consumer deletion preserves businesses, affiliate records and an authenticated session',async()=>{
 const opened=await review('consumer',2);
 assert.equal(opened.preserve_login,true);
 await apply('delete',opened);
 const one=await admin('history',{kind:'consumer',id:id(2)});
 const central=await admin('history',{kind:'consumer',query:id(2)});
 assert.equal(central.rows[0].id,one.rows[0].id);
 assert.equal(central.rows[0].is_live,null);
 assert.equal(await count("public.businesses where owner_id='"+id(2)+"'"),1);
 assert.equal(await count("auth.sessions where user_id='"+id(2)+"'"),1);
 assert.equal(await count("private.affiliate_accounts where user_id='"+id(2)+"'"),1);
 assert.equal(await count("private.affiliate_commissions where affiliate_id='"+id(11)+"'"),1);
 assert.equal(await count("public.saved_selections where user_id='"+id(2)+"'"),0);
 assert.equal(await count("public.profiles where id='"+id(2)+"'"),0);
 await login(2,16);
 assert.equal((await consumer()).status,'deleted');
 await access('/rest/v1/rpc/affiliate_portal');
 await access('/rest/v1/rpc/brosura_workspace_v1');
 assert.equal((await consumer(true)).status,'active');
 assert.equal(await count("private.affiliate_accounts where user_id='"+id(2)+"'"),1);
 assert.equal(await count("public.businesses where owner_id='"+id(2)+"'"),1);
 assert.equal(await count("public.saved_selections where user_id='"+id(2)+"'"),0);
});

scenario('affiliate deletion preserves the same identity and retains settlement evidence',async()=>{
 const p=await review('affiliate',11);
 const result=await apply('delete',p);
 assert.equal(result.state,'complete');
 assert.equal(await count("public.businesses where owner_id='"+id(2)+"'"),1);
 assert.equal(await count("auth.sessions where user_id='"+id(2)+"'"),1);
 assert.equal(await count("public.saved_selections where user_id='"+id(2)+"'"),2);
 assert.equal(await count("private.account_evidence where event_id='"+result.event+"' and category='commission'"),1);
 await login(2,16);
 assert.equal((await consumer()).status,'active');
 await access('/rest/v1/rpc/brosura_workspace_v1');
});

scenario('unsettled affiliate payouts block deletion without an audit success event',async()=>{
 await run("insert into private.affiliate_payout_requests(id,status,affiliate_id) values(gen_random_uuid(),'pending','"+id(11)+"')");
 await assert.rejects(apply('delete',await review('affiliate',11)),/Deletion blocked/);
});

scenario('a blocked consumer session can still reach business and affiliate APIs',async()=>{
 await apply('block',await review('consumer',2));
 await login(2,16);
 assert.equal((await consumer(true)).status,'blocked');
 await access('/rest/v1/rpc/affiliate_portal');
 await access('/rest/v1/rpc/brosura_workspace_v1');
 await assert.rejects(access('/rest/v1/saved_selections'),/Consumer account blocked/);
});

scenario('a blocked affiliate session still reaches consumer APIs',async()=>{
 await apply('block',await review('affiliate',11));
 await login(2,16);
 assert.equal((await consumer()).status,'active');
 await access('/rest/v1/rpc/visitor_inbox');
 await assert.rejects(access('/rest/v1/rpc/affiliate_portal'),/Affiliate blocked/);
});

scenario('legacy status updates cannot lift a scoped account block',async()=>{
 await apply('block',await review('business',55));
 await assert.rejects(run("update public.businesses set access_status='active' where id='"+id(55)+"'"),/Remove the account block first/);
});

scenario('standalone consumer deletion releases its email and removes older sessions',async()=>{
 await run("update auth.users set email='reuse@example.invalid' where id='"+id(32)+"'");
 await apply('delete',await review('consumer',32));
 assert.equal(await count("auth.sessions where user_id='"+id(32)+"'"),0);
 await run("insert into auth.users(id,email) values ('"+id(63)+"','reuse@example.invalid')");
 assert.equal(await count("auth.users where email='reuse@example.invalid'"),1);
});

scenario('administrator MFA and account history access remain enforced',async()=>{
 await run("update private.admin_users set mfa_required=true where user_id='"+id(31)+"'");
 await assert.rejects(admin('history'),/Administrator MFA required/);
});

scenario('a verified administrator can read the one history source',async()=>{
 await run(`
  update private.admin_users set mfa_required=true where user_id='${id(31)}';
  update auth.sessions set aal='aal2' where id='${id(31)}';
  insert into auth.mfa_factors(user_id,status,factor_type) values('${id(31)}','verified','totp');
 `);
 await login(31,31,'aal2');
 const initial=await admin('history');
 assert.ok(Array.isArray(initial.rows));
 assert.equal(await scalar("select has_table_privilege('authenticated','private.account_events','INSERT')"),false);
 assert.equal(await scalar("select has_function_privilege('anon','public.admin_accounts(text,jsonb)','EXECUTE')"),false);
});

scenario('expired and repeated actions cannot write a second event',async()=>{
 const p=await review('business',55);
 await apply('suspend',p);
 await assert.rejects(apply('suspend',p),/Review expired or changed/);
});

scenario('business and consumer directories search by email and paginated consumer IDs',async()=>{
 for(let n=100;n<123;n++)await db.query('insert into auth.users(id,email) values ($1,$2)',[id(n),'consumer-'+n+'@example.invalid']);
 const first=await admin('list',{kind:'consumer',query:'@example.invalid',order:'name_desc'});
 const second=await admin('list',{kind:'consumer',query:'@example.invalid',order:'name_desc',offset:20});
 assert.equal(first.rows.length,20);
 assert.ok(first.more);
 assert.ok(second.rows.length>0&&!second.more);
 assert.equal(first.rows.some(row=>second.rows.some(other=>other.id===row.id)),false);
 const catalog=await scalar("select private.admin_catalog_page('shared-owner@example.invalid','all:name',0,20,null,0)");
 assert.deepEqual(catalog.businesses.map(b=>b.id),[id(55)]);
});


scenario('a private service notice has one consumer recipient and admin-only history',async()=>{
 const preview=await review('consumer',2);
 const notice=await apply('notify',preview,{title:'Synthetic notice',message:'One consumer inbox.'});
 assert.equal(notice.state,'complete');
 const sent=await scalar('select to_jsonb(c) from private.notification_campaigns c where id=$1',[notice.notice]);
 assert.equal(sent.scope,'account');
 assert.equal(sent.notice_type,'service');
 assert.equal(sent.status,'sent');
 assert.equal(sent.business_id,null);
 const recipients=(await db.query('select user_id from private.notification_recipients where campaign_id=$1',[notice.notice])).rows;
 assert.deepEqual(recipients,[{user_id:id(2)}]);
 assert.equal(await scalar('select count(*)::int from private.notification_recipient_queue where campaign_id=$1',[notice.notice]),0);
 assert.equal(await scalar('select count(*)::int from private.notification_delivery_queue where campaign_id=$1',[notice.notice]),0);
 const log=await admin('history',{kind:'consumer',id:id(2),action:'notify'});
 assert.equal(log.rows.length,1);
 assert.deepEqual(log.rows[0].new_value,{channel:'inbox'});
 assert.equal(log.rows[0].actor,id(31));
 assert.equal(await scalar("select has_function_privilege('authenticated','private.admin_send_consumer_notice(uuid,uuid,text,text,text)','execute')"),false);
 await assert.rejects(apply('notify',preview,{title:'Duplicate',message:'Must not be sent.'}),/Review expired/);
});

scenario('a business record cannot be used to address a consumer inbox',async()=>{
 await assert.rejects(apply('notify',await review('business',55),{title:'Wrong role',message:'Do not deliver.'}),/Consumer inbox unavailable/);
});

scenario('consumer deletion removes direct notices and redacts only that role’s historic names',async()=>{
 await apply('edit',await review('consumer',2),{fields:{name:'Renamed Synthetic Consumer',language:'en'}});
 await apply('edit',await review('affiliate',11),{fields:{name:'Renamed Synthetic Affiliate'}});
 const before=(await admin('history',{kind:'consumer',id:id(2),action:'edit'})).rows[0];
 assert.deepEqual(before.previous_value,{name:'Consumer Original',language:'ro'});
 assert.deepEqual(before.new_value,{name:'Renamed Synthetic Consumer',name_changed:true,language:'en'});
 const notice=await apply('notify',await review('consumer',2),{title:'Synthetic notice',message:'Remove during erasure.'});
 await apply('delete',await review('consumer',2));
 const after=(await admin('history',{kind:'consumer',id:id(2),action:'edit'})).rows[0];
 assert.equal(after.id,before.id);
 assert.equal(after.previous_value.name,undefined);
 assert.equal(after.new_value.name,undefined);
 assert.equal(after.new_value.name_changed,true);
 const affiliate=(await admin('history',{kind:'affiliate',id:id(11),action:'edit'})).rows[0];
 assert.equal(affiliate.new_value.name,'Renamed Synthetic Affiliate');
 assert.equal(await scalar('select count(*)::int from private.notification_campaigns where id=$1',[notice.notice]),0);
});
