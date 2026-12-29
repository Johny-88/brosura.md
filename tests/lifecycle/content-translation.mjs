import {after,before,test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const pg=new PGlite();
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const sql=name=>read('../../sql/'+name);
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const scalar=async(statement,parameters=[])=>Object.values((await pg.query(statement,parameters)).rows[0])[0];
const owner=(business,action,data={})=>scalar('select public.brosura_manage_translations($1,$2,$3)',[business,action,data]);
const work=(action,data={})=>scalar('select public.brosura_translation_worker($1,$2)',[action,data]);
const snapshot=(slug,revision=null)=>scalar('select public.brosura_public_snapshot_v1($1,$2)',[slug,revision]);
const role=async(kind,n=0)=>pg.exec("reset role;set mock.role='"+kind+"';set mock.user_id='"+id(n)+"';set role "+kind);
const business=id(4),item=id(8);
const keys=['brosura_business_search','brosura_category_map'];
before(async()=>{
 await pg.exec(read('fixture.sql'));
 await pg.exec(sql('20261213213731_account_lifecycle.sql'));
 for(const key of keys)await pg.exec('alter table public.businesses drop column '+key);
 await pg.exec('alter table public.items drop column brosura_title_search, drop column brosura_category_search; drop table public.brosura_public_revisions;');
 await pg.exec(sql('stage3_discovery_page_v1.sql'));
 await pg.exec(sql('stage4_public_snapshot_v1.sql'));
 await pg.exec(sql('stage7_discovery_search_normalized.sql'));
 await pg.exec(sql('stage9_discovery_business_search.sql'));
 await pg.exec(sql('stage9_discovery_category_map.sql'));
 await pg.exec('create schema cron;create table cron.job(jobid bigint,jobname text);create table cron.job_run_details(jobid bigint,start_time timestamptz,status text)');
 await pg.exec(sql('20261213230000_issue_centre.sql'));
 await pg.exec(sql('20261213230100_issue_centre_hardening.sql'));
 await pg.exec(sql('launch_content_and_payment_guard.sql'));
 await pg.exec(sql('20261230090000_content_translation.sql'));
 await pg.exec(sql('20261230090100_content_translation_ticket.sql'));
 await pg.exec(sql('20261230090200_content_translation_source_slot.sql'));
 await pg.query('insert into auth.users(id) values ($1),($2)',[id(1),id(2)]);
 await pg.query(`insert into public.businesses(id,owner_id,name,slug,published,access_status,description_ru,headline_en,
   contact_details,brochure_content,design,category_key) values
  ($1,$2,'Fixture Studio','fixture-studio',true,'active','Русский оригинал','English cover',
    '{"slogan":{"en":"Original motto"},"phones":["+37312345678"],"address":"Street 89"}',
    '{"itemCategories":[{"key":"cat-k","label":"Îngrijire"}],"about":{"ro":"Despre noi"}}',
    '{"customTextBlocks":{"custom-text-x":{"title":"Promoție","text":"5 ședințe"}}, "templateText":{"announcement":{"ro":"Program nou"}}}', 'other'),
  ($3,$4,'Second Studio','fixture-two',true,'active','Другой текст',null,'{}','{}','{}','other')`,[business,id(1),id(5),id(2)]);
 await pg.query(`insert into public.items(id,business_id,title_en,title_ru,description_en,item_note,category,kind,published,moderation_hidden,price)
 values ($1,$2,'English manicure','Ручной перевод','English description','{"label":"Notă","text":"Fișă 77","allergens":"Lapte"}','cat-k','service',true,false,89),
 ($3,$2,null,'Скрытая услуга',null,null,'','service',true,true,100),
 ($4,$5,null,'Другая услуга',null,null,'','service',true,false,100)`,[item,business,id(9),id(10),id(5)]);
 await pg.exec('grant select on public.businesses,public.items to anon,authenticated;');
});
after(()=>pg.close());
function scenario(name,fn){
 test(name,async()=>{
  await pg.exec('reset role;begin');
  try{await fn();}finally{await pg.exec('rollback;reset role');}
 });
}
const enable=()=>pg.exec('update private.brosura_translation_control set enabled=true,monthly_units=500000,business_daily_units=100000');
const field=async(b=business,path='{title}',i=item)=> (await pg.query('select * from private.brosura_translation_fields where business_id=$1 and path=$2::text[] and item_id is not distinct from $3',[b,path,i])).rows[0];

scenario('inventory is publication scoped and covers visible owner-authored types',async()=>{
 const paths=(await pg.query('select path from private.brosura_translation_fields where business_id=$1',[business])).rows.map(r=>r.path.join('.'));
 for(const path of ['description','headline','title','contact_details.slogan','brochure_content.about','@category.cat-k',
  'design.customTextBlocks.custom-text-x.text','design.templateText.announcement','item_note.label','item_note.text','item_note.allergens']) assert(paths.includes(path),path);
 assert(paths.every(p=>!/phones|address|price/.test(p)));
 assert.equal(await scalar('select count(*)::int from private.brosura_translation_fields where item_id=$1',[id(9)]),0);
});

scenario('unauthorized owners and anon cannot read private or mutate translated fields',async()=>{
 await role('anon');
 assert.equal(await scalar("select has_function_privilege('anon','public.brosura_manage_translations(uuid,text,jsonb)','execute')"),false);
 await assert.rejects(scalar('select count(*) from private.brosura_translation_fields'),/permission denied/);
 await pg.exec('rollback;begin;reset role');
 await role('authenticated',2);
 await assert.rejects(owner(business,'list'),/Not permitted/);
 await pg.exec('rollback;begin;reset role');
 await role('authenticated',2);
 await assert.rejects(work('claim'),/permission denied/);
});

scenario('manual translations preserve pre-existing copies, source and unrelated accounts',async()=>{
 const initial=await field();
 await role('authenticated',1);
 await owner(business,'manual',{id:initial.id,version:initial.edit_version,language:'ro',text:'Manichiură manuală'});
 const list=(await owner(business,'list')).rows.find(r=>r.id===initial.id);
 assert.equal(list.manual.ro.text,'Manichiură manuală');
 assert.equal(list.translations.ru,'Ручной перевод');
 assert.equal(list.translations.en,'English manicure');
 await pg.exec('reset role');
 assert.equal(await scalar('select title_ro from items where id=$1',[item]),null);
 const visible=await snapshot('fixture-studio');
 assert(visible.translations.some(p=>p.item===item&&p.values.ro==='Manichiură manuală'));
 assert(!visible.translations.some(p=>p.item===id(10)));
 assert((await scalar('select public.brosura_translated_search_match($1,$2)',[business,'manichiura'])));
 assert(!(await scalar('select public.brosura_translated_search_match($1,$2)',[id(5),'manichiura'])));
});

scenario('autodetects and records all three source languages with settled-only reads',async()=>{
 await enable();
 const before=await snapshot('fixture-studio');
 await role('service_role');
 const claims=await work('claim');
 assert(claims.length>0);
 assert.deepEqual(await work('claim'),[]);
 const cases=[
  {text:'Program nou',language:'ro',values:{en:'New hours',ru:'Новый график'}},
  {text:'Русский оригинал',language:'ru',values:{en:'Russian original',ro:'Original rusesc'}},
  {text:'English description',language:'en',values:{ro:'Descriere nouă',ru:'Английское описание'}}
 ];
 const jobs=cases.map(c=>({...claims.find(j=>j.text===c.text),...c}));
 assert.equal((await work('reserve',{jobs:jobs.map(j=>({id:j.id,lease:j.lease,units:1000}))})).length,3);
 for(const j of jobs)assert.equal(await work('finish',{...j,outcome:'translated'}),true);
 await pg.exec('reset role');
 const after=await snapshot('fixture-studio',before.revision);
 assert.notEqual(after.revision,before.revision);
 for(const {text,language,values} of cases)assert(after.translations.some(t=>t.values[language]===text&&
  Object.entries(values).every(([l,v])=>t.values[l]===v)));
});

scenario('reserved capacity, provider retries and stale jobs survive concurrent source edits',async()=>{
 await enable();
 await pg.exec('update private.brosura_translation_control set monthly_units=20,business_daily_units=20');
 const f=await field();
 await role('service_role');
 const until=(await work('claim')).find(x=>x.id===f.id);
 assert.deepEqual(await work('reserve',{jobs:[{...until,units:15}]}),[f.id]);
 assert.deepEqual(await work('reserve',{jobs:[{...until,units:15}]}),[]);
 assert.equal(await work('finish',{...until,outcome:'temporary'}),true);
 await pg.exec('reset role');
 const retry=await field();
 assert.equal(retry.state,'pending');
 assert.equal(retry.attempts,1);
 assert.equal(await scalar('select units::int from private.brosura_translation_usage'),15);
 await pg.query('update public.items set title_ru=$1 where id=$2',['Обновлённое название',item]);
 const fresh=await field();
 assert.notEqual(fresh.revision,f.revision);
 assert.deepEqual(fresh.automatic,{});
 await role('service_role');
 const next=(await work('claim')).find(x=>x.id===f.id);
 assert.deepEqual(await work('reserve',{jobs:[{...next,units:6}]}),[]);
 assert.equal(await work('finish',{...until,outcome:'translated',language:'en',values:{ro:'Expirat'}}),false);
});

scenario('suspension and erasure hide and cascade translation resources only for the affected business',async()=>{
 await pg.query("update public.businesses set access_status='suspended' where id=$1",[business]);
 assert.equal((await snapshot('fixture-studio')).status,'missing');
 await role('anon');
 assert.deepEqual(await scalar('select public.brosura_content_snapshot_translations($1,$2)',[business,[item]]),[]);
 await pg.exec('reset role');
 await pg.query('delete from public.businesses where id=$1',[business]);
 assert.equal(await scalar('select count(*)::int from private.brosura_translation_fields where business_id=$1',[business]),0);
 assert((await scalar('select count(*)::int from private.brosura_translation_fields where business_id=$1',[id(5)]))>0);
});


scenario('scheduler tickets require service authority and can only be consumed once',async()=>{
 await enable();
 await pg.query("update private.brosura_translation_control set worker_ticket=$1,worker_ticket_expires=now()+interval '1 minute'",[id(91)]);
 assert.equal(await scalar("select has_function_privilege('anon','public.brosura_translation_authorize(uuid)','execute')"),false);
 await role('service_role');
 assert.equal(await scalar('select public.brosura_translation_authorize($1)',[id(92)]),false);
 assert.equal(await scalar('select public.brosura_translation_authorize($1)',[id(91)]),true);
 assert.equal(await scalar('select public.brosura_translation_authorize($1)',[id(91)]),false);
});

scenario('owner conflicts retain the manual copy and require review after original edits',async()=>{
 const initial=await field();
 await role('authenticated',1);
 await owner(business,'manual',{id:initial.id,version:initial.edit_version,language:'ro',text:'Text verificat'});
 await pg.exec('savepoint stale_editor');
 await assert.rejects(owner(business,'manual',{id:initial.id,version:initial.edit_version,language:'ro',text:'Text simultan'}),/Content changed/);
 await pg.exec('rollback to savepoint stale_editor;reset role');
 await pg.query("update public.items set title_ru='Новое исходное название' where id=$1",[item]);
 const updated=await field();
 assert.equal(updated.manual.ro.text,'Text verificat');
 assert.notEqual(updated.manual.ro.revision,updated.revision);
 await role('authenticated',1);
 const row=(await owner(business,'list')).rows.find(r=>r.id===initial.id);
 assert.equal(row.translations.ro,undefined);
 assert.equal(row.translations.ru,'Новое исходное название');
});


scenario('editing a legacy translation reuses automatic copies until the original field is edited',async()=>{
 await enable();
 const f=await field(business,'{description}',item);
 await role('service_role');
 const claimed=(await work('claim')).find(x=>x.id===f.id);
 await work('reserve',{jobs:[{...claimed,units:100}]});
 assert.equal(await work('finish',{...claimed,outcome:'translated',language:'en',values:{ro:'Descriere automată',ru:'Автоматическое описание'}}),true);
 await pg.exec('reset role');
 await pg.query("update public.items set description_ro='Descriere corectată' where id=$1",[item]);
 const next=await field(business,'{description}',item);
 assert.equal(next.revision,f.revision);
 assert.equal(next.source_slot,'en');
 assert.equal(next.automatic.ru,'Автоматическое описание');
 assert.equal((await snapshot('fixture-studio')).translations.find(p=>p.item===item&&p.path[0]==='description').values.ro,'Descriere corectată');
 await pg.query("update public.items set description_en='Changed original' where id=$1",[item]);
 const updated=await field(business,'{description}',item);
 assert.notEqual(updated.revision,f.revision);
 assert.deepEqual(updated.automatic,{});
});
