-- Affiliate foundation: deliberately additive; no changes to existing billing, auth, or access.
-- All money is integer MDL bani. No bank transfer is initiated by this schema.
begin;
create table private.affiliate_accounts(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null unique,
 referral_code text not null unique check(referral_code ~ '^[a-z0-9]{12,64}$'),
 status text not null default 'pending' check(status in ('pending','active','suspended')),
 created_at timestamptz not null default now()
);
create table private.affiliate_terms(
 id uuid primary key default gen_random_uuid(),
 affiliate_id uuid not null references private.affiliate_accounts(id),
 model text not null check(model in ('fixed','recurring','hybrid')),
 fixed_bani bigint not null default 0 check(fixed_bani between 0 and 100000000000),
 rate_bps integer not null default 0 check(rate_bps between 0 and 10000),
 paid_months integer check(paid_months is null or paid_months>0),
 created_at timestamptz not null default now(),
 created_by uuid not null,
 unique(id,affiliate_id),
 check((model='fixed' and fixed_bani>0 and rate_bps=0 and paid_months is null)
 or (model='recurring' and fixed_bani=0 and rate_bps>0)
 or (model='hybrid' and fixed_bani>0 and rate_bps>0))
);
create index affiliate_terms_current_idx on private.affiliate_terms(affiliate_id,created_at desc,id);
create table private.affiliate_referrals(
 business_id uuid primary key,
 affiliate_id uuid not null references private.affiliate_accounts(id),
 terms_id uuid not null,
 attributed_at timestamptz not null default now(),
 trial_ends_at timestamptz,
 foreign key(terms_id,affiliate_id) references private.affiliate_terms(id,affiliate_id)
);
create index affiliate_referrals_affiliate_idx on private.affiliate_referrals(affiliate_id,attributed_at desc);
create table private.affiliate_subscription_receipts(
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null,
 -- Stable payment identity shared by manual entry and future provider integration.
 payment_key text not null unique check(length(trim(payment_key)) between 1 and 200),
 source text not null check(source in ('manual','maib','paypal','bank')),
 plan text not null check(plan in ('standard','plus')),
 service_month date not null check(extract(day from service_month)=1),
 amount_bani bigint not null check(amount_bani between 1 and 100000000000),
 paid_at timestamptz not null,
 recorded_at timestamptz not null default now(),
 recorded_by uuid,
 unique(business_id,service_month)
);
create table private.affiliate_commissions(
 receipt_id uuid primary key references private.affiliate_subscription_receipts(id),
 affiliate_id uuid not null references private.affiliate_accounts(id),
 terms_id uuid not null,
 paid_month_number integer not null check(paid_month_number>0),
 fixed_bani bigint not null check(fixed_bani>=0),
 recurring_bani bigint not null check(recurring_bani>=0),
 amount_bani bigint generated always as (fixed_bani+recurring_bani) stored,
 created_at timestamptz not null default now(),
 foreign key(terms_id,affiliate_id) references private.affiliate_terms(id,affiliate_id)
);
create index affiliate_commissions_affiliate_idx on private.affiliate_commissions(affiliate_id,created_at desc);
create table private.affiliate_audit(
 id bigint generated always as identity primary key,
 actor uuid,
 action text not null,
 details jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
alter table private.affiliate_accounts enable row level security;
alter table private.affiliate_terms enable row level security;
alter table private.affiliate_referrals enable row level security;
alter table private.affiliate_subscription_receipts enable row level security;
alter table private.affiliate_commissions enable row level security;
alter table private.affiliate_audit enable row level security;
revoke all on private.affiliate_accounts,private.affiliate_terms,private.affiliate_referrals,private.affiliate_subscription_receipts,private.affiliate_commissions,private.affiliate_audit from public,anon,authenticated,service_role;

-- Pure calculation. NULL paid_months means lifetime for percentage models.
create function private.affiliate_calculate(p_model text,p_fixed_bani bigint,p_rate_bps integer,p_paid_months integer,p_month_number integer,p_amount_bani bigint)
returns table(fixed_bani bigint,recurring_bani bigint)
language sql immutable strict set search_path=''
as $$
 select case when p_model in ('fixed','hybrid') and p_month_number=1 and p_amount_bani>0 then p_fixed_bani else 0 end,
 case when p_model in ('recurring','hybrid') and p_month_number between 1 and p_paid_months and p_amount_bani>0 then round(p_amount_bani::numeric*p_rate_bps/10000)::bigint else 0 end
$$;
-- Wrapper used for unlimited agreements; the pure calculator receives a non-null limit.
create function private.affiliate_record_receipt(p_business_id uuid,p_payment_key text,p_source text,p_plan text,p_service_month date,p_amount_bani bigint,p_paid_at timestamptz)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare existing private.affiliate_subscription_receipts%rowtype; receipt private.affiliate_subscription_receipts%rowtype;
 ref private.affiliate_referrals%rowtype; terms private.affiliate_terms%rowtype; month_no integer; amounts record;
begin
 if p_business_id is null or p_payment_key is null or p_source is null or p_plan is null or p_service_month is null or p_amount_bani is null or p_paid_at is null
 or p_amount_bani<=0 or p_paid_at>now()+interval '5 minutes' then raise exception 'Invalid confirmed subscription receipt'; end if;
 perform 1 from public.businesses where id=p_business_id for update;
 if not found then raise exception 'Unknown business'; end if;
 select * into existing from private.affiliate_subscription_receipts where payment_key=p_payment_key;
 if found then
  if existing.business_id is distinct from p_business_id or existing.service_month is distinct from p_service_month or existing.amount_bani is distinct from p_amount_bani or existing.plan is distinct from p_plan then
   raise exception 'Conflicting payment identity';
  end if;
  return jsonb_build_object('receipt_id',existing.id,'duplicate',true);
 end if;
 if exists(select 1 from private.affiliate_subscription_receipts where business_id=p_business_id and service_month>=p_service_month) then
  raise exception 'Duplicate or out-of-order service month: reconcile explicitly';
 end if;
 insert into private.affiliate_subscription_receipts(business_id,payment_key,source,plan,service_month,amount_bani,paid_at,recorded_by)
 values(p_business_id,p_payment_key,p_source,p_plan,p_service_month,p_amount_bani,p_paid_at,auth.uid()) returning * into receipt;
 select * into ref from private.affiliate_referrals where business_id=p_business_id;
 if found then
  if p_paid_at<ref.attributed_at then raise exception 'Payment predates referral; reconcile explicitly'; end if;
  select * into terms from private.affiliate_terms where id=ref.terms_id and affiliate_id=ref.affiliate_id;
  select count(*)::integer into month_no from private.affiliate_subscription_receipts r where r.business_id=p_business_id and r.paid_at>=ref.attributed_at;
  select * into amounts from private.affiliate_calculate(terms.model,terms.fixed_bani,terms.rate_bps,coalesce(terms.paid_months,2147483647),month_no,p_amount_bani);
  if amounts.fixed_bani+amounts.recurring_bani>0 then
   insert into private.affiliate_commissions(receipt_id,affiliate_id,terms_id,paid_month_number,fixed_bani,recurring_bani)
   values(receipt.id,ref.affiliate_id,terms.id,month_no,amounts.fixed_bani,amounts.recurring_bani);
  end if;
 end if;
 insert into private.affiliate_audit(actor,action,details) values(auth.uid(),'receipt_recorded',jsonb_build_object('receipt_id',receipt.id,'source',p_source,'business_id',p_business_id));
 return jsonb_build_object('receipt_id',receipt.id,'duplicate',false);
end $$;

-- Internal attribution only. Future registration endpoint must validate referral token,
-- verified owner and creation eligibility before invoking. Existing businesses cannot be
-- silently reassigned; historical terms are preserved.
create function private.affiliate_attribute(p_business_id uuid,p_code text,p_trial_ends_at timestamptz)
returns boolean language plpgsql security invoker set search_path='' as $$
declare a private.affiliate_accounts%rowtype; t uuid; owner uuid;
begin
 select owner_id into owner from public.businesses where id=p_business_id for update;
 if not found then raise exception 'Unknown business';end if;
 select * into a from private.affiliate_accounts where referral_code=p_code and status='active' for share;
 if not found or a.user_id=owner then return false;end if;
 if exists(select 1 from private.affiliate_subscription_receipts where business_id=p_business_id) then return false;end if;
 select id into t from private.affiliate_terms where affiliate_id=a.id order by created_at desc,id desc limit 1;
 if t is null then return false;end if;
 insert into private.affiliate_referrals(business_id,affiliate_id,terms_id,trial_ends_at) values(p_business_id,a.id,t,p_trial_ends_at) on conflict(business_id) do nothing;
 if not found then return false;end if;
 insert into private.affiliate_audit(actor,action,details) values(auth.uid(),'attributed',jsonb_build_object('business_id',p_business_id,'affiliate_id',a.id,'terms_id',t));
 return true;
end $$;
revoke all on function private.affiliate_calculate(text,bigint,integer,integer,integer,bigint),private.affiliate_record_receipt(uuid,text,text,text,date,bigint,timestamptz),private.affiliate_attribute(uuid,text,timestamptz) from public,anon,authenticated,service_role;
-- No public RPC or grant yet. The dashboard and payment adapter will add narrowly scoped
-- authenticated entry points after refund, payout, attribution and regression tests.
commit;
