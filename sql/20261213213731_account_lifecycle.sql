-- Reviewed, manual migration after admin_affiliate_indicator. No jobs are scheduled here.
-- Deploy the worker and activate separately. No external calls inside a deletion transaction.
begin;
set local lock_timeout='4s';
create table private.account_control (
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false,
 heartbeat timestamptz
);
insert into private.account_control default values;
create table private.account_holds (
 kind text not null, target uuid not null, previous text not null,
 primary key(kind,target)
);
create table private.account_reviews (
 actor uuid primary key, session_id text not null, token uuid not null default gen_random_uuid(),
 kind text not null, target uuid not null, digest bytea not null, expires_at timestamptz not null
);
-- No customer name, email, file path, token or free-form notes in history.
create table private.account_events (
 id uuid primary key default gen_random_uuid(),
 actor uuid, kind text not null check(kind in ('business','affiliate','person')),
 subject bytea not null, action text not null check(action in ('suspend','restore','delete')),
 reason text not null, created_at timestamptz not null default now(),
 state text not null default 'complete' check(state in ('pending','working','failed','complete')),
 attempts int not null default 0, due timestamptz default now(), lease uuid,
 completed_at timestamptz default now(), failure text, removed int not null default 0,
 check(action='delete' or state='complete')
);
create unique index account_deleted_once on private.account_events(kind,subject) where action='delete';
create index account_pending on private.account_events(due) where state in ('pending','working');
create index account_previous_holds on private.account_events(subject) where kind='person' and action='suspend';
create index account_recent on private.account_events(created_at desc);
-- Temporary cleanup scope. Removed only after verification.
create table private.account_cleanup (
 event_id uuid primary key references private.account_events on delete restrict,
 business_id uuid unique not null, owner_id uuid not null
);
-- Minimized, restricted financial evidence. Never exposed through the admin API.
create table private.account_evidence (
 event_id uuid not null references private.account_events on delete restrict,
 category text not null, facts jsonb not null, recorded_at timestamptz not null default now()
);
create index account_evidence_event on private.account_evidence(event_id);
create table private.retired_references (
 kind text not null, digest bytea not null, primary key(kind,digest)
);
do $$
declare t text;
begin
 foreach t in array array['account_control','account_holds','account_reviews','account_events',
 'account_cleanup','account_evidence','retired_references'] loop
  execute format('alter table private.%I enable row level security',t);
  execute format('revoke all on private.%I from public,anon,authenticated,service_role',t);
 end loop;
end $$;

create function private.account_hash(p_value text) returns bytea
 language sql immutable strict set search_path='' as $$
 select pg_catalog.sha256(pg_catalog.convert_to(p_value,'UTF8'))
$$;

-- Serialize cross-role signup against a concurrent personal account operation.
-- Affiliate user_id and text-based selections have no FK in the original schema.
create function private.account_guard() returns trigger
 language plpgsql security definer set search_path='' as $$
declare uid uuid; k text; key_text text;
begin
 if tg_table_name='affiliate_referral_codes' then
  if exists(select from private.retired_references where kind='code'
    and digest=private.account_hash(new.code)) then raise exception 'Retired referral code'; end if;
  return new;
 elsif tg_table_name='saved_selections' then
  key_text:=split_part(new.target_key,'/',1);
  perform 1 from public.businesses where slug=key_text for key share;
  if not found and exists(select from private.retired_references where kind='slug'
      and digest=private.account_hash(key_text)) then raise exception 'Retired selection'; end if;
  return new;
 elsif tg_table_name='affiliate_payouts' then
  if exists(select from private.retired_references where kind='payment'
    and digest=private.account_hash(new.payment_reference)) then raise exception 'Retired payment reference'; end if;
  return new;
 elsif tg_table_name='businesses' then
  uid:=new.owner_id; k:='business';
 elsif tg_table_name='affiliate_accounts' then
  uid:=new.user_id; k:='affiliate';
 else
  uid:=new.user_id;
 end if;
 perform 1 from auth.users where id=uid for key share;
 if not found or exists(select from private.account_holds where target=uid and kind='person') then
  raise exception 'Login unavailable' using errcode='42501';
 end if;
 if k is not null and exists(select from private.account_events where kind=k and action='delete'
  and subject=private.account_hash(to_jsonb(new)->>'id')) then raise exception 'Retired identifier'; end if;
 return new;
end $$;
create trigger account_guard_business before insert or update of owner_id,id on public.businesses
 for each row execute function private.account_guard();
