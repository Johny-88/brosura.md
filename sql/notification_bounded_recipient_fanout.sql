-- Bounded inbox fan-out, preserving unified push queue and analytics.
create index if not exists selection_business_web_user_idx on public.saved_selections ((split_part(target_key,'/',1)),user_id) where kind='web';
create index if not exists notification_campaign_created_idx on private.notification_campaigns(created_at desc);
create table private.notification_recipient_queue(
 campaign_id uuid primary key references private.notification_campaigns(id) on delete cascade,
 expected_count bigint not null check(expected_count>0),
 cursor_user uuid not null default '00000000-0000-0000-0000-000000000000',
 inserted_count bigint not null default 0,
 next_run_at timestamptz not null default now(),
 completed_at timestamptz,
 cancelled boolean not null default false
);
alter table private.notification_recipient_queue enable row level security;
revoke all on private.notification_recipient_queue from public,anon,authenticated;
create index notification_recipient_queue_due_idx on private.notification_recipient_queue(next_run_at,campaign_id) where completed_at is null;
create function private.notification_business_page(p_business_id uuid,p_scope text,p_target text,p_channel text,p_after uuid,p_cutoff timestamptz,p_limit integer) returns table(uid uuid) language sql stable set search_path='' as $page$select distinct s.user_id as uid from public.businesses b join public.saved_selections s on split_part(s.target_key,'/',1)=b.slug and s.kind='web'
join auth.users u on u.id=s.user_id and u.deleted_at is null and not coalesce(u.is_anonymous,false)
left join public.items i on i.business_id=b.id and i.id::text=split_part(s.target_key,'/',2) and i.published and not i.moderation_hidden and i.deleted_at is null
left join private.visitor_inbox_preferences p on p.user_id=s.user_id
where b.id=p_business_id and s.user_id>p_after and s.created_at<=p_cutoff and b.published and b.access_status='active' and coalesce(p.enabled,true)
and (s.target_key=b.slug or i.id is not null)
and (p_scope='business' or (p_scope='item' and (i.id::text=p_target or s.target_key=b.slug)) or (p_scope='category' and (i.category=p_target or s.target_key=b.slug)))
and (p_channel='web' or (p_channel='push' and exists(select 1 from private.device_push_subscriptions d where d.user_id=s.user_id))) order by uid limit p_limit$page$;
create function private.notification_platform_page(p_scope text,p_target text,p_source text,p_after uuid,p_cutoff timestamptz,p_limit integer) returns table(uid uuid) language sql stable set search_path='' as $page$select u.id from auth.users u left join private.visitor_inbox_preferences p on p.user_id=u.id where u.id>p_after and u.created_at<=p_cutoff and coalesce(p.enabled,true) and u.deleted_at is null and not coalesce(u.is_anonymous,false) and (p_scope='all' or (p_scope='category' and p_source in ('both','interest') and exists(select 1 from private.visitor_interests vi where vi.user_id=u.id and vi.updated_at<=p_cutoff and p_target=any(vi.category_keys))) or exists(
select 1 from public.saved_selections s join public.businesses b on b.slug=split_part(s.target_key,'/',1) and b.published and b.access_status='active'
left join public.items i on i.business_id=b.id and i.id::text=split_part(s.target_key,'/',2) and i.published and not i.moderation_hidden and i.deleted_at is null
where s.user_id=u.id and s.created_at<=p_cutoff and s.kind in ('favorite','alert','web') and (p_source='both' or s.kind=p_source) and (s.target_key=b.slug or i.id is not null) and (
(p_scope='business' and b.id::text=p_target) or (p_scope='category' and (b.category_key=p_target or i.category=p_target)) or (p_scope='item' and (i.id::text=p_target or (s.target_key=b.slug and exists(select 1 from public.items x where x.id::text=p_target and x.business_id=b.id and x.published and not x.moderation_hidden and x.deleted_at is null))))))
) order by u.id limit p_limit$page$;
revoke all on function private.notification_business_page(uuid,text,text,text,uuid,timestamptz,integer),private.notification_platform_page(text,text,text,uuid,timestamptz,integer) from public,anon,authenticated;
create function private.notification_recipient_step(p_limit integer default 250) returns integer language plpgsql security definer set search_path='' as $fn$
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
end$fn$;
revoke all on function private.notification_recipient_step(integer) from public,anon,authenticated;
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
 if p_action in ('send','authorize_push') and not private.business_can_campaign(b.id) then raise exception 'Business Plus required' using errcode='42501';end if; select * into cfg from private.notification_control where id;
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

