import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL(f,import.meta.url),'utf8');
test('welcome eligibility, service boundary, retries, isolation and lifecycle',async()=>{
 const db=new PGlite();
 const one=async sql=>Object.values((await db.query(sql)).rows[0])[0];
 try{
  await db.exec(read('fixture.sql'));
  await db.exec(`alter table auth.users add raw_app_meta_data jsonb default '{"provider":"email"}',add invited_at timestamptz;
    alter table public.businesses add column if not exists access_status text;
    create table private.account_holds(kind text,target uuid);
    create schema vault;create table vault.decrypted_secrets(name text,decrypted_secret text);
    insert into vault.decrypted_secrets values ('brosura_resend_send_key','re_mock');
    create schema net;create function net.http_post(url text,headers jsonb,body jsonb,timeout_milliseconds int) returns int language sql as 'select 1';
    create function private.ops_record_category(text) returns int language sql as 'select 1';
    set mock.role='service_role';`);
  await db.exec(read('../../sql/20261226210000_welcome_mail.sql'));
  await db.exec("create schema cron;create function cron.schedule(text,text,text) returns int language sql as 'select 1'");
  await db.exec(read('../../sql/20261226210400_welcome_events.sql'));
  await db.exec(read('../../sql/20261226211500_affiliate_welcome_confirmation.sql'));
  await db.exec(`insert into auth.users(id,email,created_at,email_confirmed_at,raw_user_meta_data)
    select gen_random_uuid(),n||'@example.invalid',now()-case when n=4 then interval '3 days' else interval '2 minutes' end,
    case when n<>5 then now() end,jsonb_build_object('welcome_registration',case n when 1 then 'business' when 2 then 'affiliate' else 'consumer' end,'language',case n when 1 then 'ru' when 2 then 'en' else 'other' end) from generate_series(1,6)n;
    insert into private.account_holds select 'person',id from auth.users where email like '6%';
    select private.welcome_tick();`);
  assert.equal(await one('select count(*) from private.welcome_jobs'),0);
  assert.equal(await one("select has_function_privilege('authenticated','public.welcome_dispatch(uuid,text)','execute')"),false);
  await db.exec("update private.welcome_routes set enabled_since=now()-interval '1 hour',ro=audience||'-ro',ru=audience||'-ru',en=audience||'-en';select private.welcome_tick()");
  assert.equal(await one("select count(*) from private.welcome_jobs where audience='affiliate'"),1);
  await db.exec("insert into public.businesses(id,owner_id,access_status,created_at) select gen_random_uuid(),id,'active',now() from auth.users where email like '1%';select private.welcome_tick()");
  const ticket=await one('select ticket from private.welcome_ticket');
  const claim=()=>one("select public.welcome_dispatch('"+ticket+"','claim')");
  const {jobs}=await claim();
  assert.deepEqual(jobs.map(j=>j.template_id).sort(),['affiliate-en','business-ru','consumer-ro']);
  assert.equal(await claim(),null);
  await db.exec("insert into private.affiliate_accounts(id,user_id,status,created_at,application_answers) select gen_random_uuid(),id,'pending',now(),'{}' from auth.users where email like '2%'");
  assert.equal(await one("select count(*) from private.welcome_candidates where audience='affiliate'"),0);
  const retry=jobs.find(j=>j.template_id==='business-ru');
  await db.exec("select public.welcome_dispatch('"+retry.lease+"','retry');update private.welcome_jobs set due=now() where state='waiting';select private.welcome_tick()");
  const again=await one("select public.welcome_dispatch(ticket,'claim') from private.welcome_ticket");
  assert.equal(again.jobs.length,1);assert.equal(again.jobs[0].job_id,retry.job_id);
  await db.exec("select public.welcome_dispatch('"+again.jobs[0].lease+"',gen_random_uuid()::text);select private.welcome_tick()");
  assert.equal(await one("select count(*) from private.welcome_jobs where state='accepted'"),1);
  await db.exec("insert into private.affiliate_accounts(id,user_id,status) select gen_random_uuid(),id,'active' from auth.users where email like '1%';delete from private.affiliate_accounts where status='active';");
  assert.equal(await one('select count(*) from private.welcome_jobs'),3);
  await db.exec("delete from auth.users where email like '1%'");
  assert.equal(await one('select count(*) from private.welcome_jobs'),2);
  assert.equal(await one("select count(*) from private.welcome_jobs where audience='business'"),0);
 }finally{await db.close()}
});
