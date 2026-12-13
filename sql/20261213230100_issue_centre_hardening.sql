-- Keep privileged implementations private, matching the existing RPC architecture.
-- Capture only transitions to operational failure, never successful requests.
begin;
alter function public.admin_issue_centre() set schema private;
alter function public.ops_report_issue(text) set schema private;
create function private.ops_record_category(p_code text) returns void
 language plpgsql set search_path='' as $$
begin
 if p_code is null or p_code not in ('push_error','inbox_error','sms_error','billing_error','affiliate_error','advertising_error','account_error','storage_error','database_error','infrastructure_error','security_error','traffic_error') then
  raise exception 'Unknown issue category' using errcode='22023';
 end if;
 insert into private.ops_incidents(code,occurrences,first_seen,last_seen) values(p_code,1,now(),now())
 on conflict(code) do update set
 occurrences=case when private.ops_incidents.first_seen<now()-interval '30 days' then 1 else least(2147483647,private.ops_incidents.occurrences+1) end,
 first_seen=case when private.ops_incidents.first_seen<now()-interval '30 days' then now() else private.ops_incidents.first_seen end,last_seen=now();
end $$;
revoke all on function private.ops_record_category(text) from public,anon,authenticated,service_role;
create or replace function private.ops_report_issue(p_code text) returns void
 language plpgsql security definer set search_path='' as $$
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service only' using errcode='42501';end if;
 perform private.ops_record_category(p_code);
end $$;
create function public.admin_issue_centre() returns jsonb
 language sql security invoker set search_path='' as $$select private.admin_issue_centre()$$;
create function public.ops_report_issue(p_code text) returns void
 language sql security invoker set search_path='' as $$select private.ops_report_issue(p_code)$$;
revoke all on function public.admin_issue_centre(),private.admin_issue_centre() from public,anon,authenticated,service_role;
grant execute on function public.admin_issue_centre(),private.admin_issue_centre() to authenticated;
revoke all on function public.ops_report_issue(text),private.ops_report_issue(text) from public,anon,authenticated,service_role;
grant execute on function public.ops_report_issue(text),private.ops_report_issue(text) to service_role;
create function private.ops_failure_transition() returns trigger
 language plpgsql security definer set search_path='' as $$
begin
 -- Never record payloads, identifiers, raw messages or provider secrets.
 -- The reporting path must never prevent the original operation from succeeding.
 begin
  if tg_table_schema='private' and tg_table_name='notification_delivery_queue' then
   perform private.ops_record_category('push_error');
  elsif tg_table_schema='private' and tg_table_name='account_events' then
   perform private.ops_record_category('account_error');
  elsif tg_table_schema='private' and tg_table_name='sms_jobs' then
   perform private.ops_record_category('sms_error');
  end if;
 exception when others then null;
 end;
 return new;
end $$;
revoke all on function private.ops_failure_transition() from public,anon,authenticated,service_role;
create trigger ops_push_error_transition after update of last_error on private.notification_delivery_queue
 for each row when (new.last_error is not null and new.last_error is distinct from old.last_error)
 execute function private.ops_failure_transition();
create trigger ops_account_error_transition after update of state on private.account_events
 for each row when (new.state='failed' and old.state is distinct from new.state)
 execute function private.ops_failure_transition();
create trigger ops_sms_error_transition after update of status on private.sms_jobs
 for each row when (new.status in ('failed','rejected','undelivered') and old.status is distinct from new.status)
 execute function private.ops_failure_transition();
commit;
