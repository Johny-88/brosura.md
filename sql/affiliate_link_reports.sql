begin;
-- Record the code actually visited, rather than rewriting attribution when a code changes.
alter table private.affiliate_clicks add column referral_code text references private.affiliate_referral_codes(code);
alter table private.affiliate_referrals add column referral_code text references private.affiliate_referral_codes(code);
-- Historical records can only be assigned safely when an affiliate has never had a second code.
with single_code as (select affiliate_id,min(code) code from private.affiliate_referral_codes group by affiliate_id having count(*)=1)
update private.affiliate_clicks c set referral_code=s.code from single_code s where c.affiliate_id=s.affiliate_id;
with single_code as (select affiliate_id,min(code) code from private.affiliate_referral_codes group by affiliate_id having count(*)=1)
update private.affiliate_referrals r set referral_code=s.code from single_code s where r.affiliate_id=s.affiliate_id;
create or replace function private.affiliate_click_v2_api(p_code text,p_existing_token uuid,p_subid1 text,p_subid2 text)
returns uuid language plpgsql security definer set search_path='' as $$
declare a uuid; t uuid;
begin
 if p_code is null or lower(p_code) !~ '^[a-z0-9][a-z0-9_-]{2,63}$' then return null;end if;
 select ac.id into a from private.affiliate_accounts ac join private.affiliate_referral_codes rc on rc.affiliate_id=ac.id where rc.code=lower(p_code) and ac.status='active' for update of ac;
 if not found then return null;end if;
 if not exists(select 1 from private.affiliate_terms where affiliate_id=a) then return null;end if;
 if p_existing_token is not null and exists(select 1 from private.affiliate_clicks where token=p_existing_token and affiliate_id=a and expires_at>now() and claimed_by is null) then return p_existing_token;end if;
 if (select count(*) from private.affiliate_clicks where affiliate_id=a and clicked_at>now()-interval '1 minute')>=300 then return null;end if;
 insert into private.affiliate_clicks(affiliate_id,referral_code,subid1,subid2) values(a,lower(p_code),case when p_subid1 ~ '^[A-Za-z0-9_.-]{1,80}$' then p_subid1 end,case when p_subid2 ~ '^[A-Za-z0-9_.-]{1,80}$' then p_subid2 end) returning token into t;
 return t;
end $$;

create or replace function private.affiliate_attribute(p_business_id uuid,p_code text,p_trial_ends_at timestamptz)
returns boolean language plpgsql security invoker set search_path='' as $$
declare a private.affiliate_accounts%rowtype; t uuid; owner uuid;
begin
 select owner_id into owner from public.businesses where id=p_business_id for update;
 if not found then raise exception 'Unknown business';end if;
 select ac.* into a from private.affiliate_accounts ac join private.affiliate_referral_codes rc on rc.affiliate_id=ac.id where rc.code=lower(p_code) and ac.status='active' for share of ac;
 if not found or a.user_id=owner then return false;end if;
 if exists(select 1 from private.affiliate_subscription_receipts where business_id=p_business_id) then return false;end if;
 select id into t from private.affiliate_terms where affiliate_id=a.id order by created_at desc,id desc limit 1;
 if t is null then return false;end if;
 insert into private.affiliate_referrals(business_id,affiliate_id,terms_id,trial_ends_at,referral_code) values(p_business_id,a.id,t,p_trial_ends_at,lower(p_code)) on conflict(business_id) do nothing;
 if not found then return false;end if;
 insert into private.affiliate_audit(actor,action,details) values(auth.uid(),'attributed',jsonb_build_object('business_id',p_business_id,'affiliate_id',a.id,'terms_id',t));
 return true;
end $$;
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
  update private.affiliate_referrals r set referral_code=c.referral_code,subid1=c.subid1,subid2=c.subid2,tracking_clicked_at=c.clicked_at from private.affiliate_clicks c where r.business_id=new.id and c.token=claim.token and c.affiliate_id=r.affiliate_id;
  update private.affiliate_signup_claims set business_id=new.id where user_id=new.owner_id;
 end if;
 return new;
exception when others then
 raise warning 'Affiliate business attribution failed: %',sqlstate;
 return new;
end $$;

-- Keep the existing report RPC intact for compatibility; new report separates actual referral URLs.
create function private.affiliate_link_report_api(p_id uuid,p_from date,p_to date,p_offset integer)
returns jsonb language plpgsql security definer set search_path='' as $$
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
 select r.business_id,r.referral_code,r.subid1,r.subid2 from private.affiliate_referrals r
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
end $$;
create function public.affiliate_link_report(p_id uuid default null,p_from date default null,p_to date default null,p_offset integer default 0)
returns jsonb language sql security invoker set search_path='' as $$ select private.affiliate_link_report_api(p_id,p_from,p_to,p_offset) $$;
revoke all on function private.affiliate_link_report_api(uuid,date,date,integer),public.affiliate_link_report(uuid,date,date,integer) from public,anon,authenticated,service_role;
grant execute on function private.affiliate_link_report_api(uuid,date,date,integer),public.affiliate_link_report(uuid,date,date,integer) to authenticated;
commit;