create trigger account_guard_affiliate before insert or update of user_id,id on private.affiliate_accounts
 for each row execute function private.account_guard();
create trigger account_guard_admin before insert or update of user_id on private.admin_users
 for each row execute function private.account_guard();
create trigger account_guard_claim before insert or update of user_id on private.affiliate_signup_claims
 for each row execute function private.account_guard();
create trigger account_guard_selection before insert or update of target_key on public.saved_selections
 for each row execute function private.account_guard();
create trigger account_guard_code before insert or update of code on private.affiliate_referral_codes
 for each row execute function private.account_guard();
create trigger account_guard_payment before insert on private.affiliate_payouts
 for each row execute function private.account_guard();

-- Honor legacy status controls, but never let one restore override another suspension.
create function private.account_status_change() returns trigger
 language plpgsql security definer set search_path='' as $$
declare k text:=case when tg_table_name='businesses' then 'business' else 'affiliate' end;
begin
 if (to_jsonb(new)->>tg_argv[0])='suspended' and (to_jsonb(old)->>tg_argv[0])<>'suspended' then
  insert into private.account_holds(kind,target,previous) values(k,new.id,to_jsonb(old)->>tg_argv[0])
   on conflict do nothing;
 elsif (to_jsonb(new)->>tg_argv[0]) is distinct from 'suspended' then
  delete from private.account_holds where kind=k and target=new.id;
 end if;
 return new;
end $$;
create trigger account_business_status after update of access_status on public.businesses
 for each row execute function private.account_status_change('access_status');
create trigger account_affiliate_status after update of status on private.affiliate_accounts
 for each row execute function private.account_status_change('status');

-- PostgREST pre-request checks apply to stale access tokens as well as new requests.
-- Only the separately reviewed activation script installs this hook.
create function private.account_request_check() returns void
 language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); route text:=current_setting('request.path',true);
begin
 if uid is null or auth.role() is distinct from 'authenticated' then return; end if;
 if exists(select from private.account_holds where kind='person' and target=uid)
 or exists(select from private.account_events where kind='person' and action='delete'
   and subject=private.account_hash(uid::text)) then
  raise exception 'Account unavailable' using errcode='42501';
 end if;
 if exists(select from private.account_events where kind='person' and action='suspend'
    and subject=private.account_hash(uid::text))
    and not exists(select from auth.sessions where user_id=uid and id::text=auth.jwt()->>'session_id'
     and (not_after is null or not_after>now())) then
   raise exception 'Login expired' using errcode='42501';
 end if;
 if route ~ '/rpc/affiliate_(portal|link_report|subid_report|click_count)$'
 and exists(select from private.affiliate_accounts where user_id=uid and status='suspended')
 and not exists(select from private.admin_users where user_id=uid) then
  raise exception 'Affiliate suspended' using errcode='42501';
 end if;
end $$;

-- All account mutations and previews require a current administrator session.
create function private.account_admin() returns uuid language plpgsql set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 if uid is null or not exists(select from auth.sessions s join private.admin_users a on a.user_id=s.user_id
  where s.user_id=uid and s.id::text=auth.jwt()->>'session_id' and (s.not_after is null or s.not_after>now())
  for share of a,s) then raise exception 'Active administrator session required' using errcode='42501'; end if;
 return uid;
end $$;

-- Never trust a client-supplied prefix. The object id, owner and both path components must agree.
create function private.account_media_matches(p_name text,p_owner text,p_owner_id uuid,p_bid uuid)
 returns boolean language sql immutable set search_path='' as $$
 select coalesce(p_owner=p_owner_id::text and split_part(p_name,'/',1)=p_owner_id::text
  and split_part(p_name,'/',2)=p_bid::text
  and p_name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|gif|mp4|webm)$',false)
$$;
create function private.account_shared_media(p_bid uuid,p_owner uuid)
 returns boolean language sql stable set search_path='' as $$
 with needle as (select '/'||p_owner::text||'/'||p_bid::text||'/' as token)
 select exists(select from public.businesses b,needle where b.id<>p_bid and strpos(to_jsonb(b)::text,token)>0)
 or exists(select from public.items i,needle where i.business_id<>p_bid and strpos(to_jsonb(i)::text,token)>0)
 or exists(select from public.brosura_workspace_drafts d,needle where d.business_id<>p_bid and strpos(to_jsonb(d)::text,token)>0)
 or exists(select from public.brochure_design_drafts d,needle where d.business_id<>p_bid and strpos(to_jsonb(d)::text,token)>0)
$$;

