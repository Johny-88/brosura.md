-- Separate push and SMS entitlements. No dispatch is invoked by this migration.
CREATE OR REPLACE FUNCTION private.business_can_push(p_business_id uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path TO '' AS $$ SELECT EXISTS(SELECT 1 FROM public.businesses b WHERE b.id=p_business_id AND b.access_status='active') $$;
REVOKE ALL ON FUNCTION private.business_can_push(uuid) FROM PUBLIC, anon, authenticated, service_role;
CREATE OR REPLACE FUNCTION private.billing_snapshot(p_business_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select jsonb_build_object('business_id',b.id,'plan',coalesce(x.plan,'standard'),'effective_plan',case when x.plan='plus' and (x.expires_at is null or x.expires_at>now()) then 'plus' else 'standard' end,'expires_at',x.expires_at,'access_status',b.access_status,'can_campaign',private.business_can_campaign(b.id),'can_push',private.business_can_push(b.id),'balance_bani',coalesce(x.balance_bani,0),'sms_price_bani',s.sms_price_bani,'sms_enabled',s.sms_enabled,'source',coalesce(x.source,'manual'),'manual_override',coalesce(x.manual_override,true),'upgrade_requested_at',x.upgrade_requested_at)
 from public.businesses b left join private.business_billing x on x.business_id=b.id cross join private.billing_settings s where b.id=p_business_id
$function$;

CREATE OR REPLACE FUNCTION private.business_campaign_next(p_business_id uuid, p_channel text)
 RETURNS timestamp with time zone
 LANGUAGE sql
 SET search_path TO ''
AS $function$select case when p_channel in ('web','push') then max(reserved_at)+interval '72 hours' when (select business_testing_mode from private.notification_control where id) then null else max(reserved_at)+interval '120 hours' end from private.business_campaign_frequency where business_id=p_business_id and (channel=p_channel or (p_channel in ('web','push') and channel in ('web','push')))$function$;

CREATE OR REPLACE FUNCTION private.business_notice(p_action text, p_business_id uuid, p_data jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare b public.businesses%rowtype; cfg private.notification_control%rowtype; c private.notification_campaigns%rowtype; channel text:=p_data->>'channel'; scope text:=p_data->>'scope'; target text:=coalesce(p_data->>'target',''); title text:=trim(coalesce(p_data->>'title','')); body text:=trim(coalesce(p_data->>'body','')); link text; total int; eligible int; cid uuid; req uuid;
begin
 select * into b from public.businesses where id=p_business_id and owner_id=auth.uid() and access_status='active';
 if not found or auth.uid() is null then raise exception 'Not permitted' using errcode='42501';end if;
 if p_action in ('send','authorize_push') and not private.business_can_push(b.id) then raise exception 'Not permitted' using errcode='42501';end if; select * into cfg from private.notification_control where id;
 if p_action='get' then return jsonb_build_object('enabled',cfg.business_enabled and b.published,'brochure_published',b.published,'business_campaigns_enabled',cfg.business_enabled,'testing_mode',cfg.business_testing_mode,'next_available_by_channel',jsonb_build_object('sms',private.business_campaign_next(b.id,'sms'),'push',private.business_campaign_next(b.id,'push'),'web',private.business_campaign_next(b.id,'web')),'web_subscribers',(select count(*) from private.business_notice_candidates(b.id,'business','','web')),'push_subscribers',(select count(*) from private.business_notice_candidates(b.id,'business','','push')),'campaigns',(select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]'::jsonb) from (select c0.id,c0.delivery_channel,c0.scope,c0.target,c0.title,c0.body,c0.status,c0.created_at,c0.sent_at,(select expected_count from private.notification_recipient_queue where campaign_id=c0.id) expected_recipients,exists(select 1 from private.notification_recipient_queue where campaign_id=c0.id and completed_at is null) recipient_processing,exists(select 1 from private.notification_delivery_queue where campaign_id=c0.id and completed_at is null) push_queued,coalesce((select recipients from private.campaign_counters where campaign_id=c0.id),0) recipients,coalesce((select reads from private.campaign_counters where campaign_id=c0.id),0) reads,coalesce((select push_opens from private.campaign_counters where campaign_id=c0.id),0) push_opens,coalesce((select clicks from private.campaign_counters where campaign_id=c0.id),0) clicks,coalesce((select case when c0.delivery_channel='push' then ignored else reads-clicks end from private.campaign_counters where campaign_id=c0.id),0) ignored,coalesce((select case when c0.delivery_channel='push' then unique_openings else clicks end from private.campaign_counters where campaign_id=c0.id),0) opened,coalesce((select push_accepted from private.campaign_counters where campaign_id=c0.id),0) push_accepted,coalesce((select push_failed from private.campaign_counters where campaign_id=c0.id),0) push_failed,coalesce((select push_processing from private.campaign_counters where campaign_id=c0.id),0) push_processing,case when c0.delivery_channel='push' then coalesce((select push_processing from private.campaign_counters where campaign_id=c0.id),0) else 0 end push_pending from private.notification_campaigns c0 where c0.business_id=b.id and c0.business_deleted_at is null order by c0.created_at desc limit 100)x));
 elsif p_action='authorize_push' then
  return jsonb_build_object('ok',exists(select 1 from private.notification_campaigns x where x.id=(p_data->>'id')::uuid and x.business_id=b.id and x.delivery_channel='push' and x.status='sent' and x.expires_at>now()) and cfg.business_enabled and b.published);
 elsif p_action='delete' then
 if channel='sms' then
  update public.campaigns x set business_deleted_at=now(),status=case when x.status='draft' then 'cancelled' else x.status end,updated_at=now()
  where x.id=(p_data->>'id')::uuid and x.business_id=b.id and x.status in ('draft','cancelled','sent','failed') and x.business_deleted_at is null;
 elsif channel in ('web','push') then
  update private.notification_campaigns x set business_deleted_at=now(),status='withdrawn'
  where x.id=(p_data->>'id')::uuid and x.business_id=b.id and x.delivery_channel=channel and x.business_deleted_at is null;
 else raise exception 'Invalid channel';end if;
 return jsonb_build_object('ok',found);
 elsif p_action='withdraw' then
  update private.notification_campaigns x set status='withdrawn' where x.id=(p_data->>'id')::uuid and x.business_id=b.id and x.status='sent';return jsonb_build_object('ok',found);
 elsif p_action not in ('reach','send') then raise exception 'Invalid action'; end if;
 if channel is null or channel not in ('web','push') or scope is null or scope not in ('business','item','category') then raise exception 'Invalid audience';end if;
 if scope='business' then target:=b.id::text;link:=coalesce(b.custom_slug,b.slug);
 elsif scope='item' then if not exists(select 1 from public.items i where i.business_id=b.id and i.id::text=target and i.published and not i.moderation_hidden and i.deleted_at is null) then raise exception 'Invalid item';end if;link:=coalesce(b.custom_slug,b.slug)||'/'||target;
 else if not exists(select 1 from public.items i where i.business_id=b.id and i.category=target and i.published and not i.moderation_hidden and i.deleted_at is null and nullif(i.category,'') is not null) then raise exception 'Invalid category';end if;link:=coalesce(b.custom_slug,b.slug);end if;
 if p_action='send' then
  select * into cfg from private.notification_control where id for update;
  if not cfg.business_enabled or not b.published then raise exception 'Notifications paused';end if;
  req:=(p_data->>'request_id')::uuid;
  if req is null then raise exception 'Missing request';end if;
  select * into c from private.notification_campaigns where id=req;
  if found then if c.business_id=b.id and c.created_by=auth.uid() and c.delivery_channel=channel then return jsonb_build_object('id',c.id,'recipients',coalesce((select expected_count from private.notification_recipient_queue where campaign_id=c.id),(select recipients from private.campaign_counters where campaign_id=c.id),0));else raise exception 'Invalid request';end if;end if;
  if length(title) not between 1 and 100 or length(body) not between 1 and 600 then raise exception 'Invalid message';end if;
 end if;
 select count(*),count(*) filter(where cfg.business_testing_mode or (select count(*) from private.notification_recipients r join private.notification_campaigns x on x.id=r.campaign_id where r.user_id=a.uid and x.notice_type='promotion' and r.delivered_at>now()-interval '24 hours')<cfg.daily_limit) into total,eligible from private.business_notice_candidates(b.id,scope,target,'web') a;
 if p_action='reach' then return jsonb_build_object('matched',total,'eligible',eligible,'enabled',cfg.business_enabled and b.published and coalesce(private.business_campaign_next(b.id,channel)<=now(),true),'next_available_at',private.business_campaign_next(b.id,channel),'testing_mode',cfg.business_testing_mode);end if;
 if eligible=0 or (p_data->>'expected_count')::int is distinct from eligible then raise exception 'Audience changed or empty';end if;
 insert into private.notification_campaigns(id,name,title,body,scope,target,source,link,ttl_days,created_by,notice_type,business_id,delivery_channel,status,sent_at,expires_at) values(req,title,title,body,scope,target,'web',link,14,auth.uid(),'promotion',b.id,channel,'sent',now(),now()+interval '14 days') returning id into cid;
 insert into private.notification_recipient_queue(campaign_id,expected_count) values(cid,eligible);
 return jsonb_build_object('id',cid,'recipients',eligible,'queued',true);
end $function$;

CREATE OR REPLACE FUNCTION private.guard_business_campaign_plan()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if new.business_id is null then return new;end if;
 if tg_table_schema='private' then
  if new.status<>'sent' then return new;end if;
 else
  if new.status in ('cancelled','failed') then return new;end if;
  if tg_op='UPDATE' and new.status='sent' and old.status='sent' then return new;end if;
 end if;
 perform 1 from public.businesses where id=new.business_id for share;
 perform 1 from private.business_billing where business_id=new.business_id for share;
 if tg_table_schema='private' then
  if not private.business_can_push(new.business_id) then raise exception 'Not permitted' using errcode='42501';end if;
 elsif not private.business_can_campaign(new.business_id) then raise exception 'Business Plus required' using errcode='42501';end if;
 if tg_table_schema='public' and new.status in ('approved','sending','sent') then
  if not (select sms_enabled and sms_price_bani is not null from private.billing_settings where id) then raise exception 'SMS provider not connected';end if;
 if new.status in ('sending','sent') and not exists(select 1 from private.sms_credit_reservations r where r.business_id=new.business_id and r.campaign_id=new.id) then raise exception 'SMS credit reservation required';end if;
 end if;
 return new;
end $function$;

CREATE OR REPLACE FUNCTION private.notification_recipient_step(p_limit integer DEFAULT 250)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare q private.notification_recipient_queue%rowtype;c private.notification_campaigns%rowtype;cfg private.notification_control%rowtype;uids uuid[];n integer;added integer;cap integer;
begin
 if p_limit not between 1 and 1000 then raise exception 'Invalid batch limit';end if;
 if not pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended('brosura-inbox-fanout',0)) then return 0;end if;
 if not (select enabled from private.notification_worker_control where id) then return 0;end if;
 -- Serialize short recipient batches with the existing audience confirmation/rate limit lock.
 select * into cfg from private.notification_control where id for update;
 select x.* into q from private.notification_recipient_queue x join private.notification_campaigns nc on nc.id=x.campaign_id
 where x.completed_at is null and x.next_run_at<=now() and
 (nc.status<>'sent' or nc.expires_at<=now() or (nc.business_id is null and (nc.notice_type='service' or cfg.enabled)) or
 (nc.business_id is not null and cfg.business_enabled and private.business_can_push(nc.business_id) and exists(select 1 from public.businesses b where b.id=nc.business_id and b.published and b.access_status='active')))
 order by x.next_run_at,x.campaign_id limit 1 for update of x skip locked;
 if not found then return 0;end if;
 select * into c from private.notification_campaigns where id=q.campaign_id;
 if c.status<>'sent' or c.expires_at<=now() then update private.notification_recipient_queue set completed_at=now(),cancelled=true where campaign_id=q.campaign_id;return 0;end if;
 if c.business_id is not null then
  select array_agg(a.uid order by a.uid) into uids from private.notification_business_page(c.business_id,c.scope,c.target,'web',q.cursor_user,c.sent_at,p_limit) a;
 elsif c.notice_type='service' then
  select array_agg(a.id order by a.id) into uids from (select u.id from auth.users u where u.id>q.cursor_user and u.created_at<=c.sent_at and u.deleted_at is null and not coalesce(u.is_anonymous,false) order by u.id limit p_limit) a;
 else select array_agg(a.uid order by a.uid) into uids from private.notification_platform_page(c.scope,c.target,c.source,q.cursor_user,c.sent_at,p_limit) a;end if;
 n:=coalesce(cardinality(uids),0);cap:=least(p_limit,greatest(0,q.expected_count-q.inserted_count))::integer;
 insert into private.notification_recipients(campaign_id,user_id)
 select c.id,a.uid from unnest(coalesce(uids,array[]::uuid[])) a(uid) where c.notice_type='service' or (c.business_id is not null and cfg.business_testing_mode) or
 (select count(*) from private.notification_recipients r join private.notification_campaigns pc on pc.id=r.campaign_id where r.user_id=a.uid and pc.notice_type='promotion' and r.delivered_at>now()-interval '24 hours')<cfg.daily_limit
 order by a.uid limit cap on conflict do nothing;
 get diagnostics added=row_count;
 update private.notification_recipient_queue set inserted_count=inserted_count+added,cursor_user=coalesce(uids[n],cursor_user),next_run_at=clock_timestamp()+interval '10 seconds',
 completed_at=case when n<p_limit or inserted_count+added>=expected_count then now() else null end where campaign_id=c.id;
 return added;
end$function$;

CREATE OR REPLACE FUNCTION private.reserve_business_campaign(p_business_id uuid, p_campaign_id uuid, p_channel text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('business-campaign-frequency:'||p_business_id::text||':'||case when p_channel in ('web','push') then 'notifications' else p_channel end,0));
 if exists(select 1 from private.business_campaign_frequency where business_id=p_business_id and campaign_id=p_campaign_id and channel=p_channel) then return;end if;
 if private.business_campaign_next(p_business_id,p_channel)>now() then raise exception 'Campaign frequency limit reached' using errcode='P0001';end if;
 insert into private.business_campaign_frequency(business_id,campaign_id,channel) values(p_business_id,p_campaign_id,p_channel);
end$function$;

CREATE OR REPLACE FUNCTION private.worker_campaign_allowed(c private.notification_campaigns)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$select c.status='sent' and c.expires_at>now() and c.delivery_channel<>'web' and (case when c.business_id is null then c.notice_type='service' or (select enabled from private.notification_control where id) else (select business_enabled from private.notification_control where id) and private.business_can_push(c.business_id) and exists(select 1 from public.businesses b where b.id=c.business_id and b.published and b.access_status='active') end)$function$;

UPDATE private.notification_control SET business_enabled=true,business_testing_mode=false,updated_at=now() WHERE id;
UPDATE private.billing_settings SET sms_enabled=false WHERE id;
