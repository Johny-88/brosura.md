-- Retain minimal referral history under a new random identifier. No former owner, slug, contact, or brochure data.
create table private.affiliate_referral_history (
 id uuid primary key,
 affiliate_id uuid not null references private.affiliate_accounts(id) on delete cascade,
 business_name text not null,
 attributed_at timestamptz not null,
 registered_at timestamptz not null,
 tracking_clicked_at timestamptz,
 referral_code text,
 subid1 text,
 subid2 text,
 deleted_at timestamptz not null,
 deletion_reason text
);
alter table private.affiliate_referral_history enable row level security;
revoke all on private.affiliate_referral_history from public,anon,authenticated;
create index affiliate_referral_history_affiliate_idx on private.affiliate_referral_history(affiliate_id,attributed_at desc);
create view private.affiliate_reporting_referrals with (security_invoker=true) as
 select r.business_id,r.affiliate_id,r.attributed_at,r.trial_ends_at,r.subid1,r.subid2,r.tracking_clicked_at,r.referral_code,
 b.name business_name,b.created_at registered_at,b.access_status,false archived,null::timestamptz deleted_at,null::text deletion_reason
 from private.affiliate_referrals r join public.businesses b on b.id=r.business_id
 union all
 select h.id,h.affiliate_id,h.attributed_at,null::timestamptz,h.subid1,h.subid2,h.tracking_clicked_at,h.referral_code,
 h.business_name,h.registered_at,'deleted'::text,true,h.deleted_at,h.deletion_reason
 from private.affiliate_referral_history h;
revoke all on private.affiliate_reporting_referrals from public,anon,authenticated;