CREATE OR REPLACE FUNCTION private.admin_dashboard(p_action text, p_data jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result jsonb; channel text:=coalesce(p_data->>'channel','all'); search text:=left(trim(coalesce(p_data->>'search','')),120); off integer:=greatest(0,coalesce((p_data->>'offset')::int,0)); days integer:=coalesce((p_data->>'days')::int,30);
begin
 perform private.notification_admin_check();
 if p_action='business_settings' then
  if jsonb_typeof(p_data->'enabled') is distinct from 'boolean' then raise exception 'Invalid setting';end if;
  update private.notification_control set business_enabled=(p_data->>'enabled')::boolean,updated_at=now() where id;
  return jsonb_build_object('ok',true);
 end if;
 if p_action not in ('overview','users') or channel not in ('all','regular','web','push','sms','favorites','business') or days not in (7,30,90,0) then raise exception 'Invalid filter';end if;
 with accounts as materialized (
  select u.id,u.email,coalesce(nullif(p.display_name,''),nullif(u.raw_user_meta_data->>'full_name',''),nullif(u.raw_user_meta_data->>'name',''),'') name,
  u.created_at,u.last_sign_in_at,p.language,coalesce(pref.enabled,true) regular,
  exists(select 1 from public.businesses b where b.owner_id=u.id) business,
  coalesce((select count(*) from private.device_push_subscriptions d where d.user_id=u.id),0) devices,
  coalesce((select count(*) from public.saved_selections s where s.user_id=u.id and s.kind='web'),0) web,
  coalesce((select count(*) from public.subscriptions s where s.user_id=u.id and s.revoked_at is null and s.consent_version='sms-explicit-v2'),0) sms,
  coalesce((select count(*) from public.saved_selections s where s.user_id=u.id and s.kind='favorite'),0) favorites,
  private.mask_registered_phone(coalesce(nullif(u.raw_user_meta_data->>'contact_phone',''),nullif(u.phone,''))) masked_phone,
  coalesce(vi.category_keys,'{}'::text[]) interests
  from auth.users u left join public.profiles p on p.id=u.id left join private.visitor_inbox_preferences pref on pref.user_id=u.id left join private.visitor_interests vi on vi.user_id=u.id
  where u.deleted_at is null and not coalesce(u.is_anonymous,false)
 ), filtered as (
  select * from accounts a where (channel='all' or channel='regular' and regular or channel='web' and web>0 and regular or channel='push' and devices>0 or channel='sms' and sms>0 or channel='favorites' and favorites>0 or channel='business' and business)
  and (search='' or strpos(lower(coalesce(email,'')),lower(search))>0 or strpos(lower(name),lower(search))>0)
 )
 select case when p_action='users' then jsonb_build_object('total',(select count(*) from filtered),'rows',(select coalesce(jsonb_agg(to_jsonb(x)-'id' order by x.created_at desc,x.id),'[]'::jsonb) from (select * from filtered order by created_at desc,id offset off limit 40)x))
 else jsonb_build_object(
 'as_of',now(),
 'accounts',jsonb_build_object('total',count(*),'new_today',count(*) filter(where created_at>=date_trunc('day',now())),'new_7',count(*) filter(where created_at>=now()-interval '7 days'),'new_30',count(*) filter(where created_at>=now()-interval '30 days'),'signed_in_30',count(*) filter(where last_sign_in_at>=now()-interval '30 days'),'regular',count(*) filter(where regular),'web',count(*) filter(where web>0 and regular),'push',count(*) filter(where devices>0),'push_devices',coalesce(sum(devices),0),'push_marketing',count(*) filter(where devices>0 and regular),'sms',count(*) filter(where sms>0),'sms_selections',coalesce(sum(sms),0),'favorites_people',count(*) filter(where favorites>0),'favorites',coalesce(sum(favorites),0),'business_owners',count(*) filter(where business)),
 'languages',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (select coalesce(language,'—') language,count(*) total from accounts group by 1 order by 2 desc)x),
 'interests',(select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from (select k category,count(*) total from accounts a cross join lateral unnest(a.interests) k group by k order by 2 desc limit 50)x),
 'businesses',(select jsonb_build_object('total',count(*),'published',count(*) filter(where published and access_status='active'),'suspended',count(*) filter(where access_status='suspended'),'unpublished',count(*) filter(where not published and access_status='active'),'pending',count(*) filter(where access_status='pending'),'new_7',count(*) filter(where created_at>=now()-interval '7 days')) from public.businesses),
 'items',(select jsonb_build_object('total',count(*),'published',count(*) filter(where i.published and not i.moderation_hidden and b.published and b.access_status='active'),'hidden',count(*) filter(where i.moderation_hidden),'offers',count(*) filter(where i.published and not i.moderation_hidden and b.published and b.access_status='active' and i.offer_price<i.price and (i.offer_ends_at is null or i.offer_ends_at>now())),'products',count(*) filter(where i.kind='product'),'services',count(*) filter(where i.kind='service')) from public.items i join public.businesses b on b.id=i.business_id where i.deleted_at is null),
 'traffic',(select jsonb_build_object('views',coalesce(sum(views),0),'shares',coalesce(sum(shares),0),'brochure_views',coalesce(sum(views) filter(where scope='brochure'),0),'item_views',coalesce(sum(views) filter(where scope='item'),0),'category_views',coalesce(sum(views) filter(where scope='category'),0)) from private.brochure_daily_statistics where days=0 or day>=(now() at time zone 'UTC')::date-(days-1)),
 'daily',(select coalesce(jsonb_agg(to_jsonb(x) order by x.day),'[]'::jsonb) from (select day,sum(views) views,sum(shares) shares from private.brochure_daily_statistics where day>=(now() at time zone 'UTC')::date-29 group by day)x),
 'business_rank',(select coalesce(jsonb_agg(to_jsonb(x) order by x.views desc,x.name),'[]'::jsonb) from (select b.name,b.slug,b.category_key,b.published,b.access_status,coalesce(t.views,0) views,coalesce(t.shares,0) shares,coalesce(a.web,0) web,coalesce(a.push,0) push,coalesce(a.saves,0) saves,(select count(distinct sub.user_id) from public.subscriptions sub where sub.business_id=b.id and sub.revoked_at is null and sub.consent_version='sms-explicit-v2') sms from public.businesses b left join lateral(select sum(views) views,sum(shares) shares from private.brochure_daily_statistics t where t.business_id=b.id and (days=0 or t.day>=(now() at time zone 'UTC')::date-(days-1))) t on true left join lateral(select count(distinct s.user_id) filter(where s.kind='web' and ac.regular) web,count(distinct s.user_id) filter(where s.kind='web' and ac.regular and ac.devices>0) push,count(*) filter(where s.kind='favorite') saves from public.saved_selections s join accounts ac on ac.id=s.user_id where split_part(s.target_key,'/',1)=b.slug) a on true order by t.views desc nulls last,b.name limit 100)x),
 'top_items',(select coalesce(jsonb_agg(to_jsonb(x) order by x.views desc,x.name),'[]'::jsonb) from (select b.name business,coalesce(nullif(i.title_ro,''),nullif(i.title_en,''),i.title_ru) name,sum(t.views) views,sum(t.shares) shares from private.brochure_daily_statistics t join public.items i on t.target=i.id::text and t.business_id=i.business_id join public.businesses b on b.id=i.business_id where t.scope='item' and (days=0 or t.day>=(now() at time zone 'UTC')::date-(days-1)) group by b.name,i.id,i.title_ro,i.title_en,i.title_ru order by 3 desc limit 30)x),
 'top_categories',(select coalesce(jsonb_agg(to_jsonb(x) order by x.views desc,x.name),'[]'::jsonb) from (select b.name business,t.target name,sum(t.views) views,sum(t.shares) shares from private.brochure_daily_statistics t join public.businesses b on b.id=t.business_id where t.scope='category' and (days=0 or t.day>=(now() at time zone 'UTC')::date-(days-1)) group by b.name,t.target order by 3 desc limit 30)x),
 'controls',(select jsonb_build_object('platform',enabled,'business',business_enabled,'daily_limit',daily_limit) from private.notification_control where id),
 'campaign_totals',jsonb_build_object('sms',(select count(*) from public.campaigns),'platform',(select count(*) from private.notification_campaigns where business_id is null),'web',(select count(*) from private.notification_campaigns where delivery_channel='web'),'push',(select count(*) from private.notification_campaigns where delivery_channel='push'),'recipients',(select coalesce(sum(recipients),0) from private.campaign_counters),'reads',(select coalesce(sum(reads),0) from private.campaign_counters),'clicks',(select coalesce(sum(clicks),0) from private.campaign_counters),'push_openings',(select coalesce(sum(push_openings),0) from private.campaign_counters),'inbox_openings',(select coalesce(sum(clicks),0) from private.campaign_counters),'unique_openings',(select coalesce(sum(unique_openings),0) from private.campaign_counters),'both_openings',(select coalesce(sum(both_openings),0) from private.campaign_counters),'push_accepted',(select coalesce(sum(push_accepted),0) from private.campaign_counters),'push_failed',(select coalesce(sum(push_failed),0) from private.campaign_counters),'sms_sent',(select count(*) from private.sms_jobs where sent_at is not null),'sms_failed',(select count(*) from private.sms_jobs where status='failed')),
 'campaigns',(select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]'::jsonb) from (select c.title,c.status,c.delivery_channel channel,coalesce(b.name,'Broșura.md') business,c.created_at,exists(select 1 from private.notification_recipient_queue where campaign_id=c.id and completed_at is null) recipient_processing,exists(select 1 from private.notification_delivery_queue where campaign_id=c.id and completed_at is null) push_queued,coalesce((select recipients from private.campaign_counters where campaign_id=c.id),0) recipients,coalesce((select reads from private.campaign_counters where campaign_id=c.id),0) reads,coalesce((select clicks from private.campaign_counters where campaign_id=c.id),0) clicks,coalesce((select push_openings from private.campaign_counters where campaign_id=c.id),0) push_openings,coalesce((select clicks from private.campaign_counters where campaign_id=c.id),0) inbox_openings,coalesce((select unique_openings from private.campaign_counters where campaign_id=c.id),0) unique_openings,coalesce((select both_openings from private.campaign_counters where campaign_id=c.id),0) both_openings,case when c.business_id is not null and c.delivery_channel='push' then private.business_push_pending(c.id) else 0 end push_pending,coalesce((select push_accepted from private.campaign_counters where campaign_id=c.id),0) accepted,coalesce((select push_failed from private.campaign_counters where campaign_id=c.id),0) failed from private.notification_campaigns c left join public.businesses b on b.id=c.business_id order by c.created_at desc limit 100)x),
 'sms_campaigns',(select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]'::jsonb) from (select coalesce(c.name,'SMS') title,c.status,b.name business,c.created_at,(select count(*) from private.sms_jobs j where j.campaign_id=c.id and j.sent_at is not null) sent,(select count(*) from private.sms_jobs j where j.campaign_id=c.id and j.status='failed') failed from public.campaigns c join public.businesses b on b.id=c.business_id order by c.created_at desc limit 100)x),
 'recent_audit',(select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]'::jsonb) from (select b.name business,a.old_status,a.new_status,a.created_at from private.access_audit a join public.businesses b on b.id=a.business_id order by a.created_at desc limit 20)x)
 ) end into result from accounts;
 return result;
