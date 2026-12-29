begin;
alter table private.brosura_translation_control
 add column worker_ticket uuid,
 add column worker_ticket_expires timestamptz,
 add column worker_url text check (worker_url ~ '^https://[a-z0-9]+[.]supabase[.]co/functions/v1/content-translation$');

create function public.brosura_translation_authorize(p_ticket uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service only' using errcode='42501'; end if;
 update private.brosura_translation_control set worker_ticket=null,worker_ticket_expires=null
 where worker_ticket=p_ticket and worker_ticket_expires>clock_timestamp() and enabled
 and (paused_until is null or paused_until<=now());
 return found;
end $$;
revoke all on function public.brosura_translation_authorize(uuid) from public,anon,authenticated,service_role;
grant execute on function public.brosura_translation_authorize(uuid) to service_role;
commit;
