-- Role-specific events, including existing logins applying to become affiliates.
alter table private.welcome_jobs drop constraint welcome_jobs_pkey,
 add primary key(user_id,audience),
 add business_id uuid references public.businesses(id) on delete cascade,
 add affiliate_id uuid references private.affiliate_accounts(id) on delete cascade;
create index welcome_business on private.welcome_jobs(business_id) where business_id is not null;
create index welcome_affiliate on private.welcome_jobs(affiliate_id) where affiliate_id is not null;
create or replace view private.welcome_candidates with (security_invoker=true) as
 select u.id,u.email,e.happened confirmed,r.audience,
 case u.raw_user_meta_data->>'language' when 'en' then r.en when 'ru' then r.ru else r.ro end template_id,
 e.business_id,e.affiliate_id
 from private.welcome_routes r
 cross join lateral (
  select id uid,email_confirmed_at happened,null::uuid business_id,null::uuid affiliate_id from auth.users
  where r.audience='consumer' and created_at>=r.enabled_since and created_at>now()-interval '7 days'
   and raw_user_meta_data->>'welcome_registration'='consumer' and raw_app_meta_data->>'provider'='email'
  union all
  select owner_id,created_at,id,null from public.businesses
   where r.audience='business' and access_status='active' and created_at>=r.enabled_since
  union all
  select user_id,created_at,null,id from private.affiliate_accounts
   where r.audience='affiliate' and status='pending' and created_at>=r.enabled_since and application_answers is not null
 ) e join auth.users u on u.id=e.uid
 where e.happened>now()-interval '20 hours' and e.happened<=now()
 and u.email_confirmed_at is not null and u.invited_at is null and u.deleted_at is null
 and (u.banned_until is null or u.banned_until<=now())
 and u.email is not null and u.email<>'' and not exists(select from private.admin_users where user_id=u.id)
 and not exists(select from private.account_holds where kind='person' and target=u.id);

create or replace function private.welcome_tick() returns void language plpgsql set search_path='' as $$
declare token uuid:=gen_random_uuid();
begin
 if not pg_try_advisory_xact_lock(741088992) then return;end if;
 delete from private.welcome_jobs where confirmed<=now()-interval '30 days';
 if not exists(select from private.welcome_routes where enabled_since is not null) then return;end if;
 if not exists(select from vault.decrypted_secrets where name='brosura_resend_send_key' and decrypted_secret like 're\_%')
 then perform private.ops_record_category('infrastructure_error');return;end if;
 insert into private.welcome_jobs(user_id,confirmed,audience,template_id,business_id,affiliate_id)
 select c.id,c.confirmed,c.audience,c.template_id,c.business_id,c.affiliate_id from private.welcome_candidates c
 where not exists(select from private.welcome_jobs j where j.user_id=c.id and j.audience=c.audience)
 order by c.confirmed limit 20 on conflict do nothing;
 if exists(select from private.welcome_jobs where state in ('waiting','sending') and (attempts>=5 and due<=now() or confirmed<=now()-interval '20 hours')) then
  update private.welcome_jobs set state='failed',lease=null where state in ('waiting','sending') and (attempts>=5 and due<=now() or confirmed<=now()-interval '20 hours');
  perform private.ops_record_category('infrastructure_error');
 end if;
 if not exists(select from private.welcome_jobs j join private.welcome_candidates c on c.id=j.user_id and c.audience=j.audience and c.confirmed=j.confirmed and c.business_id is not distinct from j.business_id and c.affiliate_id is not distinct from j.affiliate_id
 where j.state in ('waiting','sending') and j.due<=now()) then return;end if;
 if exists(select from private.welcome_ticket where expires<now()) then perform private.ops_record_category('infrastructure_error');end if;
 insert into private.welcome_ticket(singleton,ticket,expires) values(true,token,now()+interval '50 seconds')
 on conflict(singleton) do update set ticket=excluded.ticket,expires=excluded.expires,inspect=false;
 perform net.http_post(url:='https://eyzcrtrnpngixcpdvzlg.supabase.co/functions/v1/welcome-mail',
 headers:=jsonb_build_object('Content-Type','application/json','x-welcome-ticket',token),
 body:='{}'::jsonb,timeout_milliseconds:=45000);
end $$;
revoke all on function private.welcome_tick() from public,anon,authenticated,service_role;

-- A one-use scheduler ticket plus service credentials are required. Callers cannot specify recipients.
create or replace function private.welcome_dispatch(p_ticket uuid,p_outcome text) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare secret text; jobs jsonb; audit_only boolean;
begin
 if auth.role() is distinct from 'service_role' then raise insufficient_privilege;end if;
 if p_outcome='claim' then
  delete from private.welcome_ticket where ticket=p_ticket and expires>now() returning inspect into audit_only;
  if not found then return null;end if;
  select decrypted_secret into secret from vault.decrypted_secrets where name='brosura_resend_send_key';
  if secret is null then return null;end if;
  if audit_only then return jsonb_build_object('key',secret,'inspect',true);end if;
  with selected as (
   select j.job_id,c.email from private.welcome_jobs j join private.welcome_candidates c
   on c.id=j.user_id and c.audience=j.audience and c.confirmed=j.confirmed and c.business_id is not distinct from j.business_id and c.affiliate_id is not distinct from j.affiliate_id
   where j.state in ('waiting','sending') and j.due<=now() and j.attempts<5
   order by j.confirmed limit 5 for update of j skip locked
  ), leased as (
   update private.welcome_jobs j set lease=gen_random_uuid(),attempts=attempts+1,state='sending',due=now()+interval '5 minutes'
   from selected s where j.job_id=s.job_id returning j.job_id,j.lease,j.template_id,s.email
  ) select jsonb_agg(to_jsonb(leased)) into jobs from leased;
  if jobs is null then return null;end if;
  return jsonb_build_object('key',secret,'jobs',jobs);
 end if;
 if p_outcome is null or (p_outcome not in ('retry','failed') and p_outcome !~ '^[a-f0-9-]{36}$') then raise invalid_parameter_value;end if;
 update private.welcome_jobs set
 state=case when p_outcome='retry' and attempts<5 then 'waiting' when p_outcome in ('retry','failed') then 'failed' else 'accepted' end,
 provider_id=case when p_outcome not in ('retry','failed') then p_outcome::uuid end,
 due=now()+make_interval(mins=>2*attempts*attempts),lease=null
 where lease=p_ticket and state='sending';
 if found and p_outcome in ('retry','failed') then
  begin perform private.ops_record_category('infrastructure_error');exception when others then null;end;
 end if;
 return null;
end $$;
revoke all on function private.welcome_dispatch(uuid,text) from public,anon,authenticated;
-- Disabled routes never dispatch. Job runs independently of authentication and never calls a provider while idle.
select cron.schedule('brosura-welcome-mail','* * * * *','select private.welcome_tick()');
