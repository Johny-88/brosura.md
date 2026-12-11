-- Growth readiness: lightweight polling, bounded admin data, audience summaries and tunable dispatch.
revoke execute on function public.rls_auto_enable() from public,anon,authenticated;
create index if not exists notification_unread_user_idx on private.notification_recipients(user_id,campaign_id) where read_at is null;
create index if not exists saved_selection_business_kind_user_idx on public.saved_selections ((split_part(target_key,'/',1)),kind,user_id);
create index if not exists items_business_admin_idx on public.items(business_id,id) where deleted_at is null;
create function private.visitor_inbox_summary() returns jsonb language sql stable security definer set search_path='' as $fn$
with state as (select coalesce((select enabled from private.visitor_inbox_preferences where user_id=auth.uid()),true) pref,(select enabled from private.notification_control where id) live)
select jsonb_build_object('enabled',s.pref,'platform_enabled',s.live,'unread',(select count(*) from private.notification_recipients r join private.notification_campaigns c on c.id=r.campaign_id
 where r.user_id=auth.uid() and r.read_at is null and c.status='sent' and c.expires_at>now() and
 (c.notice_type='service' or (s.pref and (case when c.business_id is null then s.live else private.business_notice_visible(c.business_id,r.user_id,c.scope,c.target,'web') end)))))
from state s where auth.uid() is not null
$fn$;
revoke all on function private.visitor_inbox_summary() from public,anon;
grant execute on function private.visitor_inbox_summary() to authenticated;
create function public.visitor_inbox_summary() returns jsonb language sql stable set search_path='' as $$select private.visitor_inbox_summary()$$;
revoke all on function public.visitor_inbox_summary() from public,anon;
grant execute on function public.visitor_inbox_summary() to authenticated;

