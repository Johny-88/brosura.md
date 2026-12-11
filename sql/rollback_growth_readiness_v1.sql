-- Pause retention and restore prior functions. Keep data/tables for inspection; never re-publicize storage automatically.
update private.notification_retention_policy set enabled=false where id;
CREATE OR REPLACE FUNCTION private.business_audience(p_business_id uuid, p_offset integer, p_limit integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare b public.businesses%rowtype; result jsonb;
begin
 select * into b from public.businesses where id=p_business_id and owner_id=auth.uid() and access_status='active';
 if not found then raise exception 'Not permitted' using errcode='42501'; end if;
 with ar as materialized(select * from private.audience_rows(b.id)), people as (
 select ar.user_id,bool_or(ar.consented) as consented,bool_or(ar.verified) as verified,bool_or(ar.target_key=b.slug) as whole,
 array_remove(array_agg(distinct nullif(ar.category,'')),null) as categories,array_remove(array_agg(distinct ar.item_id),null) as items,
 case when bool_or(ar.identity_allowed and ar.consented) then case when bool_or(perm.name_scope='registered_name') then left(trim(max(ar.display_name)),120) else left(split_part(trim(max(ar.display_name)),' ',1),60) end end as name,
 case when bool_or(ar.identity_allowed and ar.consented) then private.mask_registered_phone(coalesce(nullif(max(ar.phone),''),nullif(max(au.raw_user_meta_data->>'contact_phone'),''),nullif(max(au.phone),''))) end as masked_phone,
 bool_or(ar.identity_allowed and ar.consented) as identity_visible,
 bool_or(ar.consented and ar.verified) as eligible
 from ar join auth.users au on au.id=ar.user_id left join private.audience_identity_permissions perm on perm.user_id=ar.user_id and perm.business_id=b.id group by ar.user_id
 ), numbered as (select *,row_number() over(order by user_id) as number from people),
 saved as (select ss.target_key,ss.user_id from public.saved_selections ss left join public.items i on i.business_id=b.id and i.id::text=split_part(ss.target_key,'/',2) and i.deleted_at is null and i.published and not i.moderation_hidden where ss.kind='favorite' and (ss.target_key=b.slug or (split_part(ss.target_key,'/',1)=b.slug and i.id is not null)))
 select jsonb_build_object(
 'favorites',(select count(*) from saved),'favorite_people',(select count(distinct user_id) from saved),
 'brochure_favorites',(select count(*) from saved where target_key=b.slug),
 'followers',(select count(*) from people),'alerts',(select count(*) from ar),'eligible',(select count(distinct phone) from ar where consented and verified),
 'whole',(select count(*) from people where whole),
 'people',(select coalesce(jsonb_agg(to_jsonb(x) - 'user_id' order by x.number),'[]'::jsonb) from (select * from numbered order by number offset greatest(0,coalesce(p_offset,0)) limit least(100,greatest(1,coalesce(p_limit,50)))) x),
 'items',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'favorites',(select count(*) from saved where target_key=b.slug||'/'||i.id::text),'followers',(select count(distinct user_id) from ar where item_id=i.id),'reach',(select count(distinct user_id) from ar where item_id=i.id or target_key=b.slug),'eligible',(select count(distinct phone) from ar where consented and verified and (item_id=i.id or target_key=b.slug)))),'[]'::jsonb) from public.items i where i.business_id=b.id and i.published and not i.moderation_hidden and i.deleted_at is null),
 'categories',(select coalesce(jsonb_agg(jsonb_build_object('category',c.category,'followers',(select count(distinct user_id) from ar where ar.category=c.category),'reach',(select count(distinct user_id) from ar where ar.category=c.category or target_key=b.slug),'eligible',(select count(distinct phone) from ar where consented and verified and (ar.category=c.category or target_key=b.slug)))),'[]'::jsonb) from (select distinct category from public.items where business_id=b.id and published and not moderation_hidden and deleted_at is null and nullif(trim(category),'') is not null) c),
 'campaign_stats',(select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'queued',coalesce(j.queued,0),'sent',coalesce(j.sent,0),'delivered',coalesce(j.delivered,0),'failed',coalesce(j.failed,0),'unique_clicks',coalesce(j.unique_clicks,0),'clicks',coalesce(j.clicks,0))),'[]'::jsonb) from public.campaigns c left join lateral (select count(*) filter(where status='queued') queued,count(*) filter(where sent_at is not null or status='delivered') sent,count(*) filter(where status='delivered' or delivered_at is not null) delivered,count(*) filter(where status='failed') failed,count(*) filter(where first_clicked_at is not null) unique_clicks,coalesce(sum(click_count),0) clicks from private.sms_jobs where campaign_id=c.id) j on true where c.business_id=b.id and c.business_deleted_at is null)
 ) into result;
 with web as materialized (
 select s.user_id,s.target_key,i.id as item_id,
 coalesce(p.enabled,true) and exists(select 1 from private.device_push_subscriptions ps where ps.user_id=s.user_id) as push_enabled,
 coalesce(p.enabled,true) as inbox_enabled
 from public.saved_selections s join auth.users u on u.id=s.user_id and u.deleted_at is null and not coalesce(u.is_anonymous,false)
 left join public.items i on i.business_id=b.id and i.id::text=split_part(s.target_key,'/',2) and i.published and not i.moderation_hidden and i.deleted_at is null
 left join private.visitor_inbox_preferences p on p.user_id=s.user_id
 where s.kind='web' and (s.target_key=b.slug or (split_part(s.target_key,'/',1)=b.slug and i.id is not null))
 )
 select result || jsonb_build_object(
 'web_people',(select count(distinct user_id) from web where inbox_enabled),
 'push_people',(select count(distinct user_id) from web where push_enabled),
 'web_whole',(select count(distinct user_id) from web where inbox_enabled and target_key=b.slug),
 'push_whole',(select count(distinct user_id) from web where push_enabled and target_key=b.slug),
 'notification_items',(select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'web',(select count(distinct user_id) from web where inbox_enabled and item_id=i.id),'push',(select count(distinct user_id) from web where push_enabled and item_id=i.id))),'[]'::jsonb) from public.items i where i.business_id=b.id and i.published and not i.moderation_hidden and i.deleted_at is null)
 ) into result;
 return result;
