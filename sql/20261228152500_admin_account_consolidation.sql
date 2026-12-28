-- Account-scoped administrative controls. Existing identity bans and cleanup jobs are retained.
begin;
set local lock_timeout='4s';

alter table private.account_events
 add column target_id uuid,
 add column previous_value jsonb,
 add column new_value jsonb,
 drop constraint account_events_kind_check,
 drop constraint account_events_action_check;
alter table private.account_events
 add constraint account_events_kind_check check(kind in ('business','affiliate','person','consumer')),
 add constraint account_events_action_check check(action in ('suspend','restore','delete','block','unblock','edit','publish','unpublish','status'));
drop index private.account_deleted_once;
create unique index account_deleted_once on private.account_events(kind,subject) where action='delete' and kind<>'consumer';
create index account_subject_history on private.account_events(kind,subject,created_at desc,id);
create index account_history_actor on private.account_events(actor,created_at desc,id);

-- Consumer records share the authentication UUID. Their restrictions never touch the login.
-- Existing business and affiliate enforcement sees the physical suspended status.
create function private.account_role_status(k text,t uuid,base_status text) returns text
 language sql stable set search_path='' as $$
 select case when exists(select from private.account_holds h where h.kind=k||'_block' and h.target=t) then 'blocked'
 when k='consumer' then coalesce((select h.previous from private.account_holds h where h.kind=k and h.target=t),base_status)
 else base_status end
$$;

create function private.account_status_blocker(t uuid) returns text
 language sql stable set search_path='' as $$
 select case
 when exists(select from private.admin_users where user_id=t) then 'administrator'
 when exists(select from private.account_holds where kind='person' and target=t)
  or exists(select from auth.users where id=t and (banned_until>now() or private.account_email_blocked(email)))
 then 'identity_restricted'
 when exists(select from private.sms_jobs where user_id=t and status='sending')
  or exists(select from private.device_push_jobs j join private.device_push_subscriptions d on d.id=j.subscription_id
   where d.user_id=t and j.status='claimed' and (j.claimed_at is null or j.claimed_at>now()-interval '3 minutes'))
 then 'in_flight' end
$$;

create function private.consumer_account_access(p_reopen boolean) returns jsonb
 language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=auth.uid();
 current_status text;
 profile_name text;
begin
 if uid is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if p_reopen then
  perform 1 from auth.users where id=uid for update;
  if not found or not exists(select from auth.sessions s where s.user_id=uid and s.id::text=auth.jwt()->>'session_id'
     and (s.not_after is null or s.not_after>now())) then
   raise exception 'Active session required' using errcode='42501';
  end if;
  delete from private.account_holds where kind='consumer' and target=uid and previous='deleted';
 end if;
 current_status:=private.account_role_status('consumer',uid,'active');
 select nullif(display_name,'') into profile_name from public.profiles where id=uid and current_status='active';
 return jsonb_build_object('status',current_status,'name',profile_name);
end $$;
create function public.consumer_account_access(p_reopen boolean default false) returns jsonb
 language sql set search_path='' as $$select private.consumer_account_access(p_reopen)$$;

-- Preserve shared Auth, business data, affiliate claims, and settled campaign delivery records.
create function private.account_erase_consumer(t uuid,eid uuid) returns void
 language plpgsql set search_path='' as $$
declare identity_blocker text:=private.account_person_block(t);
begin
 if private.account_status_blocker(t) is not null then
  raise exception 'Consumer deletion unavailable' using errcode='42501';
 end if;
 if identity_blocker is null then
  perform private.account_erase_person(t,eid);
  delete from private.account_holds where kind in ('consumer','consumer_block') and target=t;
  return;
 end if;
 if identity_blocker<>'shared_login' then raise exception 'Deletion blocked'; end if;
 insert into private.account_holds(kind,target,previous) values('consumer',t,'deleted')
  on conflict(kind,target) do update set previous='deleted';
 delete from private.account_holds where kind='consumer_block' and target=t;
 delete from public.profiles where id=t;
 delete from public.favorites where user_id=t;
 delete from public.saved_selections where user_id=t;
 delete from public.subscriptions where user_id=t;
 delete from private.audience_identity_permissions where user_id=t;
 delete from private.verified_contacts where user_id=t;
 delete from private.visitor_identity_preference where user_id=t;
 delete from private.visitor_interests where user_id=t;
 delete from private.visitor_inbox_preferences where user_id=t;
 delete from private.visitor_notification_reads where user_id=t;
 delete from private.notification_recipients where user_id=t;
 delete from private.device_push_subscriptions where user_id=t;
 delete from private.sms_jobs where user_id=t and status='queued';
end $$;

-- A legacy publisher or affiliate approval must not lift a scoped block.
create or replace function private.account_status_change() returns trigger
 language plpgsql security definer set search_path='' as $$
declare
 k text:=case when tg_table_name='businesses' then 'business' else 'affiliate' end;
 previous_status text:=to_jsonb(old)->>tg_argv[0];
 next_status text:=to_jsonb(new)->>tg_argv[0];
