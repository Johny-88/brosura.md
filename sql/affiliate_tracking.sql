-- Referral tracking. A click token is opaque, single-claim and time limited.
-- Neither a click nor an account application has any monetary value.
begin;
create table private.affiliate_clicks(
 token uuid primary key default gen_random_uuid(),
 affiliate_id uuid not null references private.affiliate_accounts(id),
 clicked_at timestamptz not null default now(),
 expires_at timestamptz not null default (now()+interval '30 days'),
 claimed_by uuid unique
);
create index affiliate_clicks_account_idx on private.affiliate_clicks(affiliate_id,clicked_at desc);
create table private.affiliate_signup_claims(
 user_id uuid primary key,
 token uuid not null unique references private.affiliate_clicks(token),
 affiliate_id uuid not null references private.affiliate_accounts(id),
 created_at timestamptz not null default now(),
 business_id uuid unique
);
alter table private.affiliate_clicks enable row level security;
alter table private.affiliate_signup_claims enable row level security;
revoke all on private.affiliate_clicks,private.affiliate_signup_claims from public,anon,authenticated,service_role;

create function private.affiliate_click_api(p_code text,p_existing_token uuid)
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
 insert into private.affiliate_clicks(affiliate_id) values(a) returning token into t;
 return t;
end $$;
create function public.affiliate_click(p_code text,p_existing_token uuid default null)
returns uuid language sql security invoker set search_path='' as $$
 select private.affiliate_click_api(p_code,p_existing_token)
$$;
revoke all on function private.affiliate_click_api(text,uuid),public.affiliate_click(text,uuid) from public,anon,authenticated,service_role;
grant execute on function private.affiliate_click_api(text,uuid),public.affiliate_click(text,uuid) to anon,authenticated;

create function private.affiliate_claim_token(p_uid uuid,p_token uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
declare c private.affiliate_clicks%rowtype; a private.affiliate_accounts%rowtype;
begin
 if p_uid is null or p_token is null then return false;end if;
 if exists(select 1 from public.businesses where owner_id=p_uid) or exists(select 1 from private.affiliate_signup_claims where user_id=p_uid) then return false;end if;
 select * into c from private.affiliate_clicks where token=p_token for update;
 if not found or c.expires_at<=now() or c.claimed_by is not null then return false;end if;
 select * into a from private.affiliate_accounts where id=c.affiliate_id and status='active';
 if not found or a.user_id=p_uid then return false;end if;
 insert into private.affiliate_signup_claims(user_id,token,affiliate_id) values(p_uid,p_token,c.affiliate_id) on conflict do nothing;
 if not found then return false;end if;
 update private.affiliate_clicks set claimed_by=p_uid where token=p_token;
 return true;
end $$;
create function private.affiliate_capture_signup()
returns trigger language plpgsql security definer set search_path='' as $$
declare t text;
begin
 -- Metadata is only an attribution hint; never a role, authority or payment claim.
 t:=new.raw_user_meta_data->>'affiliate_token';
 if length(trim(coalesce(new.raw_user_meta_data->>'business_name','')))>0 and t ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
  perform private.affiliate_claim_token(new.id,t::uuid);
 end if;
 return new;
exception when others then
 -- Do not block authentication; an audit-visible exception is required for reconciliation.
 raise warning 'Affiliate signup attribution failed: %',sqlstate;
 return new;
end $$;
create trigger affiliate_capture_signup after insert on auth.users for each row execute function private.affiliate_capture_signup();

-- OAuth can claim a retained token after sign-in, but only for a newly created,
-- verified account which has not yet created a business.
create function private.affiliate_claim_current_api(p_token uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
 if u is null or not exists(select 1 from auth.users where id=u and email_confirmed_at is not null and created_at>now()-interval '24 hours') then return false;end if;
 return private.affiliate_claim_token(u,p_token);
end $$;
create function public.affiliate_claim_current(p_token uuid)
returns boolean language sql security invoker set search_path='' as $$
 select private.affiliate_claim_current_api(p_token)
$$;
revoke all on function private.affiliate_claim_current_api(uuid),public.affiliate_claim_current(uuid) from public,anon,authenticated,service_role;
grant execute on function private.affiliate_claim_current_api(uuid),public.affiliate_claim_current(uuid) to authenticated;

create function private.affiliate_on_business_create()
returns trigger language plpgsql security definer set search_path='' as $$
declare claim private.affiliate_signup_claims%rowtype; code text;
begin
 if not exists(select 1 from auth.users where id=new.owner_id and email_confirmed_at is not null) then return new;end if;
 select * into claim from private.affiliate_signup_claims where user_id=new.owner_id and business_id is null for update;
 if not found then return new;end if;
 select referral_code into code from private.affiliate_accounts where id=claim.affiliate_id and status='active';
 if not found then return new;end if;
 if private.affiliate_attribute(new.id,code,null) then
  update private.affiliate_signup_claims set business_id=new.id where user_id=new.owner_id;
 end if;
 return new;
exception when others then
 raise warning 'Affiliate business attribution failed: %',sqlstate;
 return new;
end $$;
create trigger affiliate_on_business_create after insert on public.businesses for each row execute function private.affiliate_on_business_create();
revoke all on function private.affiliate_claim_token(uuid,uuid),private.affiliate_capture_signup(),private.affiliate_on_business_create() from public,anon,authenticated,service_role;

create function private.affiliate_click_count_api(p_id uuid default null)
returns bigint language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); a uuid;
begin
 if u is null then raise exception 'Authentication required' using errcode='42501';end if;
 if p_id is null then select id into a from private.affiliate_accounts where user_id=u;
 elsif exists(select 1 from private.admin_users where user_id=u) then a:=p_id;
 else raise exception 'Admin required' using errcode='42501';end if;
 return (select count(*) from private.affiliate_clicks where affiliate_id=a);
end $$;
create function public.affiliate_click_count(p_id uuid default null)
returns bigint language sql security invoker set search_path='' as $$ select private.affiliate_click_count_api(p_id) $$;
revoke all on function private.affiliate_click_count_api(uuid),public.affiliate_click_count(uuid) from public,anon,authenticated,service_role;
grant execute on function private.affiliate_click_count_api(uuid),public.affiliate_click_count(uuid) to authenticated;
commit;
