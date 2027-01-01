import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite();
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const text=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const run=sql=>db.exec(sql);
const scalar=async(sql,params=[])=>Object.values((await db.query(sql,params)).rows[0])[0];
const admin=(action,data={})=>scalar('select public.admin_seo($1,$2::jsonb)',[action,JSON.stringify(data)]);
const projection=(kind,target)=>scalar('select public.brosura_seo_public($1,$2)',[kind,target]);
const cfg=(kind,target,locale='ro',fields={})=>({kind,target,locale,...fields});
const snapshot=(slug,revision=null)=>scalar('select public.brosura_public_snapshot_v1($1,$2)',[slug,revision]);

before(async()=>{
 await run(text('fixture.sql'));
 await run(text('../../sql/20261213213731_account_lifecycle.sql'));
 await run(text('seed.sql'));
 await run(`alter table auth.sessions add column aal text not null default 'aal1';
  create table auth.mfa_factors(user_id uuid references auth.users on delete cascade,status text,factor_type text,friendly_name text,id uuid primary key default gen_random_uuid());
  create or replace function auth.jwt() returns jsonb language sql as \$\$select jsonb_build_object('session_id',current_setting('mock.session_id'),'aal',current_setting('mock.aal',true))\$\$;
  grant usage on schema private to anon,authenticated;
  create table private.ops_incidents(code text primary key,last_seen timestamptz not null default now());
  create function private.ops_record_category(value text) returns void language sql
   as \$\$insert into private.ops_incidents(code) values(value) on conflict (code) do update set last_seen=now()\$\$;
  update businesses set published=true,access_status='active',name=slug;
  update items set published=true,moderation_hidden=false,kind='product';
  insert into public.brosura_public_revisions select gen_random_uuid(),id from public.businesses
   on conflict (business_id) do update set revision=excluded.revision;
  grant select on public.businesses,public.items,public.brosura_public_revisions to anon;
 `);
 const stage4=text('../../sql/stage4_public_snapshot_v1.sql');
 await run(stage4.slice(stage4.indexOf('create function public.brosura_public_snapshot_v1')));
 await run(text('../../sql/20261213231000_admin_mfa.sql'));
 await run(`update auth.sessions set aal='aal2' where id='${id(31)}';
 insert into auth.mfa_factors(user_id,status,factor_type) values('${id(31)}','verified','totp');
 set mock.aal='aal2';`);
 await run(text('../../sql/20270101213000_admin_seo_management.sql'));
});
after(()=>db.close());

function scenario(name,fn){
 test(name,async()=>{
  await run('begin');
  try{await fn()}finally{await run('rollback')}
 });
}
async function rejectInTransaction(fn,expression){
 await run('savepoint rejected');
 try{await assert.rejects(fn,expression)}finally{await run('rollback to rejected');await run('release savepoint rejected')}
}

