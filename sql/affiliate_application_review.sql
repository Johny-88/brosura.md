begin;
alter table private.affiliate_accounts add column application_answers jsonb;
create or replace function private.affiliate_portal_api(p_action text,p_affiliate_id uuid,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); admin boolean; a private.affiliate_accounts%rowtype; own_id uuid; term_id uuid; reason text; model_value text; fixed_value bigint; rate_value integer; months_value integer; reference_value text; amount_value bigint; b uuid; receipt uuid; commission_row private.affiliate_commissions%rowtype; offset_value integer; pay private.affiliate_payouts%rowtype; result jsonb; status_value text; answers jsonb; experience_value text; experience_detail text; strategy_value text; channels_value text; links_value text;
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
   'application',case when p_action='admin_detail' then a.application_answers else null end,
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
   'commissions',(select coalesce(jsonb_agg(to_jsonb(z)),'[]') from (select c.receipt_id,c.amount_bani,c.fixed_bani,c.recurring_bani,c.paid_month_number,s.service_month,s.amount_bani as subscription_bani,coalesce(biz.name,'Cont indisponibil') as business_name,exists(select 1 from private.affiliate_adjustments adj where adj.receipt_id=c.receipt_id) as reversed from private.affiliate_commissions c join private.affiliate_subscription_receipts s on s.id=c.receipt_id left join public.businesses biz on biz.id=s.business_id where c.affiliate_id=a.id order by c.created_at desc,c.receipt_id limit 100)z),
   'payouts',(select coalesce(jsonb_agg(to_jsonb(z)),'[]') from (select id,amount_bani,paid_at from private.affiliate_payouts where affiliate_id=a.id order by paid_at desc,id limit 100)z),
   'adjustments',(select coalesce(jsonb_agg(to_jsonb(z)),'[]') from (select j.amount_bani,case when p_action='admin_detail' then j.reason else 'Ajustare comision' end as reason,j.created_at from private.affiliate_adjustments j where j.affiliate_id=a.id order by j.created_at desc,j.id limit 100)z));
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
  select * into commission_row from private.affiliate_commissions where receipt_id=receipt and affiliate_id=a.id;
  if not found then raise exception 'Unknown commission';end if;
  insert into private.affiliate_adjustments(affiliate_id,receipt_id,amount_bani,reason,actor) values(a.id,receipt,-commission_row.amount_bani,reason,uid) on conflict(receipt_id) do nothing;
  if not found then return jsonb_build_object('ok',true,'duplicate',true);end if;
  insert into private.affiliate_audit(actor,action,details) values(uid,'commission_reversed',jsonb_build_object('affiliate_id',a.id,'receipt_id',receipt,'reason',reason));
 else raise exception 'Invalid action';end if;
 return jsonb_build_object('ok',true);
end $$;

commit;