create table private.business_audience_summary_cache(business_id uuid primary key references public.businesses(id) on delete cascade,summary jsonb not null,calculated_at timestamptz not null default now());
alter table private.business_audience_summary_cache enable row level security;
revoke all on private.business_audience_summary_cache from public,anon,authenticated;
create function private.business_audience_summary(p_business_id uuid) returns jsonb language plpgsql security definer set search_path='' as $fn$
declare b public.businesses%rowtype;result jsonb;cached private.business_audience_summary_cache%rowtype;
begin
 select * into b from public.businesses where id=p_business_id and owner_id=auth.uid() and access_status='active';
 if not found then raise exception 'Not permitted' using errcode='42501';end if;
 select * into cached from private.business_audience_summary_cache where business_id=b.id and calculated_at>now()-interval '30 seconds';
 if found then return cached.summary;end if;
 -- Serialize refreshes for one business, not across businesses.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('audience-summary:'||b.id::text,0));
 select * into cached from private.business_audience_summary_cache where business_id=b.id and calculated_at>now()-interval '30 seconds';
 if found then return cached.summary;end if;
 with ar as materialized(select * from private.audience_rows(b.id)),
 whole_users as materialized(select distinct user_id from ar where target_key=b.slug),
 whole_phones as materialized(select distinct phone from ar where target_key=b.slug and consented and verified and phone is not null),
 tagged as materialized(select a.*,w.user_id is not null whole_user,wp.phone is not null whole_phone from ar a left join whole_users w on w.user_id=a.user_id left join whole_phones wp on wp.phone=a.phone),
 im as (select item_id,count(distinct user_id) followers,count(distinct user_id) filter(where not whole_user) extra_reach,count(distinct phone) filter(where consented and verified and not whole_phone) extra_eligible from tagged where item_id is not null group by item_id),
 cm as (select category,count(distinct user_id) followers,count(distinct user_id) filter(where not whole_user) extra_reach,count(distinct phone) filter(where consented and verified and not whole_phone) extra_eligible from tagged where item_id is not null group by category),
 saved as materialized (select ss.target_key,ss.user_id from public.saved_selections ss left join public.items i on i.business_id=b.id and i.id::text=split_part(ss.target_key,'/',2) and i.deleted_at is null and i.published and not i.moderation_hidden where ss.kind='favorite' and split_part(ss.target_key,'/',1)=b.slug and (ss.target_key=b.slug or i.id is not null)),
 fav as (select target_key,count(*) n from saved group by target_key),
 totals as (select (select count(*) from whole_users) whole,(select count(*) from whole_phones) eligible_whole),
 web as materialized (select s.user_id,s.target_key,i.id item_id,coalesce(p.enabled,true) inbox_enabled,coalesce(p.enabled,true) and exists(select 1 from private.device_push_subscriptions ps where ps.user_id=s.user_id) push_enabled from public.saved_selections s join auth.users u on u.id=s.user_id and u.deleted_at is null and not coalesce(u.is_anonymous,false)
 left join public.items i on i.business_id=b.id and i.id::text=split_part(s.target_key,'/',2) and i.published and not i.moderation_hidden and i.deleted_at is null left join private.visitor_inbox_preferences p on p.user_id=s.user_id
 where s.kind='web' and split_part(s.target_key,'/',1)=b.slug and (s.target_key=b.slug or i.id is not null)),
 wm as (select item_id,count(distinct user_id) filter(where inbox_enabled) web_count,count(distinct user_id) filter(where push_enabled) push_count from web where item_id is not null group by item_id),
 products as materialized(select id,category from public.items where business_id=b.id and published and not moderation_hidden and deleted_at is null)
 select jsonb_build_object(
 'favorites',(select count(*) from saved),'favorite_people',(select count(distinct user_id) from saved),'brochure_favorites',coalesce((select n from fav where target_key=b.slug),0),
 'followers',(select count(distinct user_id) from ar),'alerts',(select count(*) from ar),'eligible',(select count(distinct phone) from ar where consented and verified),'whole',t.whole,
 'items',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'favorites',coalesce(f.n,0),'followers',coalesce(m.followers,0),'reach',t.whole+coalesce(m.extra_reach,0),'eligible',t.eligible_whole+coalesce(m.extra_eligible,0)) order by i.id) from products i left join im m on m.item_id=i.id left join fav f on f.target_key=b.slug||'/'||i.id::text),'[]'::jsonb),
 'categories',coalesce((select jsonb_agg(jsonb_build_object('category',c.category,'followers',coalesce(m.followers,0),'reach',t.whole+coalesce(m.extra_reach,0),'eligible',t.eligible_whole+coalesce(m.extra_eligible,0)) order by c.category) from (select distinct category from products where nullif(trim(category),'') is not null) c left join cm m on m.category=c.category),'[]'::jsonb),
 'web_people',(select count(distinct user_id) from web where inbox_enabled),'push_people',(select count(distinct user_id) from web where push_enabled),'web_whole',(select count(distinct user_id) from web where inbox_enabled and target_key=b.slug),'push_whole',(select count(distinct user_id) from web where push_enabled and target_key=b.slug),
 'notification_items',coalesce((select jsonb_agg(jsonb_build_object('id',i.id,'web',coalesce(m.web_count,0),'push',coalesce(m.push_count,0)) order by i.id) from products i left join wm m on m.item_id=i.id),'[]'::jsonb),'calculated_at',now()) into result from totals t;
 insert into private.business_audience_summary_cache(business_id,summary,calculated_at) values(b.id,result,now()) on conflict(business_id) do update set summary=excluded.summary,calculated_at=excluded.calculated_at;
 return result;