CREATE OR REPLACE FUNCTION private.account_erase_business(t uuid, eid uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare s text; uid uuid; retained uuid:=gen_random_uuid();
begin
 select slug,owner_id into strict s,uid from public.businesses where id=t for update;
 insert into private.account_cleanup(event_id,business_id,owner_id) values(eid,t,uid);
 insert into private.retired_references values ('slug',private.account_hash(s)) on conflict do nothing;
 -- The history side of a commission belongs to the affiliate. Preserve payment-key
 -- uniqueness, totals and reversals but sever the customer's identifier.
 insert into private.affiliate_referral_history(id,affiliate_id,business_name,attributed_at,registered_at,tracking_clicked_at,referral_code,subid1,subid2,deleted_at,deletion_reason)
 select retained,r.affiliate_id,b.name,r.attributed_at,b.created_at,r.tracking_clicked_at,r.referral_code,r.subid1,r.subid2,coalesce(e.created_at,now()),e.reason
 from private.affiliate_referrals r join public.businesses b on b.id=r.business_id
 left join private.account_events e on e.id=eid where r.business_id=t;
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
end $function$;

CREATE OR REPLACE FUNCTION private.affiliate_link_report_api(p_id uuid, p_from date, p_to date, p_offset integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); a uuid; start_at timestamptz; end_at timestamptz; page_offset integer;
begin
 if u is null then raise exception 'Authentication required' using errcode='42501';end if;
 if p_id is null then select id into a from private.affiliate_accounts where user_id=u;
 elsif exists(select 1 from private.admin_users where user_id=u) then a:=p_id;
 else raise exception 'Admin required' using errcode='42501';end if;
 if a is null then return jsonb_build_object('total',0,'rows','[]'::jsonb,'totals',jsonb_build_object('clicks',0,'registrations',0,'converted',0,'commission_bani',0));end if;
 if p_from is not null and p_to is not null and p_from>p_to then raise exception 'Invalid date range';end if;
 start_at:=p_from::timestamp at time zone 'Europe/Chisinau';
 end_at:=(p_to+1)::timestamp at time zone 'Europe/Chisinau';
 page_offset:=greatest(0,least(1000000,coalesce(p_offset,0)));
 return (with
 click_groups as (
 select referral_code,subid1,subid2,count(*) clicks from private.affiliate_clicks
 where affiliate_id=a and (start_at is null or clicked_at>=start_at) and (end_at is null or clicked_at<end_at)
 group by referral_code,subid1,subid2),
 cohort as (
 select r.business_id,r.referral_code,r.subid1,r.subid2 from private.affiliate_reporting_referrals r
 where r.affiliate_id=a and (start_at is null or coalesce(r.tracking_clicked_at,r.attributed_at)>=start_at)
 and (end_at is null or coalesce(r.tracking_clicked_at,r.attributed_at)<end_at)),
 outcomes as (
 select r.business_id,count(s.id) paid_months,
 coalesce(sum(c.amount_bani),0)+coalesce(sum(adj.amount_bani),0) net_bani
 from cohort r left join private.affiliate_subscription_receipts s on s.business_id=r.business_id
 left join private.affiliate_commissions c on c.receipt_id=s.id and c.affiliate_id=a
 left join private.affiliate_adjustments adj on adj.receipt_id=c.receipt_id and adj.affiliate_id=a
 group by r.business_id),
 referral_groups as (
 select r.referral_code,r.subid1,r.subid2,count(*) registrations,count(*) filter(where o.paid_months>0) converted,coalesce(sum(o.net_bani),0) commission_bani
 from cohort r join outcomes o on o.business_id=r.business_id group by r.referral_code,r.subid1,r.subid2),
 combined as (
 select referral_code,subid1,subid2,sum(clicks)::bigint clicks,sum(registrations)::bigint registrations,sum(converted)::bigint converted,sum(commission_bani) commission_bani
 from (select referral_code,subid1,subid2,clicks,0::bigint registrations,0::bigint converted,0::numeric commission_bani from click_groups
 union all select referral_code,subid1,subid2,0,registrations,converted,commission_bani from referral_groups
 union all select referral_code,null,null,0,0,0,0 from private.affiliate_accounts where id=a and (status='active' or exists(select 1 from private.admin_users where user_id=u))) x
 group by referral_code,subid1,subid2),
 ordered as (select c.*, (c.referral_code=(select referral_code from private.affiliate_accounts where id=a) and c.subid1 is null and c.subid2 is null) is_standard from combined c),
 page as (select * from ordered order by is_standard desc nulls last,clicks desc,registrations desc,referral_code nulls last,subid1 nulls first,subid2 nulls first limit 100 offset page_offset)
 select jsonb_build_object('total',(select count(*) from combined),
 'totals',(select jsonb_build_object('clicks',coalesce(sum(clicks),0),'registrations',coalesce(sum(registrations),0),'converted',coalesce(sum(converted),0),'commission_bani',coalesce(sum(commission_bani),0)) from combined),
 'rows',(select coalesce(jsonb_agg(to_jsonb(p) order by p.is_standard desc nulls last,p.clicks desc,p.registrations desc,p.referral_code nulls last,p.subid1 nulls first,p.subid2 nulls first),'[]'::jsonb) from page p)));
end $function$;

CREATE OR REPLACE FUNCTION private.affiliate_portal_api(p_action text, p_affiliate_id uuid, p_data jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid:=auth.uid(); admin boolean; a private.affiliate_accounts%rowtype; own_id uuid; term_id uuid; reason text; model_value text; fixed_value bigint; rate_value integer; months_value integer; reference_value text; amount_value bigint; b uuid; receipt uuid; commission_row private.affiliate_commissions%rowtype; offset_value integer; pay private.affiliate_payouts%rowtype; result jsonb; status_value text; new_code text; answers jsonb; experience_value text; experience_detail text; strategy_value text; channels_value text; links_value text; payout_request private.affiliate_payout_requests%rowtype; request_id uuid; v_payout_id uuid;
begin
 if uid is null then raise exception 'Authentication required' using errcode='42501';end if;
 admin:=exists(select 1 from private.admin_users where user_id=uid);
 if p_action='apply' then
  if not exists(select 1 from auth.users where id=uid and email_confirmed_at is not null) then raise exception 'Verified email required' using errcode='42501';end if;
  if exists(select 1 from private.affiliate_accounts where user_id=uid) then return jsonb_build_object('ok',true);end if;
  answers:=p_data->'application';
  if jsonb_typeof(answers) is distinct from 'object' then raise exception 'Completează formularul de colaborare.';end if;
  experience_value:=trim(coalesce(answers->>'experience',''));
  experience_detail:=trim(coalesce(answers->>'experience_detail',''));
  strategy_value:=trim(coalesce(answers->>'strategy',''));
  channels_value:=trim(coalesce(answers->>'channels',''));
  links_value:=trim(coalesce(answers->>'links',''));
  if experience_value not in ('yes','no') or (experience_value='yes' and length(experience_detail) not between 3 and 600) or length(experience_detail)>600 or length(strategy_value) not between 5 and 800 or length(channels_value) not between 2 and 400 or length(links_value)>600 then raise exception 'Verifică răspunsurile din formularul de colaborare.';end if;
  insert into private.affiliate_accounts(user_id,referral_code,display_name,application_answers)
  values(uid,replace(gen_random_uuid()::text,'-',''),trim(p_data->>'display_name'),jsonb_build_object('experience',experience_value,'experience_detail',case when experience_value='yes' then experience_detail else '' end,'strategy',strategy_value,'channels',channels_value,'links',links_value,'submitted_at',now())) on conflict(user_id) do nothing;
  if found then insert into private.affiliate_audit(actor,action,details) values(uid,'application','{}');end if;
  return jsonb_build_object('ok',true);
 end if;
 if p_action='request_payout' then
  select * into a from private.affiliate_accounts where user_id=uid for update;
  if not found then raise exception 'Unknown affiliate';end if;
  select * into payout_request from private.affiliate_payout_requests where affiliate_id=a.id and status='pending';
  if found then return jsonb_build_object('ok',true,'duplicate',true,'request_id',payout_request.id);end if;
  amount_value:=(private.affiliate_totals(a.id)->>'balance_bani')::bigint;
  if amount_value<20000 then raise exception 'Minimum payout is 200 MDL';end if;
  insert into private.affiliate_payout_requests(affiliate_id,amount_bani) values(a.id,amount_value) returning id into request_id;
  insert into private.affiliate_audit(actor,action,details) values(uid,'payout_requested',jsonb_build_object('affiliate_id',a.id,'request_id',request_id,'amount_bani',amount_value));
  return jsonb_build_object('ok',true,'duplicate',false,'request_id',request_id);
 end if;
 if p_action='me' then
  select id into own_id from private.affiliate_accounts where user_id=uid;
  if own_id is null then return jsonb_build_object('account',null,'is_admin',admin);end if;
  p_affiliate_id:=own_id;
 elsif not admin then raise exception 'Admin required' using errcode='42501';end if;
 if p_action='admin_list' then
  offset_value:=greatest(0,least(1000000,coalesce((p_data->>'offset')::integer,0)));
  return jsonb_build_object('total',(select count(*) from private.affiliate_accounts),
  'pending_payout_count',(select count(*) from private.affiliate_payout_requests where status='pending'),
  'pending_payout_requests',(select coalesce(jsonb_agg(to_jsonb(q) order by q.requested_at,q.id),'[]'::jsonb) from
   (select r.id,r.affiliate_id,r.amount_bani,r.requested_at,ac.display_name,(private.affiliate_totals(ac.id)->>'balance_bani')::bigint balance_bani
    from private.affiliate_payout_requests r join private.affiliate_accounts ac on ac.id=r.affiliate_id where r.status='pending' order by r.requested_at,r.id limit 50)q),
  'accounts',
   (select coalesce(jsonb_agg(to_jsonb(z)),'[]') from
    (select x.id,x.display_name,x.status,x.created_at,x.referral_code,
     (select to_jsonb(t)-'created_by' from private.affiliate_terms t where t.affiliate_id=x.id order by t.created_at desc,t.id desc limit 1) terms,
     private.affiliate_totals(x.id) totals,
     (select count(*) from private.affiliate_reporting_referrals r where r.affiliate_id=x.id) referrals
     from private.affiliate_accounts x order by x.created_at desc,x.id limit 50 offset offset_value)z));
 end if;
 if p_action='record_payment' then
  reason:=trim(coalesce(p_data->>'reason',''));
  if length(reason) not between 1 and 500 then raise exception 'Reason required';end if;
  result:=private.affiliate_record_receipt((p_data->>'business_id')::uuid,trim(p_data->>'payment_key'),'manual',p_data->>'plan',(p_data->>'service_month')::date,(p_data->>'amount_bani')::bigint,(p_data->>'paid_at')::timestamptz);
  if not (result->>'duplicate')::boolean then
   insert into private.affiliate_audit(actor,action,details) values(uid,'manual_payment_confirmation',result||jsonb_build_object('reason',reason));
  end if;
  return result;
 end if;
 select * into a from private.affiliate_accounts where id=p_affiliate_id;
 if not found then raise exception 'Unknown affiliate';end if;
 if p_action in ('me','admin_detail') then
  offset_value:=greatest(0,least(1000000,coalesce((p_data->>'offset')::integer,0)));
  return jsonb_build_object('is_admin',admin,'account',jsonb_build_object('id',a.id,'display_name',a.display_name,'status',a.status,'referral_code',case when a.status='active' or p_action='admin_detail' then a.referral_code end),
   'terms',(select to_jsonb(t)-'created_by' from private.affiliate_terms t where t.affiliate_id=a.id order by t.created_at desc,t.id desc limit 1),
   'application',case when p_action='admin_detail' then a.application_answers else null end,
   'referral_aliases',case when p_action='admin_detail' then (select coalesce(jsonb_agg(rc.code order by rc.created_at,rc.code),'[]'::jsonb) from private.affiliate_referral_codes rc where rc.affiliate_id=a.id and rc.code<>a.referral_code) else null end,
   'totals',private.affiliate_totals(a.id),
   'payout_requests',(select coalesce(jsonb_agg(to_jsonb(q) order by q.requested_at desc,q.id),'[]'::jsonb) from (select id,amount_bani,status,requested_at,resolved_at from private.affiliate_payout_requests where affiliate_id=a.id order by (status='pending') desc,requested_at desc,id limit 100)q),
   'referral_count',(select count(*) from private.affiliate_reporting_referrals r where r.affiliate_id=a.id),
   'converted_count',(select count(*) from private.affiliate_reporting_referrals r where r.affiliate_id=a.id and exists(select 1 from private.affiliate_subscription_receipts s where s.business_id=r.business_id)),
   'referrals',(select coalesce(jsonb_agg(to_jsonb(z)),'[]') from
    (select case when not r.archived then r.business_id end as business_id,r.business_name,r.attributed_at,r.registered_at,r.trial_ends_at,r.subid1,r.subid2,r.access_status,r.archived,
     case when r.archived then r.deleted_at else greatest(ev.created_at,aa.created_at) end as status_changed_at,
     case when p_action='admin_detail' then case when r.archived then r.deletion_reason when ev.created_at>=coalesce(aa.created_at,'-infinity'::timestamptz) then ev.reason end end as status_reason,
     billing.plan,billing.expires_at,
     (select count(*) from private.affiliate_subscription_receipts s where s.business_id=r.business_id) paid_months,
     (select coalesce(sum(c.amount_bani),0) from private.affiliate_subscription_receipts s join private.affiliate_commissions c on c.receipt_id=s.id where s.business_id=r.business_id and c.affiliate_id=a.id) earned_bani
     from private.affiliate_reporting_referrals r left join private.business_billing billing on not r.archived and billing.business_id=r.business_id
     left join lateral (select e.created_at,e.reason from private.account_events e where not r.archived and e.kind='business' and e.subject=private.account_hash(r.business_id::text) and e.action in ('suspend','restore') and e.state='complete' and (e.action='suspend')=(r.access_status='suspended') order by e.created_at desc,e.id desc limit 1) ev on true
     left join lateral (select x.created_at from private.access_audit x where not r.archived and x.business_id=r.business_id and x.new_status=r.access_status order by x.created_at desc,x.id desc limit 1) aa on true
     where r.affiliate_id=a.id order by r.attributed_at desc,r.business_id limit 50 offset offset_value)z),
   'commissions',(select coalesce(jsonb_agg(to_jsonb(z)),'[]') from (select c.receipt_id,c.amount_bani,c.fixed_bani,c.recurring_bani,c.paid_month_number,s.service_month,s.amount_bani as subscription_bani,r.subid1,r.subid2,coalesce(r.business_name,biz.name,'Cont indisponibil') as business_name,coalesce(r.access_status,biz.access_status) as access_status,exists(select 1 from private.affiliate_adjustments adj where adj.receipt_id=c.receipt_id) as reversed from private.affiliate_commissions c join private.affiliate_subscription_receipts s on s.id=c.receipt_id left join private.affiliate_reporting_referrals r on r.business_id=s.business_id and r.affiliate_id=c.affiliate_id left join public.businesses biz on biz.id=s.business_id where c.affiliate_id=a.id order by c.created_at desc,c.receipt_id limit 100)z),
   'payouts',(select coalesce(jsonb_agg(to_jsonb(z)),'[]') from (select id,amount_bani,paid_at from private.affiliate_payouts where affiliate_id=a.id order by paid_at desc,id limit 100)z),
   'adjustments',(select coalesce(jsonb_agg(to_jsonb(z)),'[]') from (select j.amount_bani,case when p_action='admin_detail' then j.reason else 'Ajustare comision' end as reason,j.created_at from private.affiliate_adjustments j where j.affiliate_id=a.id order by j.created_at desc,j.id limit 100)z));
 end if;
 -- Custom code changes are administrator-only (the role gate above applies).
 if p_action='admin_referral_code' then
  new_code:=lower(trim(coalesce(p_data->>'code','')));
  if new_code !~ '^[a-z0-9][a-z0-9_-]{2,63}$' then raise exception 'Invalid referral code';end if;
  select * into a from private.affiliate_accounts where id=p_affiliate_id for update;
  if a.referral_code=new_code then return jsonb_build_object('ok',true,'code',new_code);end if;
  update private.affiliate_accounts set referral_code=new_code where id=a.id;
  insert into private.affiliate_audit(actor,action,details) values(uid,'referral_code_changed',jsonb_build_object('affiliate_id',a.id,'before',a.referral_code,'after',new_code));
  return jsonb_build_object('ok',true,'code',new_code);
 end if;
 -- All remaining operations are administrative; record a reason and serialize account changes.
 reason:=trim(coalesce(p_data->>'reason',''));
 if length(reason) not between 1 and 500 then raise exception 'Reason required';end if;
 perform 1 from private.affiliate_accounts where id=a.id for update;
 if p_action='admin_terms' then
  model_value:=p_data->>'model';
  fixed_value:=coalesce((p_data->>'fixed_bani')::bigint,0);
  rate_value:=coalesce((p_data->>'rate_bps')::integer,0);
  months_value:=(p_data->>'paid_months')::integer;
  insert into private.affiliate_terms(affiliate_id,model,fixed_bani,rate_bps,paid_months,created_by)
  values(a.id,model_value,fixed_value,rate_value,months_value,uid) returning id into term_id;
  -- Existing terms are retained; this phase intentionally applies new agreements to future referrals only.
  insert into private.affiliate_audit(actor,action,details) values(uid,'terms_created',jsonb_build_object('affiliate_id',a.id,'terms_id',term_id,'reason',reason));
 elsif p_action='admin_status' then
  status_value:=p_data->>'status';
  if status_value not in ('pending','active','suspended') or status_value is null then raise exception 'Invalid status';end if;
  if status_value='active' and not exists(select 1 from private.affiliate_terms where affiliate_id=a.id) then raise exception 'Set terms before approval';end if;
  update private.affiliate_accounts set status=status_value where id=a.id;
  insert into private.affiliate_audit(actor,action,details) values(uid,'status_changed',jsonb_build_object('affiliate_id',a.id,'before',a.status,'after',status_value,'reason',reason));
 elsif p_action='admin_trial' then
  b:=(p_data->>'business_id')::uuid;
  update private.affiliate_referrals set trial_ends_at=(p_data->>'trial_ends_at')::timestamptz where business_id=b and affiliate_id=a.id;
  if not found then raise exception 'Unknown referral';end if;
  insert into private.affiliate_audit(actor,action,details) values(uid,'trial_changed',jsonb_build_object('business_id',b,'trial_ends_at',p_data->>'trial_ends_at','reason',reason));
 elsif p_action='admin_reject_payout_request' then
  request_id:=(p_data->>'request_id')::uuid;
  update private.affiliate_payout_requests set status='rejected',resolved_at=now(),resolved_by=uid,resolution_reason=reason where id=request_id and affiliate_id=a.id and status='pending';
  if not found then raise exception 'Payout request is not pending';end if;
  insert into private.affiliate_audit(actor,action,details) values(uid,'payout_request_rejected',jsonb_build_object('affiliate_id',a.id,'request_id',request_id,'reason',reason));
 elsif p_action='admin_payout' then
  reference_value:=trim(p_data->>'payment_reference');
  amount_value:=(p_data->>'amount_bani')::bigint;
  request_id:=(p_data->>'request_id')::uuid;
  select * into pay from private.affiliate_payouts where payment_reference=reference_value;
  if found then
   if pay.affiliate_id<>a.id or pay.amount_bani is distinct from amount_value then raise exception 'Conflicting payout reference';end if;
   if request_id is not null and not exists(select 1 from private.affiliate_payout_requests where id=request_id and affiliate_id=a.id and payout_id=pay.id and status='paid') then raise exception 'Conflicting payout reference';end if;
   return jsonb_build_object('ok',true,'duplicate',true);
  end if;
  select * into payout_request from private.affiliate_payout_requests where affiliate_id=a.id and status='pending';
  if found then
   if request_id is distinct from payout_request.id or amount_value is distinct from payout_request.amount_bani then raise exception 'Resolve the pending payout request first';end if;
  elsif request_id is not null then raise exception 'Payout request is not pending';end if;
  if amount_value is null or amount_value<=0 or amount_value>(private.affiliate_totals(a.id)->>'balance_bani')::numeric then raise exception 'Payout exceeds outstanding balance';end if;
  if (p_data->>'paid_at')::timestamptz is null or (p_data->>'paid_at')::timestamptz>now()+interval '5 minutes' then raise exception 'Invalid payout date';end if;
  insert into private.affiliate_payouts(affiliate_id,payment_reference,amount_bani,paid_at,recorded_by) values(a.id,reference_value,amount_value,(p_data->>'paid_at')::timestamptz,uid) returning id into v_payout_id;
  if request_id is not null then update private.affiliate_payout_requests set status='paid',resolved_at=now(),resolved_by=uid,resolution_reason=reason,payout_id=v_payout_id where id=request_id;end if;
  insert into private.affiliate_audit(actor,action,details) values(uid,'payout_recorded',jsonb_build_object('affiliate_id',a.id,'reference',reference_value,'amount_bani',amount_value,'reason',reason));
 elsif p_action='admin_reverse' then
  receipt:=(p_data->>'receipt_id')::uuid;
  select * into commission_row from private.affiliate_commissions where receipt_id=receipt and affiliate_id=a.id;
  if not found then raise exception 'Unknown commission';end if;
  insert into private.affiliate_adjustments(affiliate_id,receipt_id,amount_bani,reason,actor) values(a.id,receipt,-commission_row.amount_bani,reason,uid) on conflict(receipt_id) do nothing;
  if not found then return jsonb_build_object('ok',true,'duplicate',true);end if;
  insert into private.affiliate_audit(actor,action,details) values(uid,'commission_reversed',jsonb_build_object('affiliate_id',a.id,'receipt_id',receipt,'reason',reason));
 else raise exception 'Invalid action';end if;
 return jsonb_build_object('ok',true);
end $function$;

CREATE OR REPLACE FUNCTION private.affiliate_subid_report_api(p_id uuid, p_from date, p_to date, p_offset integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); a uuid; start_at timestamptz; end_at timestamptz; page_offset integer;
begin
 if u is null then raise exception 'Authentication required' using errcode='42501';end if;
 if p_id is null then select id into a from private.affiliate_accounts where user_id=u;
 elsif exists(select 1 from private.admin_users where user_id=u) then a:=p_id;
 else raise exception 'Admin required' using errcode='42501';end if;
 if a is null then return jsonb_build_object('total',0,'rows','[]'::jsonb);end if;
 if p_from is not null and p_to is not null and p_from>p_to then raise exception 'Invalid date range';end if;
 start_at:=p_from::timestamp at time zone 'Europe/Chisinau';
 end_at:=(p_to+1)::timestamp at time zone 'Europe/Chisinau';
 page_offset:=greatest(0,least(1000000,coalesce(p_offset,0)));
 return (with
 click_groups as (
 select subid1,subid2,count(*) clicks from private.affiliate_clicks
 where affiliate_id=a and (start_at is null or clicked_at>=start_at) and (end_at is null or clicked_at<end_at)
 group by subid1,subid2),
 cohort as (
 select r.business_id,r.subid1,r.subid2 from private.affiliate_reporting_referrals r
 where r.affiliate_id=a and (start_at is null or coalesce(r.tracking_clicked_at,r.attributed_at)>=start_at)
 and (end_at is null or coalesce(r.tracking_clicked_at,r.attributed_at)<end_at)),
 outcomes as (
 select r.business_id, count(s.id) paid_months,
 coalesce(sum(c.amount_bani),0)+coalesce(sum(adj.amount_bani),0) net_bani
 from cohort r left join private.affiliate_subscription_receipts s on s.business_id=r.business_id
 left join private.affiliate_commissions c on c.receipt_id=s.id and c.affiliate_id=a
 left join private.affiliate_adjustments adj on adj.receipt_id=c.receipt_id and adj.affiliate_id=a
 group by r.business_id),
 referral_groups as (
 select r.subid1,r.subid2,count(*) registrations,count(*) filter(where o.paid_months>0) converted,coalesce(sum(o.net_bani),0) commission_bani
 from cohort r join outcomes o on o.business_id=r.business_id group by r.subid1,r.subid2),
 combined as (
 select subid1,subid2,sum(clicks)::bigint clicks,sum(registrations)::bigint registrations,sum(converted)::bigint converted,sum(commission_bani) commission_bani
 from (select subid1,subid2,clicks,0::bigint registrations,0::bigint converted,0::numeric commission_bani from click_groups
 union all select subid1,subid2,0,registrations,converted,commission_bani from referral_groups) x group by subid1,subid2),
 page as (select * from combined order by clicks desc,registrations desc,subid1 nulls first,subid2 nulls first limit 100 offset page_offset)
 select jsonb_build_object('total',(select count(*) from combined),'rows',(select coalesce(jsonb_agg(to_jsonb(p) order by p.clicks desc,p.registrations desc,p.subid1 nulls first,p.subid2 nulls first),'[]'::jsonb) from page p)));
end $function$;