-- A standalone login is removable only after every independent role has been resolved.
create function private.account_person_block(p_id uuid) returns text language sql stable set search_path='' as $$
 select case
 when exists(select from private.admin_users where user_id=p_id) then 'administrator'
 when exists(select from public.businesses where owner_id=p_id) or exists(select from private.affiliate_accounts where user_id=p_id) then 'shared_login'
 when exists(select from storage.objects where owner_id=p_id::text or owner=p_id)
   or exists(select from private.account_cleanup where owner_id=p_id) then 'files'
 when exists(select from private.sms_jobs where user_id=p_id and status='sending')
  or exists(select from private.device_push_jobs j join private.device_push_subscriptions d on d.id=j.subscription_id
   where d.user_id=p_id and j.status='claimed' and (j.claimed_at is null or j.claimed_at>now()-interval '3 minutes')) then 'in_flight'
 end
$$;


create function private.account_plan(k text,t uuid) returns jsonb
 language plpgsql set search_path='' as $$
declare revision text; actor_id uuid; label text; state text; blocked text; s text; counts jsonb;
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
  select id,coalesce(email,id::text),xmin::text,case when banned_until>now() then 'suspended' else 'active' end
    into strict actor_id,label,revision,state from auth.users where id=t and deleted_at is null for update;
  blocked:=private.account_person_block(t);
  counts:=jsonb_build_object(
   'selections',(select count(*) from public.saved_selections where user_id=t),
   'subscriptions',(select count(*) from public.subscriptions where user_id=t),
   'devices',(select count(*) from private.device_push_subscriptions where user_id=t),
   'sessions',(select count(*) from auth.sessions where user_id=t));
 else raise exception 'Unknown account type'; end if;
 return jsonb_build_object('kind',k,'id',t,'label',label,'owner',actor_id,'status',state,'blocked',blocked,
 'revision',revision,'counts',counts,'preserve_login',k<>'person');
end $$;

create function private.account_erase_person(t uuid,eid uuid) returns void language plpgsql set search_path='' as $$
begin
 perform 1 from auth.users where id=t for update;
 if not found or private.account_person_block(t) is not null then
  raise exception 'Separate deletion procedure required' using errcode='42501';
 end if;
 insert into private.account_evidence(event_id,category,facts)
 select eid,'sms',jsonb_build_object('cost',cost_mdl,'segments',segments,'sent',sent_at,'status',status)
 from private.sms_jobs where user_id=t and status in ('delivered','failed');
 delete from private.sms_jobs where user_id=t;
 delete from private.affiliate_signup_claims where user_id=t;
 -- Retire consumed clicks rather than making them claimable again.
 delete from private.affiliate_clicks where claimed_by=t and not exists
   (select from private.affiliate_signup_claims s where s.token=affiliate_clicks.token);
 update private.access_audit set actor_id=null where actor_id=t;
 update private.billing_audit set actor=null where actor=t;
 update private.affiliate_audit set actor=null,details='{}' where actor=t;
 update private.sms_credit_ledger set actor=null where actor=t;
 update private.notification_recipient_queue set cursor_user=default where cursor_user=t and completed_at is not null;
 delete from private.account_holds where kind='person' and target=t;
 delete from private.account_reviews where actor=t or (kind='person' and target=t);
 delete from auth.users where id=t;
 if not found or exists(select from public.profiles where id=t)
  or exists(select from private.affiliate_signup_claims where user_id=t)
  or exists(select from public.saved_selections where user_id=t)
  or exists(select from auth.sessions where user_id=t)
  or exists(select from private.device_push_subscriptions where user_id=t)
  or exists(select from private.affiliate_clicks where claimed_by=t) then raise exception 'Login verification failed'; end if;
end $$;

-- Keep the existing boolean self-service contract, including its session and owner checks.
create or replace function private.delete_visitor_account() returns boolean
 language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); eid uuid;
begin
 if uid is null or not exists(select from auth.sessions s where s.user_id=uid and s.id::text=auth.jwt()->>'session_id'
   and (s.not_after is null or s.not_after>now())) or exists(select from private.account_holds where kind='person' and target=uid)
   then raise exception 'Active session required' using errcode='42501'; end if;
 insert into private.account_events(kind,subject,action,reason) values ('person',private.account_hash(uid::text),'delete','self') returning id into eid;
 perform private.account_erase_person(uid,eid);
 return true;
end $$;

