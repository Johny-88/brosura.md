-- Affiliate and administrator API; isolated from the existing entitlement system.
begin;
alter table private.affiliate_accounts add column display_name text not null default 'Affiliate' check(length(trim(display_name)) between 1 and 120);
create table private.affiliate_adjustments(
 id uuid primary key default gen_random_uuid(),
 affiliate_id uuid not null references private.affiliate_accounts(id),
 receipt_id uuid unique references private.affiliate_subscription_receipts(id),
 amount_bani bigint not null check(amount_bani<>0 and amount_bani between -200000000000 and 200000000000),
 reason text not null check(length(trim(reason)) between 1 and 500),
 actor uuid not null,
 created_at timestamptz not null default now()
);
create table private.affiliate_payouts(
 id uuid primary key default gen_random_uuid(),
 affiliate_id uuid not null references private.affiliate_accounts(id),
 payment_reference text not null unique check(length(trim(payment_reference)) between 1 and 200),
 amount_bani bigint not null check(amount_bani>0),
 paid_at timestamptz not null,
 recorded_by uuid not null,
 created_at timestamptz not null default now()
);
create index affiliate_adjustments_account_idx on private.affiliate_adjustments(affiliate_id,created_at desc);
create index affiliate_payouts_account_idx on private.affiliate_payouts(affiliate_id,paid_at desc);
alter table private.affiliate_adjustments enable row level security;
alter table private.affiliate_payouts enable row level security;
revoke all on private.affiliate_adjustments,private.affiliate_payouts from public,anon,authenticated,service_role;