begin
 if previous_status is not distinct from next_status then return new; end if;
 if next_status='suspended' then
  insert into private.account_holds(kind,target,previous) values(k,new.id,previous_status)
   on conflict do nothing;
 else
  if exists(select from private.account_holds where kind=k||'_block' and target=new.id) then
   raise exception 'Remove the account block first' using errcode='42501';
  end if;
  delete from private.account_holds where kind=k and target=new.id;
 end if;
 if current_setting('brosura.managed_account_status',true) is distinct from new.id::text
    and exists(select from private.admin_users where user_id=auth.uid()) then
  insert into private.account_events(actor,kind,subject,target_id,action,reason,previous_value,new_value)
  values(auth.uid(),k,private.account_hash(new.id::text),new.id,
   case when next_status='suspended' then 'suspend' when previous_status='suspended' then 'restore' else 'status' end,'other',
   jsonb_build_object('status',previous_status),jsonb_build_object('status',next_status));
 end if;
 return new;
end $$;

create function private.account_publication_change() returns trigger
 language plpgsql security definer set search_path='' as $$
begin
 if new.published is distinct from old.published
   and exists(select from private.admin_users where user_id=auth.uid()) then
  insert into private.account_events(actor,kind,subject,target_id,action,previous_value,new_value,reason)
  values(auth.uid(),'business',private.account_hash(new.id::text),new.id,
   case when new.published then 'publish' else 'unpublish' end,
   jsonb_build_object('published',old.published),jsonb_build_object('published',new.published),'other');
 end if;
 return new;
end $$;
create trigger account_publication_change after update of published on public.businesses
 for each row execute function private.account_publication_change();

revoke all on function private.account_role_status(text,uuid,text), private.account_status_blocker(uuid),
 private.account_erase_consumer(uuid,uuid),private.account_publication_change(),
 private.consumer_account_access(boolean),public.consumer_account_access(boolean)
 from public,anon,authenticated,service_role;
grant execute on function private.consumer_account_access(boolean),public.consumer_account_access(boolean) to authenticated;

create or replace function private.account_plan(k text,t uuid) returns jsonb
 language plpgsql set search_path='' as $$
declare revision text; actor_id uuid; label text; state text; blocked text; s text; counts jsonb; details jsonb; draft jsonb;
begin
 if k='business' then
  select owner_id,name,access_status,slug,xmin::text into strict actor_id,label,state,s,revision from public.businesses where id=t for update;
  if exists(select from private.business_billing where business_id=t and
       (provider_reference is not null or source<>'manual' or balance_bani<>0))
     or exists(select from private.sms_credit_reservations where business_id=t and settled_at is null) then
   blocked:='settlement';
  elsif exists(select from private.sms_jobs j join public.campaigns c on c.id=j.campaign_id where c.business_id=t and j.status='sending')
     or exists(select from private.notification_worker_control w join private.notification_campaigns n on n.id=w.campaign_id
       where n.business_id=t and w.lease_until>now()) then blocked:='in_flight';
  elsif exists(select from storage.objects o where o.bucket_id='brochure-images'
       and split_part(o.name,'/',2)=t::text and not private.account_media_matches(o.name,o.owner_id,actor_id,t))
    or private.account_shared_media(t,actor_id) then blocked:='media_conflict';
  end if;
  counts:=jsonb_build_object(
   'items',(select count(*) from public.items where business_id=t),
   'drafts',(select count(*) from public.brochure_design_drafts where business_id=t)+(select count(*) from public.brosura_workspace_drafts where business_id=t),
   'media',(select count(*) from storage.objects where bucket_id='brochure-images' and split_part(name,'/',2)=t::text),
   'selections',(select count(*) from public.saved_selections where split_part(target_key,'/',1)=s),
   'subscriptions',(select count(*) from public.subscriptions where business_id=t),
   'campaigns',(select count(*) from public.campaigns where business_id=t)+(select count(*) from private.notification_campaigns where business_id=t),
   'referrals',(select count(*) from private.affiliate_referrals where business_id=t));
 elsif k='affiliate' then
  select user_id,display_name,status,xmin::text into strict actor_id,label,state,revision from private.affiliate_accounts where id=t for update;
  if exists(select from private.affiliate_payout_requests where affiliate_id=t and status='pending')
    or (private.affiliate_totals(t)->>'balance_bani')::numeric is distinct from 0 then blocked:='settlement'; end if;
  counts:=jsonb_build_object(
   'links',(select count(*) from private.affiliate_referral_codes where affiliate_id=t),
   'clicks',(select count(*) from private.affiliate_clicks where affiliate_id=t),
   'referrals',(select count(*) from private.affiliate_referrals where affiliate_id=t),
   'payouts',(select count(*) from private.affiliate_payouts where affiliate_id=t));
 elsif k in ('person','consumer') then
  select id,coalesce(email,id::text),xmin::text,case when private.account_email_blocked(email) then 'blocked' when banned_until>now() then 'suspended' else 'active' end
    into strict actor_id,label,revision,state from auth.users where id=t and deleted_at is null for update;
  blocked:=private.account_person_block(t);
  if k='consumer' then
   state:=private.account_role_status(k,t,state);
   blocked:=coalesce(private.account_status_blocker(t),nullif(blocked,'shared_login'));
  end if;
  counts:=jsonb_build_object(
   'selections',(select count(*) from public.saved_selections where user_id=t),
   'subscriptions',(select count(*) from public.subscriptions where user_id=t),
   'devices',(select count(*) from private.device_push_subscriptions where user_id=t),
   'sessions',(select count(*) from auth.sessions where user_id=t));
 else raise exception 'Unknown account type'; end if;
 -- Keep edits and access actions tied to the same current server snapshot.
 select jsonb_build_object('email',u.email,'phone',coalesce(nullif(u.raw_user_meta_data->>'contact_phone',''),u.phone),
  'created_at',u.created_at,'confirmed',u.email_confirmed_at is not null,
  'name',coalesce(nullif(u.raw_user_meta_data->>'full_name',''),nullif(u.raw_user_meta_data->>'name',''),nullif(p.display_name,''),''),
  'language',case when coalesce(u.raw_user_meta_data->>'language',p.language) in ('ro','ru','en') then coalesce(u.raw_user_meta_data->>'language',p.language) else 'ro' end)
 into details from auth.users u left join public.profiles p on p.id=u.id where u.id=actor_id;
 details:=coalesce(details,'{}'::jsonb);
 if k='business' then
  select business_patch into draft from public.brosura_workspace_drafts where business_id=t for update;
  details:=details||(select jsonb_build_object('name',b.name,'city',coalesce(b.city,''),'business_phone',b.contact_phone,'slug',b.slug,'published',b.published,'created_at',b.created_at) from public.businesses b where b.id=t)
    ||jsonb_build_object('draft_conflict',coalesce(draft ?| array['name','city'],false));
 elsif k='affiliate' then
  details:=details||(select jsonb_build_object('name',a.display_name,'referral_code',a.referral_code,'created_at',a.created_at) from private.affiliate_accounts a where a.id=t);
 end if;
 if k='consumer' then
  details:=details||coalesce((select jsonb_build_object('name',coalesce(nullif(display_name,''),details->>'name'),'language',language)
    from public.profiles where id=t),'{}'::jsonb);
 end if;
 if k in ('person','consumer') then label:=coalesce(nullif(details->>'name',''),label); end if;
 state:=private.account_role_status(k,t,state);
 return jsonb_build_object('details',details,'kind',k,'id',t,'label',label,'owner',actor_id,'status',state,'blocked',blocked,
 'revision',revision,'counts',counts,'preserve_login',k in ('business','affiliate') or (k='consumer' and private.account_person_block(t)='shared_login'));