scenario('SEO management requires live administrator MFA and denies direct writes',async()=>{
 assert.equal(await scalar("select has_function_privilege('anon','public.admin_seo(text,jsonb)','execute')"),false);
 assert.equal(await scalar("select has_table_privilege('authenticated','private.seo_overrides','update')"),false);
 await run('set role authenticated');
 assert.equal(await admin('authorize'),true);
 await run("set mock.aal='aal1'");
 await rejectInTransaction(()=>admin('authorize'),/MFA required/);
 await run(`set mock.aal='aal2';set mock.user_id='${id(32)}';set mock.session_id='${id(32)}'`);
 await rejectInTransaction(()=>admin('authorize'),/administrator session/i);
 await run('reset role');
 await run(`set mock.user_id='${id(31)}';set mock.session_id='${id(31)}';delete from auth.sessions where id='${id(31)}'`);
 await rejectInTransaction(()=>admin('authorize'),/administrator session/i);
});
scenario('edits, reset, language rules and regeneration share a fresh snapshot revision',async()=>{
 const first=await snapshot('one');
 const one=cfg('business',id(4)),en=cfg('business',id(4),'en'),item=cfg('item',id(7));
 await run('set role authenticated');
 const saved=await admin('save',{...one,title:'Verified bakery',description:'Local menu details',noindex:true});
 await admin('save',{...en,title:'English bakery',noindex:true});
 await admin('save',{...item,title:'Sourdough',description:'Freshly baked on site.'});
 await rejectInTransaction(()=>admin('save',{...one,title:'Lost write'}),/changed/);
 const regenerated=await admin('regenerate',{...one,revision:saved.revision});
 assert.equal(regenerated.title,'Verified bakery');
 await run('reset role');
 const current=await snapshot('one',first.revision),card=await projection('card','one');
 assert.notEqual(current.revision,first.revision);
 assert.equal(current.seo.business.ro.og_nonce,card.og_nonce);
 assert.equal(current.seo.business.ro.noindex,true);
 assert.equal(current.seo.business.en.noindex,undefined);
 assert.equal(current.seo.items[id(7)].ro.title,'Sourdough');
 assert.equal((await snapshot('two')).seo.business.ro,undefined);
 const trimmed=await admin('reset',{...one,revision:regenerated.revision});
 assert.equal(trimmed.title,null);
 assert.equal(trimmed.noindex,false);
 assert.equal((await snapshot('one')).seo.business.ro.og_nonce,card.og_nonce);
 const actions=(await admin('history')).filter(row=>row.target===id(4));
 assert(actions.some(row=>row.action==='save'&&row.eligibility_after));
 assert(actions.some(row=>row.action==='reset'&&!row.eligibility_after));
 assert(actions.every(row=>row.actor===id(31)));
});
scenario('redirects, exclusions and scope resist collisions and follow public lifecycle',async()=>{
 const destination=id(4),redirect={target:destination,source:'bakery-old'};
 await rejectInTransaction(()=>admin('redirect_add',{...redirect,source:'first'}),/unused source/);
 await rejectInTransaction(()=>admin('redirect_add',{...redirect,source:'business'}),/Invalid redirect source/);
 await rejectInTransaction(()=>admin('redirect_add',{...redirect,source:'one'}),/canonical brochure/);
 await rejectInTransaction(()=>admin('save',cfg('landing','/director/categorii/unknown','ro',{title:'Unknown'})),/target unavailable/i);
 await admin('save',cfg('landing','/director/categorii/cafenele','ro',{noindex:true}));
 assert.deepEqual(await projection('landing_exclusions',''),['/director/categorii/cafenele']);
 assert.equal(await admin('redirect_add',redirect),true);
 await run(`update public.businesses set custom_slug='new-bakery' where id='${destination}'`);
 assert.deepEqual(await projection('redirect','bakery-old'),{id:destination,slug:'new-bakery'});
 await run(`update businesses set access_status='suspended' where id='${destination}'`);
 assert.equal(await projection('redirect','bakery-old'),null);
 assert.equal(await projection('card','new-bakery'),null);
 assert.deepEqual(await snapshot('new-bakery'),{status:'missing'});
 const rows=await admin('redirects');
 assert.equal(rows[0].active,false);
 await admin('redirect_remove',{source:redirect.source,revision:rows[0].revision});
 assert.deepEqual(await admin('redirects'),[]);
});
scenario('the account lifecycle removes SEO records and preserves other businesses and their shared owner',async()=>{
 const target=id(4),other=id(5);
 await admin('save',cfg('business',target,'ro',{title:'Removed business override'}));
 await admin('save',cfg('item',id(7),'ro',{title:'Removed item override'}));
 await admin('save',cfg('business',other,'ro',{title:'Other business override'}));
 await admin('save',cfg('platform','directory','ro',{title:'Platform override'}));
 await admin('redirect_add',{source:'old-one',target});
 const review=await scalar('select public.admin_accounts($1,$2::jsonb)',['preview',JSON.stringify({kind:'business',id:target})]);
 await scalar('select public.admin_accounts($1,$2::jsonb)',['delete',JSON.stringify({
  kind:'business',id:target,token:review.token,confirmation:review.challenge,reason:'testing'
 })]);
 for(const table of ['seo_overrides','seo_redirects','seo_history']){
  assert.equal(await scalar('select count(*)::int from private.'+table+' where business_id=$1',[target]),0);
 }
 assert.equal((await snapshot('two')).seo.business.ro.title,'Other business override');
 assert.equal((await projection('platform','directory')).ro.title,'Platform override');
 assert.equal(await scalar('select count(*)::int from auth.users where id=$1',[id(1)]),1);
});