end$fn$;
revoke all on function private.business_audience_summary(uuid) from public,anon,authenticated;
CREATE OR REPLACE FUNCTION private.business_audience(p_business_id uuid,p_offset integer,p_limit integer) returns jsonb language plpgsql security definer set search_path='' as $fn$
declare b public.businesses%rowtype;result jsonb;detail jsonb;off integer:=greatest(0,coalesce(p_offset,0));
begin
 select * into b from public.businesses where id=p_business_id and owner_id=auth.uid() and access_status='active';
 if not found then raise exception 'Not permitted' using errcode='42501';end if;
 result:=private.business_audience_summary(b.id);
 with ar as materialized(select * from private.audience_rows(b.id)),page_ids as (select distinct user_id from ar order by user_id offset off limit least(100,greatest(1,coalesce(p_limit,50)))), people as (
  select ar.user_id,bool_or(ar.consented) as consented,bool_or(ar.verified) as verified,bool_or(ar.target_key=b.slug) as whole,
 array_remove(array_agg(distinct nullif(ar.category,'')),null) as categories,array_remove(array_agg(distinct ar.item_id),null) as items,
 case when bool_or(ar.identity_allowed and ar.consented) then case when bool_or(perm.name_scope='registered_name') then left(trim(max(ar.display_name)),120) else left(split_part(trim(max(ar.display_name)),' ',1),60) end end as name,
 case when bool_or(ar.identity_allowed and ar.consented) then private.mask_registered_phone(coalesce(nullif(max(ar.phone),''),nullif(max(au.raw_user_meta_data->>'contact_phone'),''),nullif(max(au.phone),''))) end as masked_phone,
 bool_or(ar.identity_allowed and ar.consented) as identity_visible,
 bool_or(ar.consented and ar.verified) as eligible
 from ar join page_ids pi on pi.user_id=ar.user_id join auth.users au on au.id=ar.user_id left join private.audience_identity_permissions perm on perm.user_id=ar.user_id and perm.business_id=b.id group by ar.user_id

 ),numbered as (select *,off+row_number() over(order by user_id) number from people)
 select jsonb_build_object('people',coalesce((select jsonb_agg(to_jsonb(x)-'user_id' order by x.number) from numbered x),'[]'::jsonb),'campaign_stats',(select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'queued',coalesce(j.queued,0),'sent',coalesce(j.sent,0),'delivered',coalesce(j.delivered,0),'failed',coalesce(j.failed,0),'unique_clicks',coalesce(j.unique_clicks,0),'clicks',coalesce(j.clicks,0))),'[]'::jsonb) from (select * from public.campaigns where business_id=b.id and business_deleted_at is null order by created_at desc,id desc limit 100) c left join lateral (select count(*) filter(where status='queued') queued,count(*) filter(where sent_at is not null or status='delivered') sent,count(*) filter(where status='delivered' or delivered_at is not null) delivered,count(*) filter(where status='failed') failed,count(*) filter(where first_clicked_at is not null) unique_clicks,coalesce(sum(click_count),0) clicks from private.sms_jobs where campaign_id=c.id) j on true where c.business_id=b.id and c.business_deleted_at is null)) into detail;
 return result||detail;
end$fn$;
-- Administrator list queries: bounded business and item pages, no full catalogue in browser.
create function private.admin_catalog_page(p_search text,p_filter text,p_offset integer,p_limit integer,p_business_id uuid,p_item_offset integer) returns jsonb language plpgsql security definer set search_path='' as $fn$
declare q text:=left(lower(trim(coalesce(p_search,''))),120);off integer:=greatest(0,coalesce(p_offset,0));lim integer:=least(20,greatest(1,coalesce(p_limit,20)));ioff integer:=greatest(0,coalesce(p_item_offset,0));outdata jsonb;
begin
 perform private.notification_admin_check();
 if p_business_id is not null then
  return jsonb_build_object('items',coalesce((select jsonb_agg(to_jsonb(i) order by i.id) from (select id,business_id,title_ro,title_ru,title_en,published,moderation_hidden from public.items where business_id=p_business_id and deleted_at is null order by id offset ioff limit 30)i),'[]'::jsonb),'total',(select count(*) from public.items where business_id=p_business_id and deleted_at is null),'offset',ioff);
 end if;
 if p_filter is null or p_filter not in ('all','published','draft','suspended') then raise exception 'Invalid filter';end if;
 with matching as materialized(select b.id from public.businesses b where (p_filter='all' or (p_filter='published' and b.published and b.access_status='active') or (p_filter='draft' and not b.published and b.access_status='active') or (p_filter='suspended' and b.access_status in ('suspended','paused'))) and (q='' or strpos(lower(concat_ws(' ',b.name,b.slug,b.custom_slug)),q)>0 or exists(select 1 from public.items i where i.business_id=b.id and i.deleted_at is null and strpos(lower(concat_ws(' ',i.title_ro,i.title_ru,i.title_en)),q)>0))),
 page as (select b.id,b.name,b.slug,b.custom_slug,b.access_status,b.published,b.category_key,b.created_at from matching m join public.businesses b on b.id=m.id order by b.id offset off limit lim),
 rows as (select p.*,private.billing_snapshot(p.id) billing,(select count(*) from public.items i where i.business_id=p.id and i.deleted_at is null) item_total,coalesce((select jsonb_agg(to_jsonb(i) order by i.id) from (select id,business_id,title_ro,title_ru,title_en,published,moderation_hidden from public.items where business_id=p.id and deleted_at is null order by id limit 30)i),'[]'::jsonb) items from page p)
 select jsonb_build_object('businesses',coalesce((select jsonb_agg(to_jsonb(r) order by r.id) from rows r),'[]'::jsonb),'total',(select count(*) from matching),'offset',off,'totals',jsonb_build_object('businesses',(select count(*) from public.businesses),'published',(select count(*) from public.businesses where published and access_status='active'),'suspended',(select count(*) from public.businesses where access_status='suspended'),'items',(select count(*) from public.items where deleted_at is null)),'sms_price_bani',(select sms_price_bani from private.billing_settings where id)) into outdata;
 return outdata;