end $$;

create function private.account_directory(k text,query_text text,page_offset int,filter_status text,sort_order text)
 returns jsonb language sql stable set search_path='' as $$
 with accounts as (
  select b.id,b.name label,private.account_role_status(k,b.id,b.access_status) status,u.email,b.created_at
  from public.businesses b join auth.users u on u.id=b.owner_id where k='business'
  union all
  select a.id,a.display_name,private.account_role_status(k,a.id,a.status),u.email,a.created_at
  from private.affiliate_accounts a left join auth.users u on u.id=a.user_id where k='affiliate'
  union all
  select u.id,coalesce(nullif(p.display_name,''),nullif(u.raw_user_meta_data->>'full_name',''),nullif(u.raw_user_meta_data->>'name',''),u.email,u.id::text),
   private.account_role_status(k,u.id,case when private.account_email_blocked(u.email) then 'blocked'
    when u.banned_until>now() then 'suspended' else 'active' end),u.email,u.created_at
  from auth.users u left join public.profiles p on p.id=u.id where k in ('consumer','person') and u.deleted_at is null
   and not exists(select from private.admin_users a where k='consumer' and a.user_id=u.id)
 ), matches as (
  select * from accounts a where a.status<>'deleted' and (filter_status='' or a.status=filter_status)
  and (query_text='' or strpos(lower(concat_ws(' ',a.label,a.email,a.id)),lower(query_text))>0)
  order by case when sort_order='name_desc' then lower(a.label) end desc,
   case when sort_order='newest' then a.created_at end desc nulls last, lower(a.label),a.id
  limit 21 offset page_offset
 )
 select jsonb_build_object('rows',coalesce((select jsonb_agg(to_jsonb(r)) from (select * from matches limit 20) r),'[]'),
  'more',(select count(*)>20 from matches))
$$;

-- Existing live account IDs can be recovered from the original target hash. Deleted legacy
-- accounts keep their original pseudonymous event when no verified ID remains.
with accounts as (
 select 'business' kind,id from public.businesses
 union all select 'affiliate',id from private.affiliate_accounts
 union all select 'person',id from auth.users
)
update private.account_events e set target_id=a.id from accounts a
 where a.kind=e.kind and e.subject=private.account_hash(a.id::text) and e.target_id is null;

