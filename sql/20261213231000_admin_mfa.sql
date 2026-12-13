-- Administrator MFA: opt-in activation with native Auth TOTP.
-- Preserve existing admin access until the first verified factor; then fail closed.
begin;
alter table private.admin_users add column mfa_required boolean not null default false;
create function private.admin_mfa_elevated() returns boolean
 language sql stable security definer set search_path='' as $$
 select coalesce(auth.jwt()->>'aal'='aal2',false)
 and exists(select from auth.sessions s where s.user_id=auth.uid() and s.id::text=auth.jwt()->>'session_id'
  and s.aal='aal2' and (s.not_after is null or s.not_after>now()))
 and exists(select from auth.mfa_factors f where f.user_id=auth.uid() and f.status='verified' and f.factor_type='totp')
$$;
create function private.admin_mfa_required() returns boolean
 language sql stable security definer set search_path='' as $$
 select exists(select from private.admin_users a where a.user_id=auth.uid() and
  (a.mfa_required or exists(select from auth.mfa_factors f where f.user_id=a.user_id and f.status='verified')))
$$;
create function private.admin_mfa_assert() returns void
 language plpgsql security definer set search_path='' as $$
begin
 if private.admin_mfa_required() and not private.admin_mfa_elevated() then
  raise exception 'Administrator MFA required' using errcode='42501';
 end if;
end $$;
revoke all on function private.admin_mfa_elevated(),private.admin_mfa_required(),private.admin_mfa_assert() from public,anon,authenticated,service_role;
create function private.admin_mfa_status() returns jsonb
 language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 if uid is null or not exists(select from private.admin_users where user_id=uid) then
  return jsonb_build_object('is_admin',false,'required',false,'elevated',false,'factors','[]'::jsonb);
 end if;
 return jsonb_build_object('is_admin',true,'required',private.admin_mfa_required(),'elevated',private.admin_mfa_elevated(),
  'activated',(select mfa_required from private.admin_users where user_id=uid),
  'factors',coalesce((select jsonb_agg(jsonb_build_object('id',id,'status',status,'name',friendly_name) order by created_at,id)
    from auth.mfa_factors where user_id=uid and factor_type='totp'),'[]'::jsonb));
end $$;
create function private.admin_mfa_activate() returns boolean
 language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from private.admin_users where user_id=auth.uid()) or not private.admin_mfa_elevated() then
  raise exception 'Verified administrator MFA required' using errcode='42501';
 end if;
 update private.admin_users set mfa_required=true where user_id=auth.uid();
 return true;
end $$;
create function public.admin_mfa_status() returns jsonb
 language sql security invoker set search_path='' as $$select private.admin_mfa_status()$$;
create function public.admin_mfa_activate() returns boolean
 language sql security invoker set search_path='' as $$select private.admin_mfa_activate()$$;
revoke all on function private.admin_mfa_status(),public.admin_mfa_status(),private.admin_mfa_activate(),public.admin_mfa_activate() from public,anon,authenticated,service_role;
grant execute on function private.admin_mfa_status(),public.admin_mfa_status(),private.admin_mfa_activate(),public.admin_mfa_activate() to authenticated;
CREATE OR REPLACE FUNCTION private.account_admin()
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare uid uuid:=auth.uid();
begin
 if uid is null or not exists(select from auth.sessions s join private.admin_users a on a.user_id=s.user_id
  where s.user_id=uid and s.id::text=auth.jwt()->>'session_id' and (s.not_after is null or s.not_after>now())
  for share of a,s) then raise exception 'Active administrator session required' using errcode='42501'; end if;
 perform private.admin_mfa_assert();
 return uid;
end $function$;

CREATE OR REPLACE FUNCTION private.account_request_check()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid:=auth.uid(); route text:=current_setting('request.path',true);
begin
 if uid is null or auth.role() is distinct from 'authenticated' then return; end if;
 if exists(select from private.account_holds where kind='person' and target=uid)
 or exists(select from private.account_events where kind='person' and action='delete'
   and subject=private.account_hash(uid::text)) then
  raise exception 'Account unavailable' using errcode='42501';
 end if;
 if exists(select from private.account_events where kind='person' and action='suspend'
    and subject=private.account_hash(uid::text))
    and not exists(select from auth.sessions where user_id=uid and id::text=auth.jwt()->>'session_id'
     and (not_after is null or not_after>now())) then
   raise exception 'Login expired' using errcode='42501';
 end if;
 -- Allow only the role probe and MFA status before second-factor verification.
 if coalesce(route,'') not in ('/rpc/is_brochure_admin','/rest/v1/rpc/is_brochure_admin','/rpc/admin_mfa_status','/rest/v1/rpc/admin_mfa_status') then
  perform private.admin_mfa_assert();
 end if;
 if route ~ '/rpc/affiliate_(portal|link_report|subid_report|click_count)$'
 and exists(select from private.affiliate_accounts where user_id=uid and status='suspended')
 and not exists(select from private.admin_users where user_id=uid) then
  raise exception 'Affiliate suspended' using errcode='42501';
 end if;
end $function$;

CREATE OR REPLACE FUNCTION private.notification_admin_check()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin if auth.uid() is null or not exists(select 1 from private.admin_users where user_id=auth.uid()) then raise exception 'Admin required' using errcode='42501'; end if; perform private.admin_mfa_assert(); end $function$;

-- Protect admin-specific row policies and all ordinary authenticated REST requests via
-- the already-installed account_request_check hook. No new schedulers or providers.
commit;
