-- Admin-only bounded profile corrections; authentication and billing fields stay protected.
begin;
set local lock_timeout='4s';
alter table private.account_events drop constraint account_events_action_check;
alter table private.account_events add constraint account_events_action_check check(action in ('suspend','restore','delete','block','edit'));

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
 elsif k='person' then
  select id,coalesce(email,id::text),xmin::text,case when private.account_email_blocked(email) then 'blocked' when banned_until>now() then 'suspended' else 'active' end
    into strict actor_id,label,revision,state from auth.users where id=t and deleted_at is null for update;
  blocked:=private.account_person_block(t);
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
 if k='person' then label:=coalesce(nullif(details->>'name',''),label); end if;
 return jsonb_build_object('details',details,'kind',k,'id',t,'label',label,'owner',actor_id,'status',state,'blocked',blocked,
 'revision',revision,'counts',counts,'preserve_login',k<>'person');
end $$;

create or replace function private.account_directory(k text,query_text text,page_offset int)
 returns jsonb language sql stable set search_path='' as $$
 with all_accounts as (
  select 'business' as kind,b.id,b.name as label,b.access_status as status,u.email
  from public.businesses b join auth.users u on u.id=b.owner_id where k='business'
  union all
  select 'affiliate',a.id,a.display_name,a.status,u.email from private.affiliate_accounts a
   left join auth.users u on u.id=a.user_id where k='affiliate'
  union all
  select 'person',u.id,coalesce(nullif(u.raw_user_meta_data->>'full_name',''),nullif(u.raw_user_meta_data->>'name',''),nullif(p.display_name,''),u.email,u.id::text),
   case when private.account_email_blocked(u.email) then 'blocked' when u.banned_until>now() then 'suspended' else 'active' end,u.email
   from auth.users u left join public.profiles p on p.id=u.id where k='person' and u.deleted_at is null
 ), matches as (
  select * from all_accounts a where query_text='' or
   strpos(lower(concat_ws(' ',a.label,a.email,a.id)),lower(query_text))>0
  order by a.label,a.id limit 21 offset page_offset
 )
 select jsonb_build_object('rows',coalesce((select jsonb_agg(to_jsonb(r)) from (select * from matches limit 20) r),'[]'),
  'more',(select count(*)>20 from matches))
$$;

create or replace function private.account_manage(p_action text,p_data jsonb)
 returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor_id uuid:=private.account_admin(); sid text:=auth.jwt()->>'session_id';
 k text:=p_data->>'kind'; t uuid:=(p_data->>'id')::uuid; r text:=p_data->>'reason';
 off_n int:=greatest(0,least(1000000,coalesce((p_data->>'offset')::int,0)));
 snapshot jsonb; nonce uuid; previous_state text; next_state text; eid uuid;
 online boolean; worker_ok boolean; saved bytea; normalized_email text; fields jsonb; new_name text; new_city text; new_language text;
