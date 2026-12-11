-- Run only after worker deployment and verification. No outbound requests while idle or paused.
create extension if not exists pg_cron;
create extension if not exists pg_net;
create function private.kick_notification_worker() returns void language plpgsql security definer set search_path='' as $$declare s text;begin select secret into s from private.notification_worker_control where id and enabled and (lease_until is null or lease_until<=now());if s is null or not exists(select 1 from private.notification_delivery_queue q join private.notification_campaigns c on c.id=q.campaign_id where q.completed_at is null and q.next_run_at<=now() and (private.worker_campaign_allowed(c) or c.status<>'sent' or c.expires_at<=now())) then return;end if;perform net.http_post(url:='https://eyzcrtrnpngixcpdvzlg.supabase.co/functions/v1/device-push',headers:=jsonb_build_object('Content-Type','application/json','x-notification-worker',s),body:='{}'::jsonb,timeout_milliseconds:=90000);end$$;
revoke all on function private.kick_notification_worker() from public,anon,authenticated;
select cron.schedule('brosura-notification-worker','10 seconds','select private.kick_notification_worker()');
