-- Existing accounts, billing overrides and posted receipts keep their dates.
-- New Business trials are separate from paid-plan expiry and provider events.
alter table private.business_billing add column trial_ends_at timestamptz;

CREATE OR REPLACE FUNCTION private.billing_on_business_create()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare trial_end timestamptz := statement_timestamp()+interval '40 days';
begin
 insert into private.business_billing(business_id,trial_ends_at) values(new.id,trial_end)
 on conflict(business_id) do nothing;
 -- The affiliate attribution trigger runs before the billing trigger.
 update private.affiliate_referrals set trial_ends_at=trial_end
 where business_id=new.id and trial_ends_at is null;
 return new;
end $function$;

CREATE OR REPLACE FUNCTION private.billing_snapshot(p_business_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select jsonb_build_object('business_id',b.id,'plan',coalesce(x.plan,'standard'),'effective_plan',case when x.plan='plus' and (x.expires_at is null or x.expires_at>now()) then 'plus' else 'standard' end,'expires_at',x.expires_at,'trial_ends_at',x.trial_ends_at,'access_status',b.access_status,'can_campaign',private.business_can_campaign(b.id),'can_push',private.business_can_push(b.id),'balance_bani',coalesce(x.balance_bani,0),'sms_price_bani',s.sms_price_bani,'sms_enabled',s.sms_enabled,'source',coalesce(x.source,'manual'),'manual_override',coalesce(x.manual_override,true),'upgrade_requested_at',x.upgrade_requested_at)
 from public.businesses b left join private.business_billing x on x.business_id=b.id cross join private.billing_settings s where b.id=p_business_id
$function$;

CREATE OR REPLACE FUNCTION private.affiliate_record_receipt(p_business_id uuid, p_payment_key text, p_source text, p_plan text, p_service_month date, p_amount_bani bigint, p_paid_at timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare existing private.affiliate_subscription_receipts%rowtype; receipt private.affiliate_subscription_receipts%rowtype;
 ref private.affiliate_referrals%rowtype; terms private.affiliate_terms%rowtype; month_no integer; amounts record; commission_starts_at timestamptz;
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
  commission_starts_at:=greatest(ref.attributed_at,coalesce(ref.trial_ends_at,
   (select x.trial_ends_at from private.business_billing x where x.business_id=p_business_id)));
  if p_paid_at>=commission_starts_at then
   select * into terms from private.affiliate_terms where id=ref.terms_id and affiliate_id=ref.affiliate_id;
   select count(*)::integer into month_no from private.affiliate_subscription_receipts r where r.business_id=p_business_id and r.paid_at>=commission_starts_at;
   select greatest(month_no,coalesce(max(c.paid_month_number),0)+1) into month_no
    from private.affiliate_commissions c join private.affiliate_subscription_receipts r on r.id=c.receipt_id
    where r.business_id=p_business_id;
   select * into amounts from private.affiliate_calculate(terms.model,terms.fixed_bani,terms.rate_bps,coalesce(terms.paid_months,2147483647),month_no,p_amount_bani);
   if amounts.fixed_bani+amounts.recurring_bani>0 then
    insert into private.affiliate_commissions(receipt_id,affiliate_id,terms_id,paid_month_number,fixed_bani,recurring_bani)
    values(receipt.id,ref.affiliate_id,terms.id,month_no,amounts.fixed_bani,amounts.recurring_bani);
   end if;
  end if;
 end if;
 insert into private.affiliate_audit(actor,action,details) values(auth.uid(),'receipt_recorded',jsonb_build_object('receipt_id',receipt.id,'source',p_source,'business_id',p_business_id));
 return jsonb_build_object('receipt_id',receipt.id,'duplicate',false);
end $function$;