create function private.account_erase_affiliate(t uuid,eid uuid) returns void language plpgsql set search_path='' as $$
begin
 -- All outstanding money and pending requests are blockers in account_plan.
 insert into private.account_evidence(event_id,category,facts)
 select eid,'commission',jsonb_build_object('receipt',receipt_id,'amount',amount_bani,'date',created_at)
   from private.affiliate_commissions where affiliate_id=t
 union all select eid,'adjustment',jsonb_build_object('receipt',receipt_id,'amount',amount_bani,'date',created_at)
   from private.affiliate_adjustments where affiliate_id=t
 union all select eid,'payout',jsonb_build_object('reference',payment_reference,'amount',amount_bani,'date',paid_at)
   from private.affiliate_payouts where affiliate_id=t;
 insert into private.retired_references(kind,digest)
 select 'payment',private.account_hash(payment_reference) from private.affiliate_payouts where affiliate_id=t;
 insert into private.retired_references(kind,digest)
 select 'code',private.account_hash(code) from private.affiliate_referral_codes where affiliate_id=t;
 -- Clear only metadata that points to a consumed token for this affiliate.
 update auth.users u set raw_user_meta_data=raw_user_meta_data-'affiliate_token'
  from private.affiliate_signup_claims c where c.affiliate_id=t and u.id=c.user_id
   and u.raw_user_meta_data->>'affiliate_token'=c.token::text;
 delete from private.affiliate_payout_requests where affiliate_id=t;
 delete from private.affiliate_payouts where affiliate_id=t;
 delete from private.affiliate_adjustments where affiliate_id=t;
 delete from private.affiliate_commissions where affiliate_id=t;
 delete from private.affiliate_signup_claims where affiliate_id=t;
 delete from private.affiliate_referrals where affiliate_id=t;
 delete from private.affiliate_clicks where affiliate_id=t;
 delete from private.affiliate_referral_codes where affiliate_id=t;
 delete from private.affiliate_terms where affiliate_id=t;
 update private.affiliate_audit set details='{}' where details->>'affiliate_id'=t::text;
 delete from private.affiliate_accounts where id=t;
 if not found or exists(select from private.affiliate_referrals where affiliate_id=t)
  or exists(select from private.affiliate_clicks where affiliate_id=t)
  or exists(select from private.affiliate_signup_claims where affiliate_id=t) then raise exception 'Affiliate verification failed'; end if;
end $$;

create function private.account_erase_business(t uuid,eid uuid) returns void language plpgsql set search_path='' as $$
declare s text; uid uuid; retained uuid:=gen_random_uuid();
begin
 select slug,owner_id into strict s,uid from public.businesses where id=t for update;
 insert into private.account_cleanup(event_id,business_id,owner_id) values(eid,t,uid);
 insert into private.retired_references values ('slug',private.account_hash(s)) on conflict do nothing;
 -- The history side of a commission belongs to the affiliate. Preserve payment-key
 -- uniqueness, totals and reversals but sever the customer's identifier.
 update private.affiliate_subscription_receipts set business_id=retained where business_id=t;
 update private.affiliate_audit set details=details-'business_id' where details->>'business_id'=t::text;
 delete from private.affiliate_referrals where business_id=t;
 update auth.users u set raw_user_meta_data=raw_user_meta_data-'affiliate_token'
  from private.affiliate_signup_claims c where c.business_id=t and u.id=c.user_id
   and u.raw_user_meta_data->>'affiliate_token'=c.token::text;
 update auth.users u set raw_user_meta_data=raw_user_meta_data-'business_name'
  where u.id=uid and u.raw_user_meta_data->>'business_name'=(select name from public.businesses where id=t)
   and not exists(select from public.businesses where owner_id=uid and id<>t);
 with removed as (delete from private.affiliate_signup_claims where business_id=t returning token)
 delete from private.affiliate_clicks c using removed r where c.token=r.token;
 insert into private.account_evidence(event_id,category,facts)
 select eid,'billing',jsonb_build_object('amount',amount_mdl,'invoice',invoice_reference,'date',paid_at)
   from private.billing_notes where business_id=t
 union all select eid,'billing_event',jsonb_build_object('action',action,'date',created_at)
   from private.billing_audit where business_id=t
 union all select eid,'access',jsonb_build_object('from',old_status,'to',new_status,'date',created_at)
   from private.access_audit where business_id=t
 union all select eid,'provider',jsonb_build_object('provider',provider,'id',event_id,'event',event_type,'date',occurred_at)
   from private.billing_provider_events where business_id=t
 union all select eid,'sms_ledger',jsonb_build_object('change',delta_bani,'balance',balance_after_bani,'kind',kind,'date',created_at)
   from private.sms_credit_ledger where business_id=t;
 delete from private.billing_notes where business_id=t;
 delete from private.access_audit where business_id=t;
 delete from private.sms_jobs j using public.campaigns c where j.campaign_id=c.id and c.business_id=t;
 update private.notification_worker_control w set campaign_id=null,lease=null,lease_until=null
  from private.notification_campaigns n where n.business_id=t and w.campaign_id=n.id;
 -- Match canonical slug segments exactly, never partial names or an owner's other brochures.
 delete from public.saved_selections where split_part(target_key,'/',1)=s;
 delete from public.businesses where id=t and owner_id=uid;
 if not found or exists(select from public.items where business_id=t)
  or exists(select from public.saved_selections where split_part(target_key,'/',1)=s)
  or exists(select from private.notification_campaigns where business_id=t)
  or exists(select from private.affiliate_referrals where business_id=t)
  or exists(select from private.affiliate_subscription_receipts where business_id=t)
  or exists(select from private.affiliate_signup_claims where business_id=t)
  or exists(select from private.brochure_url_registry where business_id=t)
  or exists(select from public.brosura_workspace_drafts where business_id=t)
  or not exists(select from auth.users where id=uid) then raise exception 'Business verification failed'; end if;
