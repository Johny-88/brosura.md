begin;
do $trial_test$
<<business_introductory_trial>>
declare
 owner_id uuid:=gen_random_uuid(); partner_id uuid:=gen_random_uuid();
 business_id uuid:=gen_random_uuid(); account_id uuid:=gen_random_uuid();
 suffix text:=replace(gen_random_uuid()::text,'-',''); token_id uuid;
 trial_end timestamptz; elapsed_end timestamptz:=now()-interval '1 hour';
 month_start date:=date_trunc('month',now())::date; first_receipt uuid; next_receipt uuid;
begin
 insert into auth.users(id,aud,role,email,created_at,updated_at,email_confirmed_at)
 values(owner_id,'authenticated','authenticated','trial-owner-'||suffix||'@example.invalid',now(),now(),now()),
       (partner_id,'authenticated','authenticated','trial-affiliate-'||suffix||'@example.invalid',now(),now(),now());
 insert into private.affiliate_accounts(id,user_id,referral_code,status) values(account_id,partner_id,suffix,'active');
 insert into private.affiliate_terms(affiliate_id,model,rate_bps,paid_months,created_by) values(account_id,'recurring',1000,1,partner_id);
 token_id:=private.affiliate_click_api(suffix,null);
 if not private.affiliate_claim_token(owner_id,token_id) then raise exception 'Fixture attribution claim failed'; end if;
 insert into public.businesses(id,owner_id,slug,name,published,access_status)
 values(business_id,owner_id,'trial-'||suffix,'Trial fixture',false,'active');
 select (private.billing_snapshot(business_id)->>'trial_ends_at')::timestamptz into trial_end;
 if trial_end is distinct from statement_timestamp()+interval '40 days' then raise exception 'Expected a 40-day trial'; end if;
 if (select r.trial_ends_at from private.affiliate_referrals r where r.business_id=business_introductory_trial.business_id)
    is distinct from trial_end then raise exception 'Expected matching affiliate trial end'; end if;

 -- Simulate the boundary without waiting or changing real account data.
 update private.affiliate_referrals r set attributed_at=now()-interval '2 days',trial_ends_at=elapsed_end
 where r.business_id=business_introductory_trial.business_id;
 update private.business_billing b set trial_ends_at=elapsed_end where b.business_id=business_introductory_trial.business_id;
 first_receipt:=(private.affiliate_record_receipt(business_id,'early-'||suffix,'manual','standard',
  (month_start-interval '1 month')::date,9900,elapsed_end-interval '1 second')->>'receipt_id')::uuid;
 if exists(select 1 from private.affiliate_commissions where receipt_id=first_receipt) then raise exception 'Pre-trial-end receipt earned commission'; end if;
 next_receipt:=(private.affiliate_record_receipt(business_id,'first-paid-'||suffix,'maib','standard',
  month_start,9900,elapsed_end)->>'receipt_id')::uuid;
 if not exists(select 1 from private.affiliate_commissions where receipt_id=next_receipt and paid_month_number=1 and amount_bani=990) then
  raise exception 'Expected month-one commission at trial end';
 end if;
 if (private.affiliate_record_receipt(business_id,'first-paid-'||suffix,'maib','standard',
  month_start,9900,elapsed_end)->>'duplicate')::boolean is not true then raise exception 'Expected duplicate receipt detection'; end if;
end $trial_test$;
rollback;
