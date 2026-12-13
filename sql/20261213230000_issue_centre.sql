-- Read-only live operational indicators plus bounded service-only failure counters.
-- No per-visitor logging, new scheduler, user identifiers, raw messages or secrets.
begin;
create table private.ops_incidents (
 code text primary key check(code in ('push_error','inbox_error','sms_error','billing_error','affiliate_error','advertising_error','account_error','storage_error','database_error','infrastructure_error','security_error','traffic_error')),
 occurrences bigint not null check(occurrences between 1 and 2147483647),
 first_seen timestamptz not null,
 last_seen timestamptz not null
);
alter table private.ops_incidents enable row level security;
revoke all on private.ops_incidents from public,anon,authenticated,service_role;
create function public.ops_report_issue(p_code text) returns void
 language plpgsql security definer set search_path='' as $$
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service only' using errcode='42501'; end if;
 if p_code is null or p_code not in ('push_error','inbox_error','sms_error','billing_error','affiliate_error','advertising_error','account_error','storage_error','database_error','infrastructure_error','security_error','traffic_error') then
  raise exception 'Unknown issue category' using errcode='22023';
 end if;
 insert into private.ops_incidents(code,occurrences,first_seen,last_seen) values(p_code,1,now(),now())
 on conflict(code) do update set
 occurrences=case when private.ops_incidents.last_seen<now()-interval '30 days' then 1 else least(2147483647,private.ops_incidents.occurrences+1) end,
 first_seen=case when private.ops_incidents.last_seen<now()-interval '30 days' then now() else private.ops_incidents.first_seen end,last_seen=now();
end $$;
revoke all on function public.ops_report_issue(text) from public,anon,authenticated,service_role;
grant execute on function public.ops_report_issue(text) to service_role;
create function public.admin_issue_centre() returns jsonb
 language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 perform private.account_admin();
 -- Existing aggregate counters and queue indexes; limit matching rows and sample IDs.
 with indicators as (
 select 'push_failed'::text code,'push'::text category,'warning'::text severity,
 coalesce((select sum(x.push_failed) from (select c.push_failed from private.campaign_counters c where c.push_failed>0 limit 501)x),0)::bigint count,
 coalesce((select jsonb_agg(x.campaign_id) from (select campaign_id from private.campaign_counters where push_failed>0 order by campaign_id limit 5)x),'[]'::jsonb) refs
 union all select 'push_queue','push','warning', (select count(*) from (select 1 from private.notification_delivery_queue where completed_at is null and next_run_at<now()-interval '5 minutes' limit 501)x),coalesce((select jsonb_agg(x.campaign_id) from (select campaign_id from private.notification_delivery_queue where completed_at is null and next_run_at<now()-interval '5 minutes' order by next_run_at limit 5)x),'[]'::jsonb)
 union all select 'push_worker_error','push','warning',(select count(*) from (select 1 from private.notification_delivery_queue where last_error is not null and completed_at is null limit 501)x),'[]'::jsonb
 union all select 'inbox_queue','inbox','warning',(select count(*) from (select 1 from private.notification_recipient_queue where completed_at is null and not cancelled and next_run_at<now()-interval '5 minutes' limit 501)x),coalesce((select jsonb_agg(x.campaign_id) from (select campaign_id from private.notification_recipient_queue where completed_at is null and not cancelled and next_run_at<now()-interval '5 minutes' order by next_run_at limit 5)x),'[]'::jsonb)
 union all select 'sms_failed','sms','warning',(select count(*) from (select 1 from private.sms_jobs where status in ('failed','rejected','undelivered') and created_at>now()-interval '30 days' limit 501)x),'[]'::jsonb
 union all select 'payout_overdue','affiliate','warning',(select count(*) from (select 1 from private.affiliate_payout_requests where status='pending' and requested_at<now()-interval '7 days' limit 501)x),coalesce((select jsonb_agg(x.id) from (select id from private.affiliate_payout_requests where status='pending' and requested_at<now()-interval '7 days' order by requested_at limit 5)x),'[]'::jsonb)
 union all select 'deletion_failed','account','critical',(select count(*) from (select 1 from private.account_events where state='failed' limit 501)x),coalesce((select jsonb_agg(x.id) from (select id from private.account_events where state='failed' order by created_at desc limit 5)x),'[]'::jsonb)
 union all select 'deletion_stalled','account','critical',(select count(*) from (select 1 from private.account_events where state in ('pending','working') and due<now()-interval '10 minutes' limit 501)x),'[]'::jsonb
 union all select 'cleanup_worker','storage','critical',(select count(*) from private.account_control where enabled and (heartbeat is null or heartbeat<now()-interval '5 minutes')),'[]'::jsonb
 union all select 'cleanup_disabled','account','warning',(select count(*) from private.account_control where not enabled),'[]'::jsonb
 union all select 'scheduler_failures','infrastructure','warning',(select count(*) from (select 1 from cron.job_run_details d join cron.job j on j.jobid=d.jobid where j.jobname in ('brosura-notification-worker','brosura-notification-retention','brosura-account-cleanup') and d.start_time>now()-interval '24 hours' and d.status='failed' limit 501)x),'[]'::jsonb
 union all select 'notification_worker_off','infrastructure','warning',(select count(*) from private.notification_worker_control where not enabled),'[]'::jsonb
 union all select 'expired_worker_lease','infrastructure','warning',(select count(*) from private.notification_worker_control where lease is not null and lease_until<now()-interval '5 minutes'),'[]'::jsonb
 union all select 'database_connections','database','critical',case when (select count(*) from pg_stat_activity)*100>=current_setting('max_connections')::int*80 then (select count(*) from pg_stat_activity) else 0 end,'[]'::jsonb
 union all select 'traffic_threshold','traffic','warning',(select count(*) from (select 1 from private.brosura_stat_budget where minute>=date_trunc('minute',now())-interval '1 minute' and hits>=case when event='view' then 480 else 96 end limit 501)x),'[]'::jsonb
 ), rows as (
 select code,category,severity,count,refs,null::timestamptz first_seen,null::timestamptz last_seen,'live'::text source from indicators where count>0
 union all select code,replace(code,'_error',''),'warning',occurrences,'[]'::jsonb,first_seen,last_seen,'reported' from private.ops_incidents where last_seen>=now()-interval '30 days'
 )
 select jsonb_build_object('checked_at',now(),'issues',coalesce(jsonb_agg(to_jsonb(rows) order by case severity when 'critical' then 0 else 1 end,category,code),'[]'::jsonb)) into result from rows;
 return result;
end $$;
revoke all on function public.admin_issue_centre() from public,anon,authenticated,service_role;
grant execute on function public.admin_issue_centre() to authenticated;
commit;
