-- Install after the disabled worker is deployed. Set its exact same-project URL on the control row before activation.
create extension if not exists pg_cron;
create extension if not exists pg_net;
create or replace function private.kick_content_translation() returns void
language plpgsql security definer set search_path='' as $$
declare target text; ticket uuid;
begin
 if not exists(select 1 from private.brosura_translation_fields f where state in ('pending','working') and due<=now()
  and private.translation_visible(f.business_id,f.item_id)) then return; end if;
 update private.brosura_translation_control set worker_ticket=gen_random_uuid(),worker_ticket_expires=now()+interval '1 minute'
 where enabled and monthly_units>0 and business_daily_units>0 and (paused_until is null or paused_until<=now())
  and (worker_ticket_expires is null or worker_ticket_expires<=now()) and worker_url is not null
 returning worker_url,worker_ticket into target,ticket;
 if ticket is null then return; end if;
 perform net.http_post(url:=target,headers:=jsonb_build_object('Content-Type','application/json','x-content-translation-ticket',ticket),
  body:='{}'::jsonb,timeout_milliseconds:=120000);
end $$;
revoke all on function private.kick_content_translation() from public,anon,authenticated,service_role;
select cron.schedule('brosura-content-translation','* * * * *','select private.kick_content_translation()');
select cron.schedule('brosura-content-translation-retention','24 2 * * *',
 $job$delete from private.brosura_translation_daily where day<(now() at time zone 'UTC')::date-7;
 delete from private.brosura_translation_usage where month<date_trunc('month',(now() at time zone 'UTC')-interval '13 months')::date;$job$);