end$fn$;
revoke all on function private.admin_catalog_page(text,text,integer,integer,uuid,integer) from public,anon;
grant execute on function private.admin_catalog_page(text,text,integer,integer,uuid,integer) to authenticated;
create function public.brosura_admin_catalog(p_search text default '',p_filter text default 'all',p_offset integer default 0,p_limit integer default 20,p_business_id uuid default null,p_item_offset integer default 0) returns jsonb language sql set search_path='' as $$select private.admin_catalog_page(p_search,p_filter,p_offset,p_limit,p_business_id,p_item_offset)$$;
revoke all on function public.brosura_admin_catalog(text,text,integer,integer,uuid,integer) from public,anon;
grant execute on function public.brosura_admin_catalog(text,text,integer,integer,uuid,integer) to authenticated;

alter table private.notification_worker_control add column inbox_batch_size integer not null default 250 check(inbox_batch_size between 1 and 1000),add column push_batch_size integer not null default 25 check(push_batch_size between 1 and 40);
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
 order by s.id limit ctl.push_batch_size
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
 if jsonb_typeof(p_results)<>'array' or jsonb_array_length(p_results)>40 then raise exception 'Invalid results';end if;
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
AS $function$declare s text;begin if exists(select 1 from private.notification_recipient_queue where completed_at is null and next_run_at<=now()) then perform private.notification_recipient_step((select inbox_batch_size from private.notification_worker_control where id));end if;select secret into s from private.notification_worker_control where id and enabled and (lease_until is null or lease_until<=now());if s is null or not exists(select 1 from private.notification_delivery_queue q join private.notification_campaigns c on c.id=q.campaign_id where q.completed_at is null and q.next_run_at<=now() and ((private.worker_campaign_allowed(c) and not exists(select 1 from private.notification_recipient_queue r where r.campaign_id=c.id and r.completed_at is null)) or c.status<>'sent' or c.expires_at<=now())) then return;end if;perform net.http_post(url:='https://eyzcrtrnpngixcpdvzlg.supabase.co/functions/v1/device-push',headers:=jsonb_build_object('Content-Type','application/json','x-notification-worker',s),body:='{}'::jsonb,timeout_milliseconds:=90000);end$function$;
-- Retention engine: disabled until a retention policy is approved. No personal data in archive totals.
create table private.notification_retention_policy(id boolean primary key default true check(id),enabled boolean not null default false,days_after_expiry integer not null default 180 check(days_after_expiry between 30 and 730),batch_size integer not null default 500 check(batch_size between 1 and 1000));
insert into private.notification_retention_policy(id) values(true);
alter table private.notification_retention_policy enable row level security;
revoke all on private.notification_retention_policy from public,anon,authenticated;
create table private.notification_archive_audit(campaign_id uuid primary key references private.notification_campaigns(id) on delete cascade,recipient_rows bigint not null default 0,job_rows bigint not null default 0,last_archived_at timestamptz not null default now());
alter table private.notification_archive_audit enable row level security;
revoke all on private.notification_archive_audit from public,anon,authenticated;
create function private.notification_archive_step(p_dry_run boolean default true) returns jsonb language plpgsql security definer set search_path='' as $fn$
declare pol private.notification_retention_policy%rowtype;cid uuid;r record;j record;
begin
 select * into pol from private.notification_retention_policy where id;
 if not pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended('brosura-retention',0)) then return jsonb_build_object('busy',true);end if;
 select c.id into cid from private.notification_campaigns c where c.expires_at<now()-make_interval(days=>pol.days_after_expiry) and c.status in ('sent','withdrawn') and not exists(select 1 from private.notification_recipient_queue q where q.campaign_id=c.id and q.completed_at is null) and not exists(select 1 from private.notification_delivery_queue q where q.campaign_id=c.id and q.completed_at is null) and (exists(select 1 from private.notification_recipients x where x.campaign_id=c.id) or exists(select 1 from private.device_push_jobs x where x.campaign_id=c.id)) order by c.expires_at,c.id limit 1;
 if cid is null then return jsonb_build_object('eligible',false,'enabled',pol.enabled);end if;
 if p_dry_run or not pol.enabled then return jsonb_build_object('eligible',true,'enabled',pol.enabled,'recipients',(select count(*) from private.notification_recipients where campaign_id=cid),'jobs',(select count(*) from private.device_push_jobs where campaign_id=cid));end if;
 with gone as (delete from private.notification_recipients x using (select user_id from private.notification_recipients where campaign_id=cid order by user_id limit pol.batch_size for update skip locked) pick where x.campaign_id=cid and x.user_id=pick.user_id returning x.*)
 select count(*) recipients,count(*) filter(where read_at is not null) reads,count(*) filter(where clicked_at is not null) clicks,count(*) filter(where push_opened_at is not null) push_opens,count(*) filter(where direct_push_opened_at is not null) push_openings,count(*) filter(where clicked_at is not null or direct_push_opened_at is not null) unique_openings,count(*) filter(where clicked_at is not null and direct_push_opened_at is not null) both_openings,count(*) filter(where read_at is not null and clicked_at is null and direct_push_opened_at is null) ignored into r from gone;
 -- The existing DELETE trigger subtracts rows. Add anonymized archived totals back atomically.
 update private.campaign_counters t set recipients=t.recipients+r.recipients,reads=t.reads+r.reads,clicks=t.clicks+r.clicks,push_opens=t.push_opens+r.push_opens,push_openings=t.push_openings+r.push_openings,unique_openings=t.unique_openings+r.unique_openings,both_openings=t.both_openings+r.both_openings,ignored=t.ignored+r.ignored where campaign_id=cid;
 with gone as (delete from private.device_push_jobs x using (select subscription_id from private.device_push_jobs where campaign_id=cid order by subscription_id limit pol.batch_size for update skip locked) pick where x.campaign_id=cid and x.subscription_id=pick.subscription_id returning x.*)
 select count(*) n,count(*) filter(where status='accepted') accepted,count(*) filter(where status='failed') failed into j from gone;
 update private.campaign_counters t set push_accepted=t.push_accepted+j.accepted,push_failed=t.push_failed+j.failed where campaign_id=cid;
 insert into private.notification_archive_audit(campaign_id,recipient_rows,job_rows) values(cid,r.recipients,j.n) on conflict(campaign_id) do update set recipient_rows=private.notification_archive_audit.recipient_rows+excluded.recipient_rows,job_rows=private.notification_archive_audit.job_rows+excluded.job_rows,last_archived_at=now();
 return jsonb_build_object('eligible',true,'archived_recipients',r.recipients,'archived_jobs',j.n);
