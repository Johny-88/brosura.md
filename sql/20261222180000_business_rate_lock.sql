-- Price is captured at business creation. A later DEFAULT change affects new rows only.
-- Existing accounts keep all manual settings, trial dates, credits and payment history.
alter table private.business_billing
 add column standard_monthly_bani integer not null default 9900
 check (standard_monthly_bani > 0);

-- Expose the agreed rate through the existing authorised billing snapshot.
CREATE OR REPLACE FUNCTION private.billing_snapshot(p_business_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select jsonb_build_object('business_id',b.id,'standard_monthly_bani',x.standard_monthly_bani,'currency','MDL','plan',coalesce(x.plan,'standard'),'effective_plan',case when x.plan='plus' and (x.expires_at is null or x.expires_at>now()) then 'plus' else 'standard' end,'expires_at',x.expires_at,'trial_ends_at',x.trial_ends_at,'access_status',b.access_status,'can_campaign',private.business_can_campaign(b.id),'can_push',private.business_can_push(b.id),'balance_bani',coalesce(x.balance_bani,0),'sms_price_bani',s.sms_price_bani,'sms_enabled',s.sms_enabled,'source',coalesce(x.source,'manual'),'manual_override',coalesce(x.manual_override,true),'upgrade_requested_at',x.upgrade_requested_at)
 from public.businesses b left join private.business_billing x on x.business_id=b.id cross join private.billing_settings s where b.id=p_business_id
$function$;

-- Server-only quote. The provider adapter must also verify an active recurring mandate.
-- Never collect missed months automatically. Legacy accounts without trial dates need review.
create function private.business_standard_quote(p_business_id uuid)
returns jsonb language sql stable security definer set search_path='' set timezone='UTC' as $$
 with terms as (
  select x.*, b.access_status,
   (select max(r.paid_at) from private.affiliate_subscription_receipts r
    where r.business_id=x.business_id and r.paid_at>=x.trial_ends_at) last_paid
  from private.business_billing x join public.businesses b on b.id=x.business_id
  where x.business_id=p_business_id
 ), schedule as (
  select *,coalesce(last_paid+interval '1 month',trial_ends_at) due_at from terms
 )
 select jsonb_build_object('business_id',business_id,'plan','standard','currency','MDL',
  'amount_bani',standard_monthly_bani,'trial_ends_at',trial_ends_at,'due_at',due_at,
  'payment_key','standard:'||business_id::text||':'||extract(epoch from due_at)::text,
  'eligible',coalesce(access_status='active' and plan='standard' and not manual_override
    and trial_ends_at is not null and due_at<=now(),false))
 from schedule
$$;
revoke all on function private.business_standard_quote(uuid) from public,anon,authenticated;
grant execute on function private.business_standard_quote(uuid) to service_role;

-- Call only from a verified payment callback. Never trust client-provided prices.
create function private.record_verified_standard_payment(p_business_id uuid,p_provider text,
 p_payment_id text,p_currency text,p_amount_bani bigint,p_paid_at timestamptz)
returns jsonb language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare q jsonb; k text; m date;
begin
 if p_provider is null or p_provider not in ('maib','bank','paypal')
    or length(trim(coalesce(p_payment_id,''))) not between 1 and 150
    or p_currency is distinct from 'MDL' or p_paid_at is null or p_paid_at>now() then
  raise exception 'Invalid confirmed Business payment';
 end if;
 perform 1 from public.businesses where id=p_business_id for update;
 perform 1 from private.business_billing where business_id=p_business_id for update;
 q:=private.business_standard_quote(p_business_id);
 if q is null or p_amount_bani is distinct from (q->>'amount_bani')::bigint then
  raise exception 'Business price mismatch';
 end if;
 k:=p_provider||':'||trim(p_payment_id);
 m:=date_trunc('month',p_paid_at)::date;
 if not exists(select 1 from private.affiliate_subscription_receipts where payment_key=k) and
    ((q->>'eligible')::boolean is not true or p_paid_at<(q->>'due_at')::timestamptz) then
  raise exception 'Business subscription is not due';
 end if;
 return private.affiliate_record_receipt(p_business_id,k,p_provider,'standard',m,p_amount_bani,p_paid_at);
end $$;
revoke all on function private.record_verified_standard_payment(uuid,text,text,text,bigint,timestamptz) from public,anon,authenticated;
grant execute on function private.record_verified_standard_payment(uuid,text,text,text,bigint,timestamptz) to service_role;
