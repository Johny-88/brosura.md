-- Production release: block external links in unrestricted public text and all payment destinations until Business Plus activation. Existing rows and draft ownership are preserved.
begin;
create or replace function private.launch_text_has_link(v text) returns boolean
language sql immutable security invoker set search_path='' as $$
 select coalesce(normalize(translate(v, chr(8203)||chr(8204)||chr(8205)||chr(8288)||chr(65279),''), NFKC) ~*
 '([[:alpha:]][[:alnum:]+.-]*://|www[.]|<[[:space:]]*a([[:space:]>]|$)|&lt;[[:space:]]*a([[:space:]>]|$)|\][[:space:]]*\(|(^|[^[:alnum:]])(javascript|data|mailto):|(^|[^[:alnum:]@])([[:alnum:]-]+[.])+([[:alpha:]]{2,24}|xn--[[:alnum:]-]+)($|[^[:alnum:]-])|%3c[[:space:]]*a|https?%3a%2f%2f)', false)
$$;
create or replace function private.launch_json_has_link(v jsonb) returns boolean
language plpgsql immutable security invoker set search_path='' as $$
declare x jsonb;
begin
 if v is null then return false; end if;
 if jsonb_typeof(v)='string' then return private.launch_text_has_link(v #>> '{}'); end if;
 if jsonb_typeof(v)='object' then
  for x in select value from jsonb_each(v) loop if private.launch_json_has_link(x) then return true;end if;end loop;
 elsif jsonb_typeof(v)='array' then
  for x in select value from jsonb_array_elements(v) loop if private.launch_json_has_link(x) then return true;end if;end loop;
 end if;return false;
end $$;
create or replace function private.launch_design_has_link(d jsonb) returns boolean
language sql immutable security invoker set search_path='' as $$
 select private.launch_json_has_link(d->'customTextBlocks') or private.launch_json_has_link(d->'templateText') or private.launch_json_has_link(d->'templateItemText')
$$;
create or replace function private.launch_business_has_link(d jsonb) returns boolean
language sql immutable security invoker set search_path='' as $$
 select private.launch_json_has_link(jsonb_build_array(d->'name',d->'city',d->'description_ro',d->'description_ru',d->'description_en',d->'headline_ro',d->'headline_ru',d->'headline_en',d->'contact_details'->'slogan',d->'contact_details'->'address',d->'brochure_content'->'about',d->'brochure_content'->'announcement',d->'brochure_content'->'announcements',d->'brochure_content'->'itemCategories')) or private.launch_design_has_link(d->'design')
$$;
create or replace function private.launch_item_has_link(d jsonb) returns boolean
language sql immutable security invoker set search_path='' as $$
 select private.launch_json_has_link(jsonb_build_array(d->'title_ro',d->'title_ru',d->'title_en',d->'description_ro',d->'description_ru',d->'description_en',d->'category',d->'item_note'))
$$;
create or replace function private.launch_content_guard() returns trigger
language plpgsql security invoker set search_path='' as $$
declare j jsonb:=to_jsonb(new); item jsonb; bad boolean:=false;
begin
 if tg_table_name='items' then
  if nullif(btrim(j->>'destination_url'),'') is not null then raise exception 'BROSURA_PAYMENT_NOT_AVAILABLE' using errcode='23514';end if;
  bad:=private.launch_item_has_link(j);
 elsif tg_table_name='businesses' then bad:=private.launch_business_has_link(j);
 elsif tg_table_name='brochure_design_drafts' then bad:=private.launch_design_has_link(j->'design');
 elsif tg_table_name='brosura_workspace_drafts' then
  bad:=private.launch_business_has_link(j->'business_patch');
  for item in select value from jsonb_each(j->'item_patches') loop
   if nullif(btrim(item->>'destination_url'),'') is not null then raise exception 'BROSURA_PAYMENT_NOT_AVAILABLE' using errcode='23514';end if;
   bad:=bad or private.launch_item_has_link(item);
  end loop;
 end if;
 if bad then raise exception 'BROSURA_EXTERNAL_LINK' using errcode='23514';end if;
 return new;
end $$;
grant execute on function private.launch_text_has_link(text),private.launch_json_has_link(jsonb),private.launch_design_has_link(jsonb),private.launch_business_has_link(jsonb),private.launch_item_has_link(jsonb) to authenticated,service_role;
revoke all on function private.launch_content_guard() from public,anon,authenticated;
-- Abort atomically if any existing content would violate the new restrictions.
do $$
begin
 if exists(select 1 from public.businesses b where private.launch_business_has_link(to_jsonb(b)))
 or exists(select 1 from public.items i where private.launch_item_has_link(to_jsonb(i)) or nullif(btrim(i.destination_url),'') is not null)
 or exists(select 1 from public.brochure_design_drafts d where private.launch_design_has_link(d.design))
 or exists(select 1 from public.brosura_workspace_drafts d where private.launch_business_has_link(d.business_patch) or exists(select 1 from jsonb_each(d.item_patches) x where private.launch_item_has_link(x.value) or nullif(btrim(x.value->>'destination_url'),'') is not null))
 then raise exception 'BROSURA_EXISTING_CONTENT_REQUIRES_REVIEW';end if;
end $$;
create trigger launch_content_guard before insert or update on public.items for each row execute function private.launch_content_guard();
create trigger launch_content_guard before insert or update on public.businesses for each row execute function private.launch_content_guard();
create trigger launch_content_guard before insert or update on public.brochure_design_drafts for each row execute function private.launch_content_guard();
create trigger launch_content_guard before insert or update on public.brosura_workspace_drafts for each row execute function private.launch_content_guard();
commit;