end$fn$;
revoke all on function private.notification_archive_step(boolean) from public,anon,authenticated;
select cron.schedule('brosura-notification-retention','17 3 * * *','select private.notification_archive_step(false)');
-- Admin-only operational status, no secrets or recipient identities.
create function private.brosura_ops_health() returns jsonb language plpgsql security definer set search_path='' as $fn$
begin
 perform private.notification_admin_check();
 return jsonb_build_object('checked_at',now(),'database_bytes',pg_database_size(current_database()),
 'pending_inbox',(select count(*) from private.notification_recipient_queue where completed_at is null),'pending_push',(select count(*) from private.notification_delivery_queue where completed_at is null),
 'oldest_inbox',(select min(next_run_at) from private.notification_recipient_queue where completed_at is null),'oldest_push',(select min(next_run_at) from private.notification_delivery_queue where completed_at is null),
 'worker_enabled',(select enabled from private.notification_worker_control where id),'inbox_batch',(select inbox_batch_size from private.notification_worker_control where id),'push_batch',(select push_batch_size from private.notification_worker_control where id),
 'last_worker',(select heartbeat from private.notification_worker_control where id),'expired_lease',(select lease is not null and lease_until<now() from private.notification_worker_control where id),
 'recent_scheduler_failures',(select count(*) from cron.job_run_details d join cron.job j on j.jobid=d.jobid where j.jobname='brosura-notification-worker' and d.start_time>now()-interval '24 hours' and d.status='failed'),
 'last_scheduler_success',(select max(d.end_time) from cron.job_run_details d join cron.job j on j.jobid=d.jobid where j.jobname='brosura-notification-worker' and d.status='succeeded'),
 'retention_enabled',(select enabled from private.notification_retention_policy where id),'retention_days',(select days_after_expiry from private.notification_retention_policy where id));
end$fn$;
revoke all on function private.brosura_ops_health() from public,anon;
grant execute on function private.brosura_ops_health() to authenticated;
create function public.brosura_ops_health() returns jsonb language sql set search_path='' as $$select private.brosura_ops_health()$$;
revoke all on function public.brosura_ops_health() from public,anon;
grant execute on function public.brosura_ops_health() to authenticated;
