-- Database-only optimization: preserve all access rules and business functionality.
set local lock_timeout='3s';
-- Drop only a verified equivalent, non-constraint-backed index.
do $guard$
declare a oid:=to_regclass('public.saved_selection_business_kind_user_idx'); b oid:=to_regclass('public.selection_business_kind_user_idx');
begin
 if b is null then raise exception 'Required index missing'; end if;
 if a is not null and (not exists(select 1 from pg_index x join pg_index y on y.indexrelid=b where x.indexrelid=a and x.indrelid=y.indrelid and x.indisvalid and y.indisvalid and not x.indisunique and not y.indisunique and replace(pg_get_indexdef(a),'saved_selection_business_kind_user_idx','selection_business_kind_user_idx')=pg_get_indexdef(b)) or exists(select 1 from pg_constraint where conindid=a)) then raise exception 'Index definitions changed';end if;
end $guard$;
drop index if exists public.saved_selection_business_kind_user_idx;

-- Same permissive OR predicates as the three preceding authenticated SELECT policies.
-- Preserve anonymous public visibility separately; write policies remain untouched.
drop policy admin_business_read on public.businesses;
drop policy business_owner_read on public.businesses;
alter policy business_public on public.businesses to anon;
create policy business_authenticated_read on public.businesses for select to authenticated
 using ((select public.is_brochure_admin()) or owner_id=(select auth.uid()) or (published and access_status='active'));
drop policy admin_item_read on public.items;
drop policy item_owner_read on public.items;
alter policy item_public on public.items to anon;
create policy item_authenticated_read on public.items for select to authenticated
 using ((select public.is_brochure_admin())
 or exists(select 1 from public.businesses b where b.id=items.business_id and b.owner_id=(select auth.uid()))
 or (published and not moderation_hidden and deleted_at is null and exists(select 1 from public.businesses b where b.id=items.business_id and b.published and b.access_status='active')));

-- Retain seven days of successful completed runs, thirty days of failed completed runs.
-- Preserve in-flight/unknown statuses and all unrelated scheduler records.
-- No change to delivery cadence or jobs themselves. Bound deletions per run.
create function private.prune_scheduler_history() returns integer
language plpgsql security invoker set search_path='' as $function$
declare removed integer;
begin
 delete from cron.job_run_details d where d.runid in (
  select h.runid from cron.job_run_details h join cron.job j on j.jobid=h.jobid
  where j.jobname in ('brosura-notification-worker','brosura-account-cleanup','brosura-notification-retention','brosura-scheduler-history-retention')
   and h.end_time is not null and (
    (h.status='succeeded' and h.end_time<now()-interval '7 days') or
    (h.status='failed' and h.end_time<now()-interval '30 days'))
  order by h.runid limit 20000
 );
 get diagnostics removed=row_count;
 return removed;
end $function$;
revoke all on function private.prune_scheduler_history() from public,anon,authenticated,service_role;
select cron.schedule('brosura-scheduler-history-retention','37 4 * * *','select private.prune_scheduler_history()');
