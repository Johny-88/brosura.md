-- Allow an optional public HTTPS checkout URL in the dedicated item field.
-- Free-text URL guards, workspace ownership, publication, and anonymous grants stay unchanged.
create or replace function private.valid_item_checkout_url(v text) returns boolean
language sql immutable security invoker set search_path='' as $$
 select v is null or v='' or (
  char_length(v)<=2048
  and v !~ '[[:space:][:cntrl:]]'
  and strpos(v,chr(92))=0
  and v ~* '^https://(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?[.])+(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})(?::[0-9]{1,5})?(?:[/?#]|$)'
  and coalesce((substring(lower(v) from '^https://[^/?#:]+:([0-9]{1,5})(?:[/?#]|$)'))::integer between 1 and 65535,true)
 );
$$;
revoke all on function private.valid_item_checkout_url(text) from public,anon;
grant execute on function private.valid_item_checkout_url(text) to authenticated,service_role;

CREATE OR REPLACE FUNCTION private.launch_content_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare j jsonb:=to_jsonb(new); item jsonb; bad boolean:=false;
begin
 if tg_table_name='items' then
  if not private.valid_item_checkout_url(j->>'destination_url') then raise exception 'BROSURA_INVALID_CHECKOUT_URL' using errcode='23514';end if;
  bad:=private.launch_item_has_link(j);
 elsif tg_table_name='businesses' then bad:=private.launch_business_has_link(j);
 elsif tg_table_name='brochure_design_drafts' then bad:=private.launch_design_has_link(j->'design');
 elsif tg_table_name='brosura_workspace_drafts' then
  bad:=private.launch_business_has_link(j->'business_patch');
  for item in select value from jsonb_each(j->'item_patches') loop
   if not private.valid_item_checkout_url(item->>'destination_url') then raise exception 'BROSURA_INVALID_CHECKOUT_URL' using errcode='23514';end if;
   bad:=bad or private.launch_item_has_link(item);
  end loop;
 end if;
 if bad then raise exception 'BROSURA_EXTERNAL_LINK' using errcode='23514';end if;
 return new;
end $function$;

CREATE OR REPLACE FUNCTION public.brosura_public_snapshot_v1(p_slug text, p_revision uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare b record; ver uuid; item_payload jsonb; item_count bigint;
begin
 if p_slug is null or p_slug !~ '^[a-z0-9-]{1,63}$' then
  raise exception 'Invalid brochure slug' using errcode='22023';
 end if;
 select x.id,x.slug,x.custom_slug,x.slug_aliases,x.name,x.city,x.description_ro,x.description_ru,x.description_en,
 x.category_key,x.headline_ro,x.headline_ru,x.headline_en,x.logo_url,x.cover_url,x.contact_details,x.contact_phone,
 x.website,x.design,x.access_status,x.published,x.brochure_content
 into b from public.businesses x
 where x.published and x.access_status='active'
 and ((x.custom_slug is null and x.slug=p_slug) or x.custom_slug=p_slug);
 if not found then return jsonb_build_object('status','missing'); end if;
 select r.revision into ver from public.brosura_public_revisions r where r.business_id=b.id;
 if ver is null then raise exception 'Missing brochure revision'; end if;
 if p_revision is not null and p_revision=ver then
   return jsonb_build_object('status','unchanged','revision',ver,'business_id',b.id);
 end if;
 select count(*),coalesce(jsonb_agg(to_jsonb(i) order by i.id),'[]'::jsonb)
 into item_count,item_payload from (
  select i.id,i.business_id,i.title_ro,i.title_ru,i.title_en,i.description_ro,i.description_ru,i.description_en,
  i.item_note,i.price,i.offer_price,i.offer_ends_at,i.image_url,i.destination_url,i.category,i.published,i.moderation_hidden,
  i.kind,i.deleted_at,i.sort_position,i.created_at
  from public.items i where i.business_id=b.id and i.published and i.deleted_at is null and not i.moderation_hidden
  order by i.id limit 5001
 ) i;
 if item_count>5000 then return jsonb_build_object('status','oversize'); end if;
 return jsonb_build_object('status','full','revision',ver,'business',to_jsonb(b),'items',item_payload);
end $function$;
