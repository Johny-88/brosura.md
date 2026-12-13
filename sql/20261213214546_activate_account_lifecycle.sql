-- Separate opt-in. Never apply automatically, to recovery copies, or to a different project.
-- Both Vault entries and the deployment's pinned project must match. See the runbook.
begin;
do $$
begin
 if exists(select 1 from pg_db_role_setting s cross join lateral unnest(s.setconfig) cfg
  where (s.setrole=0 or s.setrole='authenticator'::regrole) and cfg like 'pgrst.db_pre_request=%')
  or coalesce(current_setting('pgrst.db_pre_request',true),'')<>'' then
   raise exception 'Review existing pre-request hook before activation';
 end if;
 if not exists(select from vault.decrypted_secrets where name='account_cleanup_project' and decrypted_secret ~ '^[a-z0-9]{20}$')
 or not exists(select from vault.decrypted_secrets where name='account_cleanup_secret' and decrypted_secret ~ '^[a-f0-9]{64}$')
 or not exists(select from pg_extension where extname='pg_net')
 or not exists(select from pg_extension where extname='pg_cron') then raise exception 'Missing scheduler configuration'; end if;
end $$;
create function private.account_schedule() returns void language plpgsql security definer set search_path='' as $$
declare ref text; key_value text;
begin
 if not exists(select from private.account_control where singleton and enabled and
   (heartbeat is null or heartbeat<now()-interval '2 minutes' or exists(
    select from private.account_events where state in ('pending','working') and due<=now()
   ))) then return; end if;
 select decrypted_secret into strict ref from vault.decrypted_secrets where name='account_cleanup_project';
 select decrypted_secret into strict key_value from vault.decrypted_secrets where name='account_cleanup_secret';
 if ref !~ '^[a-z0-9]{20}$' or key_value !~ '^[a-f0-9]{64}$' then raise exception 'Invalid scheduler configuration'; end if;
 perform net.http_post(url:='https://'||ref||'.supabase.co/functions/v1/account-cleanup',
   headers:=jsonb_build_object('Content-Type','application/json','x-account-worker',key_value),
   body:='{}'::jsonb,timeout_milliseconds:=55000);
end $$;
revoke all on function private.account_schedule() from public,anon,authenticated,service_role;
alter role authenticator set pgrst.db_pre_request='private.account_request_check';
notify pgrst,'reload config';
select cron.schedule('brosura-account-cleanup','* * * * *','select private.account_schedule()');
-- Keep off until the hook and isolation have been independently verified.
commit;
