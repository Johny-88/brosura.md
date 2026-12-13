begin;
-- Both optional identifiers are attribution labels, not authorization or payment inputs.
alter table private.affiliate_clicks add column subid1 text check(subid1 ~ '^[A-Za-z0-9_.-]{1,80}$'),add column subid2 text check(subid2 ~ '^[A-Za-z0-9_.-]{1,80}$');
alter table private.affiliate_referrals add column subid1 text check(subid1 ~ '^[A-Za-z0-9_.-]{1,80}$'),add column subid2 text check(subid2 ~ '^[A-Za-z0-9_.-]{1,80}$'),add column tracking_clicked_at timestamptz;
-- Preserve all historical records, including the original click date if a claim is available.
update private.affiliate_referrals r set tracking_clicked_at=c.clicked_at from private.affiliate_signup_claims s join private.affiliate_clicks c on c.token=s.token where s.business_id=r.business_id and s.affiliate_id=r.affiliate_id and c.affiliate_id=r.affiliate_id;
create index affiliate_referrals_tracking_idx on private.affiliate_referrals(affiliate_id,coalesce(tracking_clicked_at,attributed_at));
create function private.affiliate_click_v2_api(p_code text,p_existing_token uuid,p_subid1 text,p_subid2 text)
returns uuid language plpgsql security definer set search_path='' as $$
declare a uuid; t uuid;
begin
 if p_code is null or p_code !~ '^[a-z0-9]{12,64}$' then return null;end if;
 select id into a from private.affiliate_accounts where referral_code=p_code and status='active' for update;
 if not found then return null;end if;
 if not exists(select 1 from private.affiliate_terms where affiliate_id=a) then return null;end if;
 if p_existing_token is not null and exists(select 1 from private.affiliate_clicks where token=p_existing_token and affiliate_id=a and expires_at>now() and claimed_by is null) then return p_existing_token;end if;
 -- Safety ceiling per affiliate; external abuse/rate limiting remains a release requirement.
 if (select count(*) from private.affiliate_clicks where affiliate_id=a and clicked_at>now()-interval '1 minute')>=300 then return null;end if;
 insert into private.affiliate_clicks(affiliate_id,subid1,subid2) values(a,case when p_subid1 ~ '^[A-Za-z0-9_.-]{1,80} returning token into t;
 return t;
end $$;
create function public.affiliate_click_v2(p_code text,p_existing_token uuid default null,p_subid1 text default null,p_subid2 text default null)
returns uuid language sql security invoker set search_path='' as $$
 select private.affiliate_click_v2_api(p_code,p_existing_token,p_subid1,p_subid2)
$$;
revoke all on function private.affiliate_click_v2_api(text,uuid,text,text),public.affiliate_click_v2(text,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function private.affiliate_click_v2_api(text,uuid,text,text),public.affiliate_click_v2(text,uuid,text,text) to anon,authenticated;

 then p_subid1 end,case when p_subid2 ~ '^[A-Za-z0-9_.-]{1,80} returning token into t;
 return t;
end $$;
create function public.affiliate_click_v2(p_code text,p_existing_token uuid default null,p_subid1 text default null,p_subid2 text default null)
returns uuid language sql security invoker set search_path='' as $$
 select private.affiliate_click_v2_api(p_code,p_existing_token,p_subid1,p_subid2)
$$;
revoke all on function private.affiliate_click_v2_api(text,uuid,text,text),public.affiliate_click_v2(text,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function private.affiliate_click_v2_api(text,uuid,text,text),public.affiliate_click_v2(text,uuid,text,text) to anon,authenticated;

 then p_subid2 end) returning token into t;
 return t;
end $$;
create function public.affiliate_click_v2(p_code text,p_existing_token uuid default null,p_subid1 text default null,p_subid2 text default null)
returns uuid language sql security invoker set search_path='' as $$
 select private.affiliate_click_v2_api(p_code,p_existing_token,p_subid1,p_subid2)
$$;
revoke all on function private.affiliate_click_v2_api(text,uuid,text,text),public.affiliate_click_v2(text,uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function private.affiliate_click_v2_api(text,uuid,text,text),public.affiliate_click_v2(text,uuid,text,text) to anon,authenticated;

create or replace function private.affiliate_on_business_create()
returns trigger language plpgsql security definer set search_path='' as $$
declare claim private.affiliate_signup_claims%rowtype; code text;
begin
 if not exists(select 1 from auth.users where id=new.owner_id and email_confirmed_at is not null) then return new;end if;
 select * into claim from private.affiliate_signup_claims where user_id=new.owner_id and business_id is null for update;
 if not found then return new;end if;
 select referral_code into code from private.affiliate_accounts where id=claim.affiliate_id and status='active';
 if not found then return new;end if;
 if private.affiliate_attribute(new.id,code,null) then
  update private.affiliate_referrals r set subid1=c.subid1,subid2=c.subid2,tracking_clicked_at=c.clicked_at from private.affiliate_clicks c where r.business_id=new.id and c.token=claim.token and c.affiliate_id=r.affiliate_id;
  update private.affiliate_signup_claims set business_id=new.id where user_id=new.owner_id;
 end if;
 return new;
exception when others then
 raise warning 'Affiliate business attribution failed: %',sqlstate;
 return new;
end $$;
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
    (select r.business_id,coalesce(biz.name,'Cont indisponibil') business_name,r.attributed_at,r.trial_ends_at,r.subid1,r.subid2,biz.access_status,
     billing.plan,billing.expires_at,
     (select count(*) from private.affiliate_subscription_receipts s where s.business_id=r.business_id) paid_months,
     (select coalesce(sum(c.amount_bani),0) from private.affiliate_subscription_receipts s join private.affiliate_commissions c on c.receipt_id=s.id where s.business_id=r.business_id and c.affiliate_id=a.id) earned_bani
     from private.affiliate_referrals r left join public.businesses biz on biz.id=r.business_id left join private.business_billing billing on billing.business_id=r.business_id
     where r.affiliate_id=a.id order by r.attributed_at desc,r.business_id limit 50 offset offset_value)z),
   'commissions',(select coalesce(jsonb_agg(to_jsonb(z)),'[]') from (select c.receipt_id,c.amount_bani,c.fixed_bani,c.recurring_bani,c.paid_month_number,s.service_month,s.amount_bani as subscription_bani,r.subid1,r.subid2,coalesce(biz.name,'Cont indisponibil') as business_name,exists(select 1 from private.affiliate_adjustments adj where adj.receipt_id=c.receipt_id) as reversed from private.affiliate_commissions c join private.affiliate_subscription_receipts s on s.id=c.receipt_id left join private.affiliate_referrals r on r.business_id=s.business_id and r.affiliate_id=c.affiliate_id left join public.businesses biz on biz.id=s.business_id where c.affiliate_id=a.id order by c.created_at desc,c.receipt_id limit 100)z),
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


create function private.affiliate_subid_report_api(p_id uuid,p_from date,p_to date,p_offset integer)
returns jsonb language plpgsql security definer set search_path='' as $$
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
 select r.business_id,r.subid1,r.subid2 from private.affiliate_referrals r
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
end $$;
create function public.affiliate_subid_report(p_id uuid default null,p_from date default null,p_to date default null,p_offset integer default 0)
returns jsonb language sql security invoker set search_path='' as $$ select private.affiliate_subid_report_api(p_id,p_from,p_to,p_offset) $$;
revoke all on function private.affiliate_subid_report_api(uuid,date,date,integer),public.affiliate_subid_report(uuid,date,date,integer) from public,anon,authenticated,service_role;
grant execute on function private.affiliate_subid_report_api(uuid,date,date,integer),public.affiliate_subid_report(uuid,date,date,integer) to authenticated;
commit;