end $function$;

CREATE OR REPLACE FUNCTION private.notification_admin(p_action text, p_data jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cfg private.notification_control%rowtype;c private.notification_campaigns%rowtype; v_id uuid;n integer; total integer;v_scope text:=p_data->>'scope';v_target text:=coalesce(p_data->>'target','');src text:=p_data->>'source';ln text:=coalesce(p_data->>'link','');ttl integer:=coalesce((p_data->>'ttl_days')::int,14); v_type text:=coalesce(p_data->>'notice_type','promotion');
begin
 perform private.notification_admin_check();
 if p_action in ('reach','save') and (v_type not in ('service','promotion') or (v_type='service' and v_scope is distinct from 'all')) then raise exception 'Service notices must be general'; end if;
 select * into cfg from private.notification_control where id;
 if p_action='get' then
 return jsonb_build_object('enabled',cfg.enabled,'daily_limit',cfg.daily_limit,'opted_in',(select count(*) from private.notification_candidates('all','','both')),'push_devices',(select count(*) from private.device_push_subscriptions),'campaigns',(select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]'::jsonb) from (select c0.*,(select expected_count from private.notification_recipient_queue where campaign_id=c0.id) expected_recipients,exists(select 1 from private.notification_recipient_queue where campaign_id=c0.id and completed_at is null) recipient_processing,exists(select 1 from private.notification_delivery_queue where campaign_id=c0.id and completed_at is null) push_queued, coalesce((select recipients from private.campaign_counters where campaign_id=c0.id),0) as recipients,coalesce((select reads from private.campaign_counters where campaign_id=c0.id),0) as reads,coalesce((select clicks from private.campaign_counters where campaign_id=c0.id),0) as clicks, coalesce((select push_accepted from private.campaign_counters where campaign_id=c0.id),0) as push_accepted, coalesce((select push_failed from private.campaign_counters where campaign_id=c0.id),0) as push_failed from private.notification_campaigns c0 order by c0.created_at desc limit 100)x),'categories',(select coalesce(jsonb_agg(v order by v),'[]'::jsonb) from (select key v from private.interest_categories union select distinct category_key v from public.businesses where published and access_status='active' and nullif(category_key,'') is not null union select distinct i.category from public.items i join public.businesses b on b.id=i.business_id where b.published and b.access_status='active' and i.published and not i.moderation_hidden and i.deleted_at is null and nullif(trim(i.category),'') is not null) cats));
 elsif p_action='settings' then
 update private.notification_control set enabled=(p_data->>'enabled')::boolean,daily_limit=(p_data->>'daily_limit')::integer,updated_at=now() where id;return jsonb_build_object('ok',true);
 elsif p_action='reach' then
 perform private.notification_validate_target(v_scope,v_target,src);
 if v_type='service' then select count(*) into total from auth.users where deleted_at is null and not coalesce(is_anonymous,false); n:=total; else select count(*),count(*) filter(where (select count(*) from private.notification_recipients r join private.notification_campaigns pc on pc.id=r.campaign_id where r.user_id=a.uid and pc.notice_type='promotion' and r.delivered_at>now()-interval '24 hours')<cfg.daily_limit) into total,n from private.notification_candidates(v_scope,v_target,src) a; end if;
 return jsonb_build_object('matched',total,'eligible',n,'enabled',(v_type='service' or cfg.enabled));
 elsif p_action='save' then
 perform private.notification_validate_target(v_scope,v_target,src);
 if not private.notification_link_valid(ln) or coalesce(length(trim(p_data->>'name')),0) not between 1 and 100 or coalesce(length(trim(p_data->>'title')),0) not between 1 and 100 or coalesce(length(trim(p_data->>'body')),0) not between 1 and 600 or ttl not between 1 and 90 then raise exception 'Invalid campaign';end if;
 if nullif(p_data->>'id','') is null then insert into private.notification_campaigns(name,title,body,scope,target,source,link,ttl_days,created_by,notice_type) values(trim(p_data->>'name'),trim(p_data->>'title'),trim(p_data->>'body'),v_scope,v_target,src,ln,ttl,auth.uid(),v_type) returning id into v_id;
 else update private.notification_campaigns set name=trim(p_data->>'name'),title=trim(p_data->>'title'),body=trim(p_data->>'body'),scope=v_scope,target=v_target,source=src,link=ln,ttl_days=ttl,notice_type=v_type where id=(p_data->>'id')::uuid and status='draft' returning id into v_id;end if;
 if v_id is null then raise exception 'Draft not found';end if;return jsonb_build_object('id',v_id);
 elsif p_action='send' then
 select * into cfg from private.notification_control where id for update;
 select * into c from private.notification_campaigns where id=(p_data->>'id')::uuid for update;
 if not found or c.status<>'draft' then raise exception 'Draft unavailable';end if; if c.notice_type='promotion' and not cfg.enabled then raise exception 'Notifications paused';end if;
 perform private.notification_validate_target(c.scope,c.target,c.source);
 if not private.notification_link_valid(c.link) then raise exception 'Link unavailable';end if;
 if c.notice_type='service' then select count(*) into n from auth.users where deleted_at is null and not coalesce(is_anonymous,false);else select count(*) into n from private.notification_candidates(c.scope,c.target,c.source) a where (select count(*) from private.notification_recipients r join private.notification_campaigns pc on pc.id=r.campaign_id where r.user_id=a.uid and pc.notice_type='promotion' and r.delivered_at>now()-interval '24 hours')<cfg.daily_limit;end if;
 if n=0 or n<>(p_data->>'expected_count')::integer or (p_data->>'expected_count') is null then raise exception 'Audience changed or empty; preview again';end if;
 update private.notification_campaigns set status='sent',sent_at=now(),expires_at=now()+make_interval(days=>c.ttl_days) where id=c.id;insert into private.notification_recipient_queue(campaign_id,expected_count) values(c.id,n);return jsonb_build_object('recipients',n,'queued',true);
 elsif p_action='withdraw' then
 update private.notification_campaigns set status='withdrawn' where id=(p_data->>'id')::uuid and status in ('draft','sent');return jsonb_build_object('ok',found);
 else raise exception 'Invalid action';end if;
end $function$;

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

CREATE OR REPLACE FUNCTION private.kick_notification_worker()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$declare s text;begin perform private.notification_recipient_step(250);select secret into s from private.notification_worker_control where id and enabled and (lease_until is null or lease_until<=now());if s is null or not exists(select 1 from private.notification_delivery_queue q join private.notification_campaigns c on c.id=q.campaign_id where q.completed_at is null and q.next_run_at<=now() and ((private.worker_campaign_allowed(c) and not exists(select 1 from private.notification_recipient_queue r where r.campaign_id=c.id and r.completed_at is null)) or c.status<>'sent' or c.expires_at<=now())) then return;end if;perform net.http_post(url:='https://eyzcrtrnpngixcpdvzlg.supabase.co/functions/v1/device-push',headers:=jsonb_build_object('Content-Type','application/json','x-notification-worker',s),body:='{}'::jsonb,timeout_milliseconds:=90000);end$function$;