create function private.account_history(p_data jsonb) returns jsonb
 language sql stable set search_path='' as $$
 with input as (
  select nullif(p_data->>'kind','') kind,nullif(p_data->>'action','') action,
   nullif(p_data->>'id','')::uuid target,nullif(p_data->>'actor','')::uuid actor,
   nullif(p_data->>'from','')::date date_from,nullif(p_data->>'to','')::date date_to,
   left(lower(trim(coalesce(p_data->>'query',''))),120) query,
   greatest(0,least(1000000,coalesce((p_data->>'offset')::int,0))) skip,
   p_data->>'order'='oldest' oldest
 ), matches as (
  select e.id,e.kind,e.target_id,e.actor,e.action,e.reason,e.state,e.attempts,e.failure,e.created_at,e.completed_at,e.removed,
   e.previous_value,e.new_value,coalesce(b.name,a.display_name,
    case when u.id is not null then coalesce(nullif(p.display_name,''),nullif(u.raw_user_meta_data->>'full_name',''),
      nullif(u.raw_user_meta_data->>'name',''),u.email) end) account_name,
   coalesce(b.id,a.id,u.id) is_live
  from private.account_events e cross join input i
  left join public.businesses b on e.kind='business' and b.id=e.target_id
  left join private.affiliate_accounts a on e.kind='affiliate' and a.id=e.target_id
  left join auth.users u on e.kind in ('person','consumer') and u.id=e.target_id
   and private.account_role_status('consumer',u.id,'active')<>'deleted'
  left join public.profiles p on p.id=u.id
  where (i.kind is null or i.kind=e.kind or (i.kind='consumer' and e.kind='person'))
   and (i.target is null or e.subject=private.account_hash(i.target::text))
   and (i.actor is null or i.actor=e.actor) and (i.action is null or i.action=e.action)
   and (i.date_from is null or e.created_at>=i.date_from::timestamp at time zone 'Europe/Chisinau')
   and (i.date_to is null or e.created_at<(i.date_to+1)::timestamp at time zone 'Europe/Chisinau')
   and (i.query='' or strpos(lower(concat_ws(' ',e.target_id,b.name,a.display_name,p.display_name,
     u.raw_user_meta_data->>'full_name',u.raw_user_meta_data->>'name',u.email)),i.query)>0
     or (i.query ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' and e.subject=private.account_hash(i.query)))
  order by case when i.oldest then e.created_at end asc,e.created_at desc,e.id
  limit 21 offset (select skip from input)
 )
 select jsonb_build_object('rows',coalesce((select jsonb_agg(to_jsonb(r)) from (select * from matches limit 20) r),'[]'),
  'more',(select count(*)>20 from matches))
$$;

revoke all on function private.account_directory(text,text,int,text,text),private.account_history(jsonb)
 from public,anon,authenticated,service_role;

create or replace function private.account_manage(p_action text,p_data jsonb)
 returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor_id uuid:=private.account_admin(); sid text:=auth.jwt()->>'session_id';
 k text:=p_data->>'kind'; t uuid:=(p_data->>'id')::uuid; r text:=p_data->>'reason';
 off_n int:=greatest(0,least(1000000,coalesce((p_data->>'offset')::int,0)));
 snapshot jsonb; nonce uuid; previous_state text; next_state text; eid uuid;
 online boolean; worker_ok boolean; saved bytea; normalized_email text; fields jsonb; new_name text; new_city text; new_language text; changed_fields jsonb; blocked_from text;
begin
 select enabled,coalesce(heartbeat>now()-interval '5 minutes',false) into online,worker_ok from private.account_control where singleton;
 if p_action='history' then return private.account_history(p_data); end if;
 if p_action='retry' and online and worker_ok then
  update private.account_events set attempts=0,state='pending',failure=null,due=now(),lease=null
   where id=t and state='failed' and action='delete' and kind='business';
  if not found then raise exception 'Not ready to retry'; end if;
  return jsonb_build_object('state','pending');
 end if;
 if k is null or k not in ('business','affiliate','person','consumer') then raise exception 'Invalid scope'; end if;
 if p_action='list' then
  return private.account_directory(k,left(trim(coalesce(p_data->>'query','')),100),off_n,
     coalesce(p_data->>'status',''),coalesce(p_data->>'order',''))
    ||jsonb_build_object('enabled',online,'worker',worker_ok,'email_blocking',true);
 end if;
 if t is null or p_action is null or p_action not in ('preview','suspend','restore','delete','block','unblock','edit') then raise exception 'Invalid request'; end if;
 -- Coordinate with the push worker's batch lease before taking a target lock.
 if p_action<>'preview' then
  perform 1 from private.notification_worker_control where id for update;
 end if;
 snapshot:=private.account_plan(k,t);
 previous_state:=snapshot->>'status';
 if previous_state='deleted' then raise exception 'Account unavailable' using errcode='42501'; end if;
 if p_action='preview' then
  delete from private.account_reviews where expires_at<=now();
  insert into private.account_reviews(actor,session_id,kind,target,digest,expires_at)
   values(actor_id,sid,k,t,private.account_hash(snapshot::text),now()+interval '5 minutes')
   on conflict(actor) do update set session_id=excluded.session_id,token=excluded.token,kind=k,
    target=t,digest=excluded.digest,expires_at=excluded.expires_at returning token into nonce;
  return (snapshot-'revision'-'owner')||jsonb_build_object('token',nonce,'challenge','DELETE '||right(t::text,8),'enabled',online,'worker',worker_ok,
   'can_restore',previous_state<>'blocked' and (k in ('business','affiliate') or exists(select from private.account_holds where kind=k and target=t)),
   'can_unblock',k<>'person' and exists(select from private.account_holds where kind=k||'_block' and target=t),
   'can_block',(k<>'person' and previous_state<>'blocked' and coalesce(snapshot->>'blocked','') not in ('administrator','identity_restricted')) or k='person' and t<>actor_id and previous_state<>'blocked' and coalesce(snapshot->>'blocked','') not in ('administrator','shared_login') and exists(select from auth.users where id=t and nullif(btrim(email),'') is not null),
   'block_challenge','BLOCK '||right(t::text,8),'can_edit',coalesce(online,false) and not (k='person' and (t=actor_id or coalesce(snapshot->>'blocked','')='administrator')) and not coalesce((snapshot->'details'->>'draft_conflict')::boolean,false));
 end if;
 if p_action='edit' then r:='other'; end if;
 if not coalesce(online,false) or r is null or r not in ('request','duplicate','policy','testing','other') then raise exception 'Operation unavailable'; end if;
 delete from private.account_reviews where actor=actor_id and session_id=sid and kind=k and target=t
   and token=(p_data->>'token')::uuid and expires_at>clock_timestamp() returning digest into saved;
 if saved is distinct from private.account_hash(snapshot::text) then raise exception 'Review expired or changed'; end if;
 if p_action='edit' then
  if k in ('person','consumer') and (t=actor_id or snapshot->>'blocked'='administrator') then raise exception 'Protected identity' using errcode='42501'; end if;
  fields:=p_data->'fields';
  if jsonb_typeof(fields) is distinct from 'object' or not (fields ? 'name') then raise exception 'Invalid profile fields'; end if;
  new_name:=btrim(fields->>'name');
  if nullif(new_name,'') is null or char_length(new_name)>(case when k='business' then 100 else 120 end) or jsonb_typeof(fields->'name')<>'string' then raise exception 'Invalid name'; end if;
  if k in ('person','consumer') then
   if fields-array['name','language']<>'{}'::jsonb or jsonb_typeof(fields->'language') is distinct from 'string' then raise exception 'Invalid profile fields'; end if;
   new_language:=fields->>'language';
   if new_language not in ('ro','ru','en') then raise exception 'Invalid language'; end if;
   if k='person' then
    update auth.users set raw_user_meta_data=coalesce(raw_user_meta_data,'{}'::jsonb)||jsonb_build_object('full_name',new_name,'language',new_language) where id=t;
   end if;
   insert into public.profiles(id,display_name,language) values(t,new_name,new_language)
    on conflict(id) do update set display_name=excluded.display_name,language=excluded.language;
  elsif k='business' then
   if fields-array['name','city']<>'{}'::jsonb or jsonb_typeof(fields->'city') is distinct from 'string' then raise exception 'Invalid profile fields'; end if;
   new_city:=btrim(fields->>'city');
   if char_length(new_city)>100 then raise exception 'Invalid city'; end if;
   if coalesce((snapshot->'details'->>'draft_conflict')::boolean,false) then raise exception 'Resolve conflicting workspace draft first'; end if;
   update public.businesses set name=new_name,city=new_city where id=t;
  else
   if fields-array['name']<>'{}'::jsonb then raise exception 'Invalid profile fields'; end if;
   update private.affiliate_accounts set display_name=new_name where id=t;
  end if;
  changed_fields:=jsonb_strip_nulls(jsonb_build_object(
   'name_changed',case when new_name is distinct from snapshot->'details'->>'name' then true end,
   'city',case when k='business' and new_city is distinct from snapshot->'details'->>'city' then new_city end,
   'language',case when k in ('person','consumer') and new_language is distinct from snapshot->'details'->>'language' then new_language end));
  if changed_fields<>'{}'::jsonb then
   insert into private.account_events(actor,kind,subject,target_id,action,reason,previous_value,new_value)
   values(actor_id,k,private.account_hash(t::text),t,'edit',r,
    jsonb_strip_nulls(jsonb_build_object('city',case when changed_fields ? 'city' then snapshot->'details'->>'city' end,
     'language',case when changed_fields ? 'language' then snapshot->'details'->>'language' end)),
    changed_fields);
  end if;
  return jsonb_build_object('state','complete','status',previous_state);
 end if;
 if k='person' and (t=actor_id or snapshot->>'blocked' in ('administrator','shared_login')) then
   raise exception 'Protected identity' using errcode='42501';
 end if;
 if k='consumer' and (t=actor_id or snapshot->>'blocked' in ('administrator','identity_restricted')) then
  raise exception 'Protected identity' using errcode='42501';
 end if;
 if p_action='block' and k='person' then
  if previous_state='blocked' or p_data->>'confirmation' is distinct from ('BLOCK '||right(t::text,8)) then
   raise exception 'Email block not allowed' using errcode='42501';
  end if;
  select lower(btrim(email)) into normalized_email from auth.users where id=t;
  if nullif(normalized_email,'') is null then raise exception 'Email required'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('brosura-email-block:'||normalized_email,0));
  if exists(select from auth.users where id<>t and lower(btrim(email))=normalized_email) then
   raise exception 'Multiple identities share this email; resolve separately' using errcode='42501';
  end if;
  insert into private.retired_references(kind,digest) values('blocked_email',private.account_hash(normalized_email));
  insert into private.account_holds(kind,target,previous) values('person',t,'blocked')
   on conflict(kind,target) do update set previous='blocked';
  update auth.users set banned_until='9999-12-31 00:00:00+00' where id=t;
  delete from auth.sessions where user_id=t;
  insert into private.account_events(actor,kind,subject,target_id,action,reason,previous_value,new_value)
   values(actor_id,k,private.account_hash(t::text),t,'block',r,jsonb_build_object('status',previous_state),'{"status":"blocked"}');
  return jsonb_build_object('state','complete','status','blocked');
 end if;
 if previous_state='blocked' and p_action not in ('delete','unblock') then
  raise exception 'Remove the account block first' using errcode='42501';
 end if;
 if p_action='delete' then
  if snapshot->>'blocked' is not null or (k='business' and not worker_ok)
   or p_data->>'confirmation' is distinct from ('DELETE '||right(t::text,8)) then raise exception 'Deletion blocked'; end if;
  insert into private.account_events(actor,kind,subject,target_id,action,reason,previous_value,new_value)
   values(actor_id,k,private.account_hash(t::text),t,p_action,r,jsonb_build_object('status',previous_state),'{"status":"deleted"}')
   returning id into eid;
  if k='business' then
   perform private.account_erase_business(t,eid);
   update private.account_events set state='pending',due=now()+interval '30 seconds',completed_at=null where id=eid;
  elsif k='affiliate' then perform private.account_erase_affiliate(t,eid);
  elsif k='consumer' then perform private.account_erase_consumer(t,eid);
  else perform private.account_erase_person(t,eid); end if;
  delete from private.account_holds where target=t and
   (kind=k||'_block' or (kind=k and k<>'consumer'));
  delete from private.account_reviews where kind=k and target=t;
  return jsonb_build_object('state',case when k='business' then 'pending' else 'complete' end,'event',eid);
 end if;
 if p_action='block' then
  if p_data->>'confirmation' is distinct from ('BLOCK '||right(t::text,8)) then raise exception 'Invalid challenge'; end if;
  insert into private.account_holds(kind,target,previous) values(k||'_block',t,previous_state);
  next_state:='blocked';
 elsif p_action='unblock' then
  if k='person' or previous_state<>'blocked' then raise exception 'Account is not blocked'; end if;
  delete from private.account_holds where kind=k||'_block' and target=t returning previous into blocked_from;
  if not found then raise exception 'External block'; end if;
  next_state:=blocked_from;
 elsif p_action='suspend' then
  if previous_state='suspended' then raise exception 'Already suspended'; end if;
  insert into private.account_holds(kind,target,previous) values(k,t,case when k='consumer' then 'suspended' else previous_state end);
  next_state:='suspended';
 else
  if previous_state<>'suspended' then raise exception 'Account is not suspended'; end if;
  delete from private.account_holds where kind=k and target=t returning previous into next_state;
  if not found and k in ('person','consumer') then raise exception 'External suspension'; end if;
  -- Restoration never approves an affiliate application.
  next_state:=case when k='consumer' then 'active'
    else coalesce(next_state,case when k='affiliate' then 'pending' else 'active' end) end;
 end if;
 if k in ('business','affiliate') then
  perform set_config('brosura.managed_account_status',t::text,true);
  if k='business' then
   update public.businesses set access_status=case when next_state='blocked' then 'suspended' else next_state end where id=t;
  else
   update private.affiliate_accounts set status=case when next_state='blocked' then 'suspended' else next_state end where id=t;
  end if;
  perform set_config('brosura.managed_account_status','',true);
 elsif k='person' then
  if p_action='suspend' then
   update auth.users set banned_until='9999-12-31 00:00:00+00' where id=t;
   delete from auth.sessions where user_id=t;
  else
   update auth.users set banned_until=null where id=t and banned_until='9999-12-31 00:00:00+00';
   if not found then raise exception 'Ban changed outside this service'; end if;
  end if;
 end if;
 insert into private.account_events(actor,kind,subject,target_id,action,reason,previous_value,new_value)
 values(actor_id,k,private.account_hash(t::text),t,p_action,r,jsonb_build_object('status',previous_state),
   jsonb_build_object('status',next_state));
 return jsonb_build_object('state','complete','status',next_state);
end $$;

-- Legacy standalone self-deletion keeps the same RPC and boolean result.
create or replace function private.delete_visitor_account() returns boolean
 language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); eid uuid;
