-- The published welcome invites a verified affiliate signup to submit an application.
create or replace view private.welcome_candidates with (security_invoker=true) as
 select u.id,u.email,e.happened confirmed,r.audience,
 case u.raw_user_meta_data->>'language' when 'en' then r.en when 'ru' then r.ru else r.ro end template_id,
 e.business_id,e.affiliate_id
 from private.welcome_routes r
 cross join lateral (
  select id uid,email_confirmed_at happened,null::uuid business_id,null::uuid affiliate_id from auth.users
  where r.audience in ('consumer','affiliate') and created_at>=r.enabled_since and created_at>now()-interval '7 days'
   and raw_user_meta_data->>'welcome_registration'=r.audience and raw_app_meta_data->>'provider'='email'
  union all
  select owner_id,created_at,id,null from public.businesses
   where r.audience='business' and access_status='active' and created_at>=r.enabled_since
 ) e join auth.users u on u.id=e.uid
 where e.happened>now()-interval '20 hours' and e.happened<=now()
 and (r.audience<>'affiliate' or not exists(select from private.affiliate_accounts a where a.user_id=u.id))
 and u.email_confirmed_at is not null and u.invited_at is null and u.deleted_at is null
 and (u.banned_until is null or u.banned_until<=now())
 and u.email is not null and u.email<>'' and not exists(select from private.admin_users where user_id=u.id)
 and not exists(select from private.account_holds where kind='person' and target=u.id);
