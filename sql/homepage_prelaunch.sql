begin;
create schema if not exists homepage_preview_private;
revoke all on schema homepage_preview_private from public;
create table if not exists homepage_preview_private.homepage_preview_settings (
  singleton boolean primary key default true check (singleton),
  paused boolean not null default false,
  code text not null,
  token text not null
);
alter table homepage_preview_private.homepage_preview_settings enable row level security;
revoke all on homepage_preview_private.homepage_preview_settings from public, anon, authenticated;
create or replace function homepage_preview_private.new_homepage_preview_code() returns text
language sql volatile set search_path='' as $$
  select string_agg((get_byte(b,i)%10)::text,'' order by i)
  from (select extensions.gen_random_bytes(16) b) x cross join generate_series(0,15) i
$$;
revoke all on function homepage_preview_private.new_homepage_preview_code() from public, anon, authenticated;
insert into homepage_preview_private.homepage_preview_settings(singleton,code,token)
values(true,homepage_preview_private.new_homepage_preview_code(),encode(extensions.gen_random_bytes(32),'hex'))
on conflict(singleton) do nothing;
create or replace function homepage_preview_private.homepage_preview_status(p_token text) returns jsonb
language sql stable security definer set search_path='' as $$
select jsonb_build_object('paused',paused,'allowed',coalesce(length(p_token)=64 and token=p_token,false))
from homepage_preview_private.homepage_preview_settings where singleton
$$;
create or replace function homepage_preview_private.homepage_preview_redeem(p_code text) returns text
language sql stable security definer set search_path='' as $$
select token from homepage_preview_private.homepage_preview_settings where singleton and length(p_code)=16 and code=p_code
$$;
create or replace function homepage_preview_private.homepage_preview_admin(p_action text,p_enabled boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or not exists(select 1 from private.admin_users where user_id=auth.uid()) then
   raise exception 'Forbidden' using errcode='42501';
 end if;
 if p_action='set' and p_enabled is not null then
   update homepage_preview_private.homepage_preview_settings set paused=p_enabled where singleton;
 elsif p_action='rotate' then
   update homepage_preview_private.homepage_preview_settings set code=homepage_preview_private.new_homepage_preview_code(),token=encode(extensions.gen_random_bytes(32),'hex') where singleton;
 elsif p_action is distinct from 'get' then
   raise exception 'Invalid action' using errcode='22023';
 end if;
 select jsonb_build_object('paused',paused,'code',code) into result from homepage_preview_private.homepage_preview_settings where singleton;
 return result;
end $$;
revoke all on function homepage_preview_private.homepage_preview_status(text),homepage_preview_private.homepage_preview_redeem(text),homepage_preview_private.homepage_preview_admin(text,boolean) from public,anon,authenticated;
grant usage on schema homepage_preview_private to anon,authenticated;
grant execute on function homepage_preview_private.homepage_preview_status(text),homepage_preview_private.homepage_preview_redeem(text) to anon,authenticated;
grant execute on function homepage_preview_private.homepage_preview_admin(text,boolean) to authenticated;
create or replace function public.homepage_preview_status(p_token text default null) returns jsonb
language sql stable security invoker set search_path='' as $$select homepage_preview_private.homepage_preview_status(p_token)$$;
create or replace function public.homepage_preview_redeem(p_code text) returns text
language sql stable security invoker set search_path='' as $$select homepage_preview_private.homepage_preview_redeem(p_code)$$;
create or replace function public.homepage_preview_admin(p_action text,p_enabled boolean default null) returns jsonb
language sql volatile security invoker set search_path='' as $$select homepage_preview_private.homepage_preview_admin(p_action,p_enabled)$$;
revoke all on function public.homepage_preview_status(text),public.homepage_preview_redeem(text),public.homepage_preview_admin(text,boolean) from public,anon,authenticated;
grant execute on function public.homepage_preview_status(text),public.homepage_preview_redeem(text) to anon,authenticated;
grant execute on function public.homepage_preview_admin(text,boolean) to authenticated;
commit;