end $$;


-- SQL changes are atomic, including enqueue. Retry only outside the transaction.
create function private.account_directory(k text,query_text text,page_offset int)
 returns jsonb language sql stable set search_path='' as $$
 with all_accounts as (
  select 'business' as kind,b.id,b.name as label,b.access_status as status,u.email
  from public.businesses b join auth.users u on u.id=b.owner_id where k='business'
  union all
  select 'affiliate',a.id,a.display_name,a.status,u.email from private.affiliate_accounts a
   left join auth.users u on u.id=a.user_id where k='affiliate'
  union all
  select 'person',u.id,coalesce(nullif(p.display_name,''),u.email,u.id::text),
   case when u.banned_until>now() then 'suspended' else 'active' end,u.email
   from auth.users u left join public.profiles p on p.id=u.id where k='person' and u.deleted_at is null
 ), matches as (
  select * from all_accounts a where query_text='' or
   strpos(lower(concat_ws(' ',a.label,a.email,a.id)),lower(query_text))>0
  order by a.label,a.id limit 21 offset page_offset
 )
 select jsonb_build_object('rows',coalesce((select jsonb_agg(to_jsonb(r)) from (select * from matches limit 20) r),'[]'),
  'more',(select count(*)>20 from matches))
$$;
create function private.account_manage(p_action text,p_data jsonb)
 returns jsonb language plpgsql security definer set search_path='' as $$
declare
 actor_id uuid:=private.account_admin(); sid text:=auth.jwt()->>'session_id';
 k text:=p_data->>'kind'; t uuid:=(p_data->>'id')::uuid; r text:=p_data->>'reason';
 off_n int:=greatest(0,least(1000000,coalesce((p_data->>'offset')::int,0)));
 snapshot jsonb; nonce uuid; previous_state text; next_state text; eid uuid;
 online boolean; worker_ok boolean; saved bytea;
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
    ||jsonb_build_object('enabled',online,'worker',worker_ok);
 end if;
 if t is null or p_action is null or p_action not in ('preview','suspend','restore','delete') then raise exception 'Invalid request'; end if;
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
   'can_restore',k<>'person' or exists(select from private.account_holds where kind=k and target=t));
 end if;
 if not coalesce(online,false) or r is null or r not in ('request','duplicate','policy','testing','other') then raise exception 'Operation unavailable'; end if;
 delete from private.account_reviews where actor=actor_id and session_id=sid and kind=k and target=t
   and token=(p_data->>'token')::uuid and expires_at>clock_timestamp() returning digest into saved;
 if saved is distinct from private.account_hash(snapshot::text) then raise exception 'Review expired or changed'; end if;
 if k='person' and (t=actor_id or snapshot->>'blocked' in ('administrator','shared_login')) then
   raise exception 'Protected identity' using errcode='42501';
 end if;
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
create function public.admin_accounts(p_action text,p_data jsonb default '{}') returns jsonb
 language sql security invoker set search_path='' as $$select private.account_manage(p_action,p_data)$$;


-- Bounded, fenced outbox. Storage is authoritative on retry, including lost responses.
create function private.account_worker(p_action text,p_data jsonb)
 returns jsonb language plpgsql security definer set search_path='' as $$