create function private.affiliate_totals(p_id uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('earned_bani',c.earned,'adjustment_bani',a.adjusted,'paid_bani',p.paid,'balance_bani',c.earned+a.adjusted-p.paid)
 from (select coalesce(sum(amount_bani),0) earned from private.affiliate_commissions where affiliate_id=p_id)c
 cross join (select coalesce(sum(amount_bani),0) adjusted from private.affiliate_adjustments where affiliate_id=p_id)a
 cross join (select coalesce(sum(amount_bani),0) paid from private.affiliate_payouts where affiliate_id=p_id)p
$$;
create function private.affiliate_portal_api(p_action text,p_affiliate_id uuid,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); admin boolean; a private.affiliate_accounts%rowtype; own_id uuid; term_id uuid; reason text; model_value text; fixed_value bigint; rate_value integer; months_value integer; reference_value text; amount_value bigint; b uuid; receipt uuid; c private.affiliate_commissions%rowtype; offset_value integer; pay private.affiliate_payouts%rowtype; result jsonb; status_value text;
begin
 if uid is null then raise exception 'Authentication required' using errcode='42501';end if;
 admin:=exists(select 1 from private.admin_users where user_id=uid);
 if p_action='apply' then
  if not exists(select 1 from auth.users where id=uid and email_confirmed_at is not null) then raise exception 'Verified email required' using errcode='42501';end if;
  insert into private.affiliate_accounts(user_id,referral_code,display_name)
  values(uid,replace(gen_random_uuid()::text,'-',''),trim(p_data->>'display_name')) on conflict(user_id) do nothing;
  if found then insert into private.affiliate_audit(actor,action,details) values(uid,'application','{}');end if;
  return jsonb_build_object('ok',true);
 end if;
 if p_action='me' then
  select id into own_id from private.affiliate_accounts where user_id=uid;
  if own_id is null then return jsonb_build_object('account',null,'is_admin',admin);end if;
  p_affiliate_id:=own_id;
 elsif not admin then raise exception 'Admin required' using errcode='42501';end if;
 if p_action='admin_list' then
  offset_value:=greatest(0,least(1000000,coalesce((p_data->>'offset')::integer,0)));
  return jsonb_build_object('total',(select count(*) from private.affiliate_accounts),'accounts',
   (select coalesce(jsonb_agg(to_jsonb(z)),'[]') from
    (select x.id,x.display_name,x.status,x.created_at,x.referral_code,
     (select to_jsonb(t)-'created_by' from private.affiliate_terms t where t.affiliate_id=x.id order by t.created_at desc,t.id desc limit 1) terms,
     private.affiliate_totals(x.id) totals,
     (select count(*) from private.affiliate_referrals r where r.affiliate_id=x.id) referrals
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
   'totals',private.affiliate_totals(a.id),
   'referral_count',(select count(*) from private.affiliate_referrals r where r.affiliate_id=a.id),
   'converted_count',(select count(*) from private.affiliate_referrals r where r.affiliate_id=a.id and exists(select 1 from private.affiliate_subscription_receipts s where s.business_id=r.business_id)),
   'referrals',(select coalesce(jsonb_agg(to_jsonb(z)),'[]') from
    (select r.business_id,coalesce(biz.name,'Cont indisponibil') business_name,r.attributed_at,r.trial_ends_at,biz.access_status,
     billing.plan,billing.expires_at,
     (select count(*) from private.affiliate_subscription_receipts s where s.business_id=r.business_id) paid_months,
     (select coalesce(sum(c.amount_bani),0) from private.affiliate_subscription_receipts s join private.affiliate_commissions c on c.receipt_id=s.id where s.business_id=r.business_id and c.affiliate_id=a.id) earned_bani
     from private.affiliate_referrals r left join public.businesses biz on biz.id=r.business_id left join private.business_billing billing on billing.business_id=r.business_id
     where r.affiliate_id=a.id order by r.attributed_at desc,r.business_id limit 50 offset offset_value)z),
   'payouts',(select coalesce(jsonb_agg(to_jsonb(z)),'[]') from (select id,amount_bani,paid_at from private.affiliate_payouts where affiliate_id=a.id order by paid_at desc,id limit 100)z),
   'adjustments',(select coalesce(jsonb_agg(to_jsonb(z)),'[]') from (select amount_bani,reason,created_at from private.affiliate_adjustments where affiliate_id=a.id order by created_at desc,id limit 100)z));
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
 elsif p_action='admin_payout' then
  reference_value:=trim(p_data->>'payment_reference');
  amount_value:=(p_data->>'amount_bani')::bigint;
  select * into pay from private.affiliate_payouts where payment_reference=reference_value;
  if found then
   if pay.affiliate_id<>a.id or pay.amount_bani is distinct from amount_value then raise exception 'Conflicting payout reference';end if;
   return jsonb_build_object('ok',true,'duplicate',true);
  end if;
  if amount_value is null or amount_value<=0 or amount_value>(private.affiliate_totals(a.id)->>'balance_bani')::numeric then raise exception 'Payout exceeds outstanding balance';end if;
  if (p_data->>'paid_at')::timestamptz is null or (p_data->>'paid_at')::timestamptz>now()+interval '5 minutes' then raise exception 'Invalid payout date';end if;
  insert into private.affiliate_payouts(affiliate_id,payment_reference,amount_bani,paid_at,recorded_by) values(a.id,reference_value,amount_value,(p_data->>'paid_at')::timestamptz,uid);
  insert into private.affiliate_audit(actor,action,details) values(uid,'payout_recorded',jsonb_build_object('affiliate_id',a.id,'reference',reference_value,'amount_bani',amount_value,'reason',reason));
 elsif p_action='admin_reverse' then
  receipt:=(p_data->>'receipt_id')::uuid;
  select * into c from private.affiliate_commissions where receipt_id=receipt and affiliate_id=a.id;
  if not found then raise exception 'Unknown commission';end if;
  insert into private.affiliate_adjustments(affiliate_id,receipt_id,amount_bani,reason,actor) values(a.id,receipt,-c.amount_bani,reason,uid) on conflict(receipt_id) do nothing;
  if not found then return jsonb_build_object('ok',true,'duplicate',true);end if;
  insert into private.affiliate_audit(actor,action,details) values(uid,'commission_reversed',jsonb_build_object('affiliate_id',a.id,'receipt_id',receipt,'reason',reason));
 else raise exception 'Invalid action';end if;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function private.affiliate_totals(uuid),private.affiliate_portal_api(text,uuid,jsonb) from public,anon,authenticated,service_role;
-- Same private security-definer / public invoker pattern as the existing billing API.
create function public.affiliate_portal(p_action text,p_affiliate_id uuid default null,p_data jsonb default '{}'::jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select private.affiliate_portal_api(p_action,p_affiliate_id,p_data)
$$;
revoke all on function public.affiliate_portal(text,uuid,jsonb) from public,anon,authenticated,service_role;
grant execute on function private.affiliate_portal_api(text,uuid,jsonb),public.affiliate_portal(text,uuid,jsonb) to authenticated;
commit;
