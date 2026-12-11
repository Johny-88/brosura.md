-- Public brochure snapshots and revision tokens. Additive; staging first.
-- All content-changing transactions update their business revision atomically.
create table public.brosura_public_revisions (
 business_id uuid primary key references public.businesses(id) on delete cascade,
 revision uuid not null default gen_random_uuid()
);
alter table public.brosura_public_revisions enable row level security;
revoke all on public.brosura_public_revisions from public,anon,authenticated;
grant select on public.brosura_public_revisions to anon,authenticated;
create policy public_revision_read on public.brosura_public_revisions for select to anon,authenticated
using (exists(select 1 from public.businesses b where b.id=business_id and b.published and b.access_status='active'));
insert into public.brosura_public_revisions(business_id) select id from public.businesses;

create function private.brosura_touch_public_revision() returns trigger
language plpgsql security definer set search_path='' as $$
declare a uuid; z uuid;
begin
 if tg_table_schema<>'public' or tg_table_name not in ('businesses','items') then
   raise exception 'Invalid revision trigger target';
 end if;
 if tg_table_name='businesses' then
   if tg_op='DELETE' then return old; end if;
   a:=new.id;
 else
   if tg_op<>'INSERT' then a:=old.business_id; end if;
   if tg_op<>'DELETE' then z:=new.business_id; end if;
 end if;
 -- Insert/select ensures cascaded deletes never recreate revisions for absent parents.
 -- Order ids consistently when an item moves between businesses.
 insert into public.brosura_public_revisions(business_id,revision)
 select b.id,pg_catalog.gen_random_uuid() from public.businesses b
 where b.id=a or b.id=z order by b.id
 on conflict(business_id) do update set revision=excluded.revision;
 if tg_op='DELETE' then return old; end if;
 return new;
end $$;
revoke all on function private.brosura_touch_public_revision() from public,anon,authenticated;
create trigger brosura_business_revision after insert or update on public.businesses
for each row execute function private.brosura_touch_public_revision();
create trigger brosura_item_revision after insert or update or delete on public.items
for each row execute function private.brosura_touch_public_revision();

-- The result is a single STABLE statement snapshot. A matching revision returns
-- no content, but public visibility and current canonical URL are checked again.
create function public.brosura_public_snapshot_v1(p_slug text,p_revision uuid default null)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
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
  i.item_note,i.price,i.offer_price,i.offer_ends_at,i.image_url,i.category,i.published,i.moderation_hidden,
  i.kind,i.deleted_at,i.sort_position,i.created_at
  from public.items i where i.business_id=b.id and i.published and i.deleted_at is null and not i.moderation_hidden
  order by i.id limit 5001
 ) i;
 if item_count>5000 then return jsonb_build_object('status','oversize'); end if;
 return jsonb_build_object('status','full','revision',ver,'business',to_jsonb(b),'items',item_payload);
end $$;
revoke all on function public.brosura_public_snapshot_v1(text,uuid) from public,anon,authenticated;
grant execute on function public.brosura_public_snapshot_v1(text,uuid) to anon;
