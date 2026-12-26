-- New confirmed password registrations only. No code runs in the signup transaction.
create table private.welcome_routes (
 audience text primary key check(audience in ('consumer','business','affiliate')),
 ro text, ru text, en text, enabled_since timestamptz,
 check(enabled_since is null or (coalesce(length(trim(ro)),0)>0 and coalesce(length(trim(ru)),0)>0 and coalesce(length(trim(en)),0)>0))
);
insert into private.welcome_routes(audience) values ('consumer'),('business'),('affiliate');
create table private.welcome_jobs (
 user_id uuid primary key references auth.users(id) on delete cascade,
 job_id uuid unique not null default gen_random_uuid(),
 audience text not null references private.welcome_routes,
 template_id text not null, confirmed timestamptz not null,
 attempts int not null default 0, due timestamptz not null default now(),
 state text not null default 'waiting' check(state in ('waiting','sending','accepted','failed')),
 lease uuid, provider_id uuid
);
create table private.welcome_ticket(singleton boolean primary key check(singleton),ticket uuid not null,expires timestamptz not null,inspect boolean not null default false);
alter table private.welcome_routes enable row level security;
alter table private.welcome_jobs enable row level security;
alter table private.welcome_ticket enable row level security;
revoke all on private.welcome_routes,private.welcome_jobs,private.welcome_ticket from public,anon,authenticated,service_role;

-- Metadata controls copy only. It never grants privileges or chooses the destination address.
create view private.welcome_candidates with (security_invoker=true) as
 select u.id,u.email,u.email_confirmed_at confirmed,r.audience,
 case u.raw_user_meta_data->>'language' when 'en' then r.en when 'ru' then r.ru else r.ro end template_id
 from auth.users u join private.welcome_routes r on r.audience=u.raw_user_meta_data->>'welcome_registration'
 where u.created_at>=r.enabled_since and u.email_confirmed_at>=u.created_at
 and u.created_at>now()-interval '7 days' and u.email_confirmed_at>now()-interval '20 hours' and u.email_confirmed_at<=now()
 and u.raw_app_meta_data->>'provider'='email' and u.invited_at is null
 and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())
 and u.email is not null and u.email<>'' and not exists(select from private.admin_users where user_id=u.id)
 and not exists(select from private.account_holds where kind='person' and target=u.id)
 and not exists(select from private.affiliate_accounts where user_id=u.id and status='suspended')
 and not exists(select from public.businesses where owner_id=u.id and access_status<>'active');
revoke all on private.welcome_candidates from public,anon,authenticated,service_role;

create function private.welcome_tick() returns void language plpgsql set search_path='' as $$
declare token uuid:=gen_random_uuid();
begin
 if not pg_try_advisory_xact_lock(741088992) then return;end if;
 delete from private.welcome_jobs where confirmed<=now()-interval '30 days';
 if not exists(select from private.welcome_routes where enabled_since is not null) then return;end if;
 if not exists(select from vault.decrypted_secrets where name='brosura_resend_send_key' and decrypted_secret like 're\_%')
 then perform private.ops_record_category('infrastructure_error');return;end if;
 insert into private.welcome_jobs(user_id,confirmed,audience,template_id)
 select c.id,c.confirmed,c.audience,c.template_id from private.welcome_candidates c
 where not exists(select from private.welcome_jobs j where j.user_id=c.id)
 order by c.confirmed limit 20 on conflict do nothing;
 if exists(select from private.welcome_jobs where state in ('waiting','sending') and (attempts>=5 and due<=now() or confirmed<=now()-interval '20 hours')) then
  update private.welcome_jobs set state='failed',lease=null where state in ('waiting','sending') and (attempts>=5 and due<=now() or confirmed<=now()-interval '20 hours');
  perform private.ops_record_category('infrastructure_error');
 end if;
 if not exists(select from private.welcome_jobs j join private.welcome_candidates c on c.id=j.user_id and c.audience=j.audience and c.confirmed=j.confirmed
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
create function private.welcome_dispatch(p_ticket uuid,p_outcome text) returns jsonb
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
   select j.user_id,c.email from private.welcome_jobs j join private.welcome_candidates c
   on c.id=j.user_id and c.audience=j.audience and c.confirmed=j.confirmed
   where j.state in ('waiting','sending') and j.due<=now() and j.attempts<5
   order by j.confirmed limit 5 for update of j skip locked
  ), leased as (
   update private.welcome_jobs j set lease=gen_random_uuid(),attempts=attempts+1,state='sending',due=now()+interval '5 minutes'
   from selected s where j.user_id=s.user_id returning j.job_id,j.lease,j.template_id,s.email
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
create function public.welcome_dispatch(p_ticket uuid,p_outcome text) returns jsonb
 language sql security invoker set search_path='' as $$select private.welcome_dispatch(p_ticket,p_outcome)$$;
revoke all on function private.welcome_dispatch(uuid,text),public.welcome_dispatch(uuid,text) from public,anon,authenticated;
grant execute on function private.welcome_dispatch(uuid,text),public.welcome_dispatch(uuid,text) to service_role;
notify pgrst,'reload schema';

-- Owner-only configuration. Null enabled_since means off. Publish all three translations first.
create function private.configure_welcome(p_audience text,p_ro text,p_ru text,p_en text) returns void
language plpgsql set search_path='' as $$
begin
 if not exists(select from vault.decrypted_secrets where name='brosura_resend_send_key' and decrypted_secret ~ '^re_[A-Za-z0-9_-]{12,}$') then
  raise exception 'Missing welcome sending key';end if;
 if exists(select from unnest(array[p_ro,p_ru,p_en]) t where t is null or t !~ '^[A-Za-z0-9_-]{3,120}$')
 or p_ro=p_ru or p_ro=p_en or p_ru=p_en then raise exception 'Expected three distinct published template IDs';end if;
 update private.welcome_routes set ro=p_ro,ru=p_ru,en=p_en,enabled_since=coalesce(enabled_since,clock_timestamp()) where audience=p_audience;
 if not found then raise exception 'Unknown audience';end if;
end $$;
revoke all on function private.configure_welcome(text,text,text,text) from public,anon,authenticated,service_role;
create index welcome_expiry on private.welcome_jobs(confirmed);