end $function$;

CREATE OR REPLACE FUNCTION private.notification_recipient_step(p_limit integer DEFAULT 250)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare q private.notification_recipient_queue%rowtype;c private.notification_campaigns%rowtype;cfg private.notification_control%rowtype;uids uuid[];n integer;added integer;cap integer;
begin
 if p_limit not between 1 and 250 then raise exception 'Invalid batch limit';end if;
 if not pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended('brosura-inbox-fanout',0)) then return 0;end if;
 if not (select enabled from private.notification_worker_control where id) then return 0;end if;
 -- Serialize short recipient batches with the existing audience confirmation/rate limit lock.
 select * into cfg from private.notification_control where id for update;
 select x.* into q from private.notification_recipient_queue x join private.notification_campaigns nc on nc.id=x.campaign_id
 where x.completed_at is null and x.next_run_at<=now() and
 (nc.status<>'sent' or nc.expires_at<=now() or (nc.business_id is null and (nc.notice_type='service' or cfg.enabled)) or
 (nc.business_id is not null and cfg.business_enabled and private.business_can_campaign(nc.business_id) and exists(select 1 from public.businesses b where b.id=nc.business_id and b.published and b.access_status='active')))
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

CREATE OR REPLACE FUNCTION public.notification_worker_take(p_secret text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare ctl private.notification_worker_control%rowtype;cid uuid; token uuid; data jsonb; c private.notification_campaigns%rowtype;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Not permitted' using errcode='42501';end if;
 select * into ctl from private.notification_worker_control where id for update;
 if p_secret is null or p_secret<>ctl.secret then raise exception 'Not permitted' using errcode='42501';end if;
 if not ctl.enabled or ctl.lease_until>now() then return jsonb_build_object('rows','[]'::jsonb);end if;
 update private.notification_worker_control set heartbeat=now() where id;
 update private.notification_delivery_queue q set completed_at=now() from private.notification_campaigns n where n.id=q.campaign_id and q.completed_at is null and (n.status<>'sent' or n.expires_at<=now());
 select q.campaign_id into cid from private.notification_delivery_queue q join private.notification_campaigns n on n.id=q.campaign_id where q.completed_at is null and q.next_run_at<=now() and private.worker_campaign_allowed(n) and not exists(select 1 from private.notification_recipient_queue r where r.campaign_id=n.id and r.completed_at is null) order by q.next_run_at,q.campaign_id limit 1;
 if cid is null then return jsonb_build_object('rows','[]'::jsonb);end if;
 select * into c from private.notification_campaigns where id=cid;
 -- Recover interrupted claims; a lost provider acknowledgement may cause a duplicate push.
 update private.device_push_jobs set status='failed',retryable=attempts<4,retry_at=now() where campaign_id=cid and status='claimed' and claimed_at<now()-interval '2 minutes';
 update private.device_push_jobs j set retryable=false,retry_at=null where j.campaign_id=cid and j.status='failed' and j.retryable and not exists(select 1 from private.device_push_subscriptions s join private.notification_recipients r on r.user_id=s.user_id and r.campaign_id=cid where s.id=j.subscription_id and (c.business_id is null or (s.consented_at<=c.sent_at and private.business_notice_visible(c.business_id,r.user_id,c.scope,c.target,'push'))) and (c.notice_type='service' or coalesce((select enabled from private.visitor_inbox_preferences where user_id=r.user_id),true)));
 token:=gen_random_uuid();
 with eligible as (
 select s.* from private.notification_recipients r join private.device_push_subscriptions s on s.user_id=r.user_id left join private.device_push_jobs j on j.campaign_id=r.campaign_id and j.subscription_id=s.id
 where r.campaign_id=cid and s.consented_at<=now() and (c.business_id is null or s.consented_at<=c.sent_at)
 and (c.business_id is null or private.business_notice_visible(c.business_id,r.user_id,c.scope,c.target,'push'))
 and (c.notice_type='service' or coalesce((select enabled from private.visitor_inbox_preferences where user_id=r.user_id),true))
 and (j.subscription_id is null or (j.status='failed' and j.retryable and j.attempts<4 and j.retry_at<=now()))
 order by s.id limit 25
 ), claimed as (
 insert into private.device_push_jobs(campaign_id,subscription_id,status,attempts,claimed_at,retryable,retry_at) select cid,id,'claimed',1,now(),false,null from eligible
 on conflict(campaign_id,subscription_id) do update set status='claimed',attempts=private.device_push_jobs.attempts+1,claimed_at=now(),retryable=false,retry_at=null
 where private.device_push_jobs.status='failed' and private.device_push_jobs.retryable and private.device_push_jobs.attempts<4 returning subscription_id
 )
 select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'endpoint',e.endpoint,'p256dh',e.p256dh,'auth',e.auth_key,'title',case when c.business_id is not null then (select name from public.businesses where id=c.business_id)||' · '||c.title end,'body',case when c.business_id is not null then c.body end,'destination',case when c.business_id is not null and c.link<>'' and private.notification_link_valid(c.link) then c.link end)),'[]'::jsonb) into data from eligible e join claimed cl on cl.subscription_id=e.id;
 if jsonb_array_length(data)=0 then
  if exists(select 1 from private.device_push_jobs j join private.device_push_subscriptions s on s.id=j.subscription_id where j.campaign_id=cid and (j.status='claimed' or (j.status='failed' and j.retryable and j.attempts<4))) then update private.notification_delivery_queue set next_run_at=now()+interval '1 minute' where campaign_id=cid;
  else update private.notification_delivery_queue set completed_at=now() where campaign_id=cid;end if;
  return jsonb_build_object('rows','[]'::jsonb);
 end if;
 update private.notification_worker_control set lease=token,lease_until=now()+interval '2 minutes',campaign_id=cid where id;
 return jsonb_build_object('lease',token,'campaign',cid,'rows',data);