begin
 if uid is null or not exists(select from auth.sessions s where s.user_id=uid and s.id::text=auth.jwt()->>'session_id'
   and (s.not_after is null or s.not_after>now())) then raise exception 'Active session required' using errcode='42501'; end if;
 perform 1 from auth.users where id=uid for update;
 if not found or private.account_role_status('consumer',uid,'active')<>'active' then
  raise exception 'Consumer account unavailable' using errcode='42501';
 end if;
 insert into private.account_events(kind,subject,target_id,action,reason,previous_value,new_value)
 values('consumer',private.account_hash(uid::text),uid,'delete','self','{"status":"active"}','{"status":"deleted"}')
 returning id into eid;
 perform private.account_erase_consumer(uid,eid);
 return true;
end $$;

CREATE OR REPLACE FUNCTION private.admin_catalog_page(p_search text, p_filter text, p_offset integer, p_limit integer, p_business_id uuid, p_item_offset integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare status_filter text:=split_part(p_filter,':',1); sort_order text:=split_part(p_filter,':',2); q text:=left(lower(trim(coalesce(p_search,''))),120);off integer:=greatest(0,coalesce(p_offset,0));lim integer:=least(20,greatest(1,coalesce(p_limit,20)));ioff integer:=greatest(0,coalesce(p_item_offset,0));outdata jsonb;
begin
 perform private.notification_admin_check();
 if p_business_id is not null then
  return jsonb_build_object('items',coalesce((select jsonb_agg(to_jsonb(i) order by i.id) from (select id,business_id,title_ro,title_ru,title_en,published,moderation_hidden from public.items where business_id=p_business_id and deleted_at is null order by id offset ioff limit 30)i),'[]'::jsonb),'total',(select count(*) from public.items where business_id=p_business_id and deleted_at is null),'offset',ioff);
 end if;
 if status_filter is null or status_filter not in ('all','published','draft','suspended','blocked','paused','active','pending')
  or sort_order not in ('','name','name_desc','newest') then raise exception 'Invalid filter';end if;
 with matching as materialized(
  select b.id,b.name,b.created_at,u.email,private.account_role_status('business',b.id,b.access_status) as effective_status
  from public.businesses b left join auth.users u on u.id=b.owner_id
  where (status_filter='all' or (status_filter='published' and b.published and b.access_status='active')
   or (status_filter='draft' and not b.published and b.access_status='active')
   or status_filter=private.account_role_status('business',b.id,b.access_status))
  and (q='' or strpos(lower(concat_ws(' ',b.name,b.slug,b.custom_slug,u.email,b.id)),q)>0
     or exists(select 1 from public.items i where i.business_id=b.id and i.deleted_at is null
       and strpos(lower(concat_ws(' ',i.title_ro,i.title_ru,i.title_en)),q)>0))
 ),
 page as (
  select b.id,b.name,b.slug,b.custom_slug,m.effective_status as access_status,b.published,b.category_key,b.created_at,m.email,
   row_number() over (order by case when sort_order='name_desc' then lower(m.name) end desc,
    case when sort_order='newest' then m.created_at end desc nulls last,
    case when sort_order in ('name','name_desc') then lower(m.name) end,b.id) as position
  from matching m join public.businesses b on b.id=m.id order by position offset off limit lim
 ),
 rows as (select p.*,exists(select 1 from private.affiliate_referrals ar where ar.business_id=p.id) affiliate_referred,private.billing_snapshot(p.id) billing,(select count(*) from public.items i where i.business_id=p.id and i.deleted_at is null) item_total,coalesce((select jsonb_agg(to_jsonb(i) order by i.id) from (select id,business_id,title_ro,title_ru,title_en,published,moderation_hidden from public.items where business_id=p.id and deleted_at is null order by id limit 30)i),'[]'::jsonb) items from page p)
 select jsonb_build_object('businesses',coalesce((select jsonb_agg(to_jsonb(r)-'position' order by r.position) from rows r),'[]'::jsonb),'total',(select count(*) from matching),'offset',off,'totals',jsonb_build_object('businesses',(select count(*) from public.businesses),'published',(select count(*) from public.businesses where published and access_status='active'),'suspended',(select count(*) from public.businesses where access_status='suspended'),'items',(select count(*) from public.items where deleted_at is null)),'sms_price_bani',(select sms_price_bani from private.billing_settings where id)) into outdata;
 return outdata;
end$function$;

CREATE OR REPLACE FUNCTION private.account_request_check()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid:=auth.uid(); route text:=regexp_replace(coalesce(current_setting('request.path',true),''),'^/rest/v1',''); consumer_status text;
begin
 if uid is null or auth.role() is distinct from 'authenticated' then return; end if;
 if exists(select from private.account_holds where kind='person' and target=uid)
 or exists(select from private.account_events where kind='person' and action='delete'
   and subject=private.account_hash(uid::text))
 or (not exists(select from auth.users where id=uid)
   and exists(select from private.account_events where kind='consumer' and action='delete'
     and subject=private.account_hash(uid::text))) then
  raise exception 'Account unavailable' using errcode='42501';
 end if;
 if exists(select from private.account_events where kind='person' and action='suspend'
    and subject=private.account_hash(uid::text))
    and not exists(select from auth.sessions where user_id=uid and id::text=auth.jwt()->>'session_id'
     and (not_after is null or not_after>now())) then
   raise exception 'Login expired' using errcode='42501';
 end if;
 -- Allow only the role probe and MFA status before second-factor verification.
 if coalesce(route,'') not in ('/rpc/is_brochure_admin','/rest/v1/rpc/is_brochure_admin','/rpc/admin_mfa_status','/rest/v1/rpc/admin_mfa_status') then
  perform private.admin_mfa_assert();
 end if;
 if route ~ '/rpc/affiliate_(portal|link_report|subid_report|click_count)$'
 and exists(select from private.affiliate_accounts where user_id=uid and status='suspended')
 and not exists(select from private.admin_users where user_id=uid) then
  if exists(select from private.affiliate_accounts a join private.account_holds h
    on h.kind='affiliate_block' and h.target=a.id where a.user_id=uid) then
   raise exception 'Affiliate blocked' using errcode='42501';
  end if;
  raise exception 'Affiliate suspended' using errcode='42501';
 end if;
 -- Restrict only consumer endpoints. Auth, business, affiliate, and public browsing remain available.
 if route ~ '^/(saved_selections|favorites|subscriptions|profiles)$'
   or route ~ '^/rpc/(visitor_inbox(_mark|_preference|_summary)?|(get|save)_visitor_interests|(get|set)_visitor_identity_preference|device_push_preference|record_alert_consent(_v[345])?|notification_click|delete_visitor_account)$' then
  consumer_status:=private.account_role_status('consumer',uid,'active');
  if consumer_status<>'active' then
   raise exception 'Consumer account %',consumer_status using errcode='42501';
  end if;
 end if;
end $function$;

-- Cover direct and embedded table access as well as the consumer RPC checks above.
create function private.consumer_account_allowed() returns boolean
 language sql stable security definer set search_path='' as $$
 select private.account_role_status('consumer',auth.uid(),'active')='active'
$$;
revoke all on function private.consumer_account_allowed() from public,anon,authenticated,service_role;
grant execute on function private.consumer_account_allowed() to authenticated;

create policy consumer_account_access on public.profiles as restrictive to authenticated
 using ((select private.consumer_account_allowed())) with check ((select private.consumer_account_allowed()));
create policy consumer_account_access on public.favorites as restrictive to authenticated
 using ((select private.consumer_account_allowed())) with check ((select private.consumer_account_allowed()));
create policy consumer_account_access on public.saved_selections as restrictive to authenticated
 using ((select private.consumer_account_allowed())) with check ((select private.consumer_account_allowed()));
create policy consumer_account_access on public.subscriptions as restrictive to authenticated
 using ((select private.consumer_account_allowed())) with check ((select private.consumer_account_allowed()));

create function private.business_account_access(p_id uuid) returns text
 language sql stable security definer set search_path='' as $$
 select private.account_role_status('business',b.id,b.access_status)
 from public.businesses b where b.id=p_id and b.owner_id=auth.uid()
$$;
create function public.business_account_access(p_id uuid) returns text
 language sql stable set search_path='' as $$select private.business_account_access(p_id)$$;
revoke all on function private.business_account_access(uuid),public.business_account_access(uuid)
 from public,anon,authenticated,service_role;
grant execute on function private.business_account_access(uuid),public.business_account_access(uuid) to authenticated;

-- Amend only the directory and displayed account status in the existing affiliate RPC.
-- The expected query fragments guard against an incompatible concurrent migration.
do $migration$
declare
 definition text:=pg_get_functiondef('private.affiliate_portal_api(text,uuid,jsonb)'::regprocedure);
 changed text;
begin
 changed:=replace(definition,$old$
  return jsonb_build_object('total',(select count(*) from private.affiliate_accounts),
$old$,$new$
  with matched as materialized (
   select x.*,u.email,private.account_role_status('affiliate',x.id,x.status) effective_status
   from private.affiliate_accounts x left join auth.users u on u.id=x.user_id
   where (coalesce(p_data->>'status','')='' or private.account_role_status('affiliate',x.id,x.status)=p_data->>'status')
    and (trim(coalesce(p_data->>'query',''))='' or strpos(lower(concat_ws(' ',x.display_name,u.email,x.id)),
      left(lower(trim(p_data->>'query')),120))>0)
  )
  select jsonb_build_object('total',(select count(*) from matched),
$new$);
 if changed=definition then raise exception 'Unexpected affiliate directory header'; end if;
 definition:=changed;
 changed:=replace(definition,$old$
    (select x.id,x.display_name,x.status,x.created_at,x.referral_code,
$old$,$new$
    (select x.id,x.display_name,x.effective_status as status,x.created_at,x.referral_code,x.email,
$new$);
 if changed=definition then raise exception 'Unexpected affiliate directory projection'; end if;
 definition:=changed;
 changed:=replace(definition,$old$
     from private.affiliate_accounts x order by x.created_at desc,x.id limit 50 offset offset_value)z));
$old$,$new$
     from matched x order by
      case when p_data->>'order'='name_desc' then lower(x.display_name) end desc,
      case when p_data->>'order'='name' then lower(x.display_name) end,
      x.created_at desc,x.id limit 50 offset offset_value)z)) into result;
  return result;
$new$);
 if changed=definition then raise exception 'Unexpected affiliate directory pagination'; end if;
 definition:=changed;
 changed:=replace(definition,
  $old$'display_name',a.display_name,'status',a.status,'referral_code'$old$,
  $new$'display_name',a.display_name,'status',private.account_role_status('affiliate',a.id,a.status),'referral_code'$new$);
 if changed=definition then raise exception 'Unexpected affiliate detail projection'; end if;
 execute changed;
end
$migration$;

drop function private.account_directory(text,text,int);
commit;