declare
 j private.account_events%rowtype; c private.account_cleanup%rowtype;
 paths jsonb; remaining int; problem text;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Worker only' using errcode='42501'; end if;
 update private.account_control set heartbeat=now() where singleton and enabled;
 if not found then return '{}'::jsonb; end if;
 delete from private.account_reviews where expires_at<=now();
 if p_action='take' then
  select * into j from private.account_events where state in ('pending','working') and due<=now()
   order by due,id limit 1 for update skip locked;
  if not found then return '{}'::jsonb; end if;
 elsif p_action in ('ack','fail') then
  select * into j from private.account_events where id=(p_data->>'id')::uuid
   and state='working' and lease=(p_data->>'lease')::uuid and due>now() for update;
  if not found then raise exception 'Stale lease'; end if;
 else raise exception 'Invalid worker operation'; end if;
 select * into strict c from private.account_cleanup where event_id=j.id;
 if exists(select from public.businesses where id=c.business_id)
   or exists(select from public.items where business_id=c.business_id)
   or exists(select from private.notification_campaigns where business_id=c.business_id)
   or exists(select from private.affiliate_referrals where business_id=c.business_id) then
  problem:='verification';
 elsif exists(select from storage.objects o where o.bucket_id='brochure-images' and split_part(o.name,'/',2)=c.business_id::text
    and not private.account_media_matches(o.name,o.owner_id,c.owner_id,c.business_id))
   or private.account_shared_media(c.business_id,c.owner_id) then problem:='media_conflict';
 end if;
 select count(*) into remaining from storage.objects o
  where o.bucket_id='brochure-images' and split_part(o.name,'/',2)=c.business_id::text;
 if problem is null and remaining=0 then
  update private.account_events set state='complete',lease=null,due=null,completed_at=now(),failure=null,
   removed=greatest(removed,coalesce((p_data->>'total')::int,0)) where id=j.id;
  delete from private.account_cleanup where event_id=j.id;
  return jsonb_build_object('state','complete');
 end if;
 if problem is null and p_action='take' and j.attempts<8 then
  select jsonb_agg(x.name) into paths from (select o.name from storage.objects o
    where o.bucket_id='brochure-images' and split_part(o.name,'/',2)=c.business_id::text
    and private.account_media_matches(o.name,o.owner_id,c.owner_id,c.business_id)
    order by o.name limit 100) x;
  update private.account_events set lease=gen_random_uuid(),attempts=attempts+1,
    state='working',due=now()+interval '2 minutes' where id=j.id returning * into j;
  return jsonb_build_object('id',j.id,'lease',j.lease,'business',c.business_id,'owner',c.owner_id,
   'paths',paths,'before',remaining,'total',j.removed+remaining);
 end if;
 if problem is null and p_action='ack' and remaining<(p_data->>'before')::int then
  update private.account_events set state='pending',due=now(),attempts=0,failure=null,lease=null,
   removed=removed+(p_data->>'before')::int-remaining where id=j.id;
 else
  update private.account_events set
   state=case when attempts>=8 or problem is not null then 'failed' else 'pending' end,
   due=now()+make_interval(secs=>least(3600,30*power(2,attempts)::int)),lease=null,
   failure=coalesce(problem,'storage') where id=j.id;
 end if;
 return jsonb_build_object('state',(select state from private.account_events where id=j.id));
end $$;
create function public.account_cleanup_worker(p_action text,p_data jsonb default '{}') returns jsonb
 language sql security invoker set search_path='' as $$select private.account_worker(p_action,p_data)$$;

do $$
declare f regprocedure;
begin
 for f in select oid::regprocedure from pg_proc where pronamespace='private'::regnamespace and proname in
 ('account_hash','account_guard','account_status_change','account_request_check','account_admin',
 'account_media_matches','account_shared_media','account_person_block','account_plan','account_erase_person',
 'account_erase_affiliate','account_erase_business','account_directory','account_manage','account_worker','delete_visitor_account')
 loop execute format('revoke all on function %s from public,anon,authenticated,service_role',f); end loop;
end $$;
revoke all on function public.admin_accounts(text,jsonb),public.account_cleanup_worker(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function private.account_request_check() to authenticated,anon,service_role;
grant execute on function private.delete_visitor_account(),private.account_manage(text,jsonb),public.admin_accounts(text,jsonb) to authenticated;
grant execute on function private.account_worker(text,jsonb),public.account_cleanup_worker(text,jsonb) to service_role;
commit;