end$function$;

CREATE OR REPLACE FUNCTION public.notification_worker_finish(p_lease uuid, p_results jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare ctl private.notification_worker_control%rowtype;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Not permitted' using errcode='42501';end if;
 select * into ctl from private.notification_worker_control where id for update;
 if p_lease is null or ctl.lease is distinct from p_lease or ctl.lease_until<=now() then return false;end if;
 if jsonb_typeof(p_results)<>'array' or jsonb_array_length(p_results)>25 then raise exception 'Invalid results';end if;
 update private.device_push_jobs j set status=case when x.accepted then 'accepted' else 'failed' end,retryable=not x.accepted and coalesce(x.retryable,false) and j.attempts<4,retry_at=case when not x.accepted and x.retryable and j.attempts<4 then now()+make_interval(secs=>30*power(2,j.attempts-1)::int) else null end
 from jsonb_to_recordset(p_results) x(id uuid,accepted boolean,retryable boolean,expired boolean)
 where j.campaign_id=ctl.campaign_id and j.subscription_id=x.id and j.status='claimed';
 delete from private.device_push_subscriptions s using jsonb_to_recordset(p_results) x(id uuid,accepted boolean,retryable boolean,expired boolean) where s.id=x.id and x.expired and exists(select 1 from private.device_push_jobs j where j.campaign_id=ctl.campaign_id and j.subscription_id=s.id and j.status='failed');
 update private.notification_delivery_queue set next_run_at=now()+interval '10 seconds' where campaign_id=ctl.campaign_id;
 update private.notification_worker_control set lease=null,lease_until=null,campaign_id=null,heartbeat=now() where id;
 return true;
end$function$;

CREATE OR REPLACE FUNCTION private.kick_notification_worker()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$declare s text;begin perform private.notification_recipient_step(250);select secret into s from private.notification_worker_control where id and enabled and (lease_until is null or lease_until<=now());if s is null or not exists(select 1 from private.notification_delivery_queue q join private.notification_campaigns c on c.id=q.campaign_id where q.completed_at is null and q.next_run_at<=now() and ((private.worker_campaign_allowed(c) and not exists(select 1 from private.notification_recipient_queue r where r.campaign_id=c.id and r.completed_at is null)) or c.status<>'sent' or c.expires_at<=now())) then return;end if;perform net.http_post(url:='https://eyzcrtrnpngixcpdvzlg.supabase.co/functions/v1/device-push',headers:=jsonb_build_object('Content-Type','application/json','x-notification-worker',s),body:='{}'::jsonb,timeout_milliseconds:=90000);end$function$;