begin
 select enabled,coalesce(heartbeat>now()-interval '5 minutes',false) into online,worker_ok from private.account_control where singleton;
 if p_action='history' then
  return jsonb_build_object('rows',coalesce((select jsonb_agg(to_jsonb(x)) from (
   select id,kind,action,reason,state,attempts,failure,created_at,completed_at,removed
    from private.account_events order by created_at desc,id limit 21 offset off_n) x),'[]'::jsonb));
 end if;
 if p_action='retry' and online and worker_ok then
  update private.account_events set attempts=0,state='pending',failure=null,due=now(),lease=null
   where id=t and state='failed' and action='delete' and kind='business';
  if not found then raise exception 'Not ready to retry'; end if;
  return jsonb_build_object('state','pending');
 end if;
 if k is null or k not in ('business','affiliate','person') then raise exception 'Invalid scope'; end if;
 if p_action='list' then
  return private.account_directory(k,left(trim(coalesce(p_data->>'query','')),100),off_n)
    ||jsonb_build_object('enabled',online,'worker',worker_ok,'email_blocking',true);
 end if;
 if t is null or p_action is null or p_action not in ('preview','suspend','restore','delete','block','edit') then raise exception 'Invalid request'; end if;
 -- Coordinate with the push worker's batch lease before taking a target lock.
 if p_action<>'preview' then
  perform 1 from private.notification_worker_control where id for update;
 end if;
 snapshot:=private.account_plan(k,t);
 previous_state:=snapshot->>'status';
 if p_action='preview' then
  delete from private.account_reviews where expires_at<=now();
  insert into private.account_reviews(actor,session_id,kind,target,digest,expires_at)
   values(actor_id,sid,k,t,private.account_hash(snapshot::text),now()+interval '5 minutes')
   on conflict(actor) do update set session_id=excluded.session_id,token=excluded.token,kind=k,
    target=t,digest=excluded.digest,expires_at=excluded.expires_at returning token into nonce;
  return (snapshot-'revision'-'owner')||jsonb_build_object('token',nonce,'challenge','DELETE '||right(t::text,8),'enabled',online,'worker',worker_ok,
   'can_restore',previous_state<>'blocked' and (k<>'person' or exists(select from private.account_holds where kind=k and target=t)),
   'can_block',k='person' and t<>actor_id and previous_state<>'blocked' and coalesce(snapshot->>'blocked','') not in ('administrator','shared_login') and exists(select from auth.users where id=t and nullif(btrim(email),'') is not null),
   'block_challenge','BLOCK '||right(t::text,8),'can_edit',coalesce(online,false) and not (k='person' and (t=actor_id or coalesce(snapshot->>'blocked','')='administrator')) and not coalesce((snapshot->'details'->>'draft_conflict')::boolean,false));
 end if;
 if p_action='edit' then r:='other'; end if;
 if not coalesce(online,false) or r is null or r not in ('request','duplicate','policy','testing','other') then raise exception 'Operation unavailable'; end if;
 delete from private.account_reviews where actor=actor_id and session_id=sid and kind=k and target=t
   and token=(p_data->>'token')::uuid and expires_at>clock_timestamp() returning digest into saved;
 if saved is distinct from private.account_hash(snapshot::text) then raise exception 'Review expired or changed'; end if;
 if p_action='edit' then
  if k='person' and (t=actor_id or snapshot->>'blocked'='administrator') then raise exception 'Protected identity' using errcode='42501'; end if;
  fields:=p_data->'fields';
  if jsonb_typeof(fields) is distinct from 'object' or not (fields ? 'name') then raise exception 'Invalid profile fields'; end if;
  new_name:=btrim(fields->>'name');
  if nullif(new_name,'') is null or char_length(new_name)>(case when k='business' then 100 else 120 end) or jsonb_typeof(fields->'name')<>'string' then raise exception 'Invalid name'; end if;
  if k='person' then
   if fields-array['name','language']<>'{}'::jsonb or jsonb_typeof(fields->'language') is distinct from 'string' then raise exception 'Invalid profile fields'; end if;
   new_language:=fields->>'language';
   if new_language not in ('ro','ru','en') then raise exception 'Invalid language'; end if;
   update auth.users set raw_user_meta_data=coalesce(raw_user_meta_data,'{}'::jsonb)||jsonb_build_object('full_name',new_name,'language',new_language) where id=t;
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
  insert into private.account_events(actor,kind,subject,action,reason) values(actor_id,k,private.account_hash(t::text),'edit','other');
  return jsonb_build_object('state','complete','status',previous_state);
 end if;
 if k='person' and (t=actor_id or snapshot->>'blocked' in ('administrator','shared_login')) then
   raise exception 'Protected identity' using errcode='42501';
 end if;
 if p_action='block' then
  if k<>'person' or previous_state='blocked' or p_data->>'confirmation' is distinct from ('BLOCK '||right(t::text,8)) then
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
  insert into private.account_events(actor,kind,subject,action,reason)
   values(actor_id,k,private.account_hash(t::text),'block',r);
  return jsonb_build_object('state','complete','status','blocked');
 end if;
 if previous_state='blocked' and p_action<>'delete' then raise exception 'Permanent email block' using errcode='42501'; end if;
 if p_action='delete' then
  if snapshot->>'blocked' is not null or (k='business' and not worker_ok)
   or p_data->>'confirmation' is distinct from ('DELETE '||right(t::text,8)) then raise exception 'Deletion blocked'; end if;
  insert into private.account_events(actor,kind,subject,action,reason)
   values(actor_id,k,private.account_hash(t::text),p_action,r) returning id into eid;
  if k='business' then
   perform private.account_erase_business(t,eid);
   update private.account_events set state='pending',due=now()+interval '30 seconds',completed_at=null where id=eid;
  elsif k='affiliate' then perform private.account_erase_affiliate(t,eid);
  else perform private.account_erase_person(t,eid); end if;
  delete from private.account_holds where kind=k and target=t;
  delete from private.account_reviews where kind=k and target=t;
  return jsonb_build_object('state',case when k='business' then 'pending' else 'complete' end,'event',eid);
 end if;
 if p_action='suspend' then
  if previous_state='suspended' then raise exception 'Already suspended'; end if;
  insert into private.account_holds values(k,t,previous_state);
  next_state:='suspended';
 else
  if previous_state<>'suspended' then raise exception 'Account is not suspended'; end if;
  delete from private.account_holds where kind=k and target=t returning previous into next_state;
  if not found and k='person' then raise exception 'External ban'; end if;
  -- Approval is a separate affiliate operation. Never approve by restoring a legacy hold.
  next_state:=coalesce(next_state,case when k='affiliate' then 'pending' else 'active' end);
 end if;
 if k='business' then
  update public.businesses set access_status=next_state where id=t;
 elsif k='affiliate' then
  update private.affiliate_accounts set status=next_state where id=t;
 else
  if p_action='suspend' then
   update auth.users set banned_until='9999-12-31 00:00:00+00' where id=t;
   delete from auth.sessions where user_id=t;
  else
   update auth.users set banned_until=null where id=t and banned_until='9999-12-31 00:00:00+00';
   if not found then raise exception 'Ban changed outside this service'; end if;
  end if;
 end if;
 insert into private.account_events(actor,kind,subject,action,reason) values(actor_id,k,private.account_hash(t::text),p_action,r);
 return jsonb_build_object('state','complete','status',next_state);
end $$;
commit;
