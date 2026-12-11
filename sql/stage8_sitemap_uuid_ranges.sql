-- Stage 8: use UUID primary-key range scans for sitemap shards; identical public-only contract.
-- Shard by UUID prefix, with bounded subpages for large shards.
create or replace function public.brosura_sitemap_v1(p_kind text,p_prefix text default null,p_page integer default 1)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare output jsonb;
begin
 if p_kind is null or p_kind not in ('index','business','item') or p_page is null or p_page<1 or p_page>100000
 or (p_kind='index' and p_prefix is not null)
 or (p_kind<>'index' and (p_prefix is null or p_prefix !~ '^[0-9a-f]{2}$'))
 then raise exception 'Invalid sitemap parameters' using errcode='22023'; end if;
 if p_kind='index' then
  with eligible as materialized (
   select b.id from public.businesses b where b.published and b.access_status='active'
   and coalesce(nullif(b.custom_slug,''),b.slug) ~ '^[a-z0-9-]{1,63}$'
   and coalesce(nullif(b.custom_slug,''),b.slug) not in ('admin','login','cabinet','business','privacy','transparency','r','api','assets','robots','sitemap','all')
   and coalesce(nullif(b.custom_slug,''),b.slug) !~ '^[0-9]{16}$'
   and (select count(*) from public.items i where i.business_id=b.id and i.published and i.deleted_at is null and not i.moderation_hidden)<=5000
  ), counts as (
   select 'business' as kind,left(b.id::text,2) as prefix,count(*) as n from eligible b group by 2
   union all
   select 'item',left(i.id::text,2),count(*) from public.items i join eligible b on b.id=i.business_id
   where i.published and i.deleted_at is null and not i.moderation_hidden group by 2
  )
  select coalesce(jsonb_agg(jsonb_build_object('kind',kind,'prefix',prefix,'count',n) order by kind,prefix),'[]'::jsonb) into output from counts;
 elsif p_kind='business' then
  with page as (
   select b.id,coalesce(nullif(b.custom_slug,''),b.slug) as slug
   from public.businesses b where b.published and b.access_status='active' and b.id >= (p_prefix||'000000-0000-0000-0000-000000000000')::uuid and b.id <= (p_prefix||'ffffff-ffff-ffff-ffff-ffffffffffff')::uuid
   and coalesce(nullif(b.custom_slug,''),b.slug) ~ '^[a-z0-9-]{1,63}$'
   and coalesce(nullif(b.custom_slug,''),b.slug) not in ('admin','login','cabinet','business','privacy','transparency','r','api','assets','robots','sitemap','all')
   and coalesce(nullif(b.custom_slug,''),b.slug) !~ '^[0-9]{16}$'
   and (select count(*) from public.items i where i.business_id=b.id and i.published and i.deleted_at is null and not i.moderation_hidden)<=5000
   order by b.id limit 10000 offset (p_page::bigint-1)*10000
  )
  select coalesce(jsonb_agg('/'||slug order by id),'[]'::jsonb) into output from page;
 else
  with page as (
   select i.id,coalesce(nullif(b.custom_slug,''),b.slug) as slug
   from public.items i join public.businesses b on b.id=i.business_id
   where i.published and i.deleted_at is null and not i.moderation_hidden and i.id >= (p_prefix||'000000-0000-0000-0000-000000000000')::uuid and i.id <= (p_prefix||'ffffff-ffff-ffff-ffff-ffffffffffff')::uuid
   and b.published and b.access_status='active'
   and coalesce(nullif(b.custom_slug,''),b.slug) ~ '^[a-z0-9-]{1,63}$'
   and coalesce(nullif(b.custom_slug,''),b.slug) not in ('admin','login','cabinet','business','privacy','transparency','r','api','assets','robots','sitemap','all')
   and coalesce(nullif(b.custom_slug,''),b.slug) !~ '^[0-9]{16}$'
   and (select count(*) from public.items j where j.business_id=b.id and j.published and j.deleted_at is null and not j.moderation_hidden)<=5000
   order by i.id limit 10000 offset (p_page::bigint-1)*10000
  )
  select coalesce(jsonb_agg('/'||slug||'/'||id::text order by id),'[]'::jsonb) into output from page;
 end if;
 return output;
end $$;
revoke all on function public.brosura_sitemap_v1(text,text,integer) from public,anon,authenticated;
grant execute on function public.brosura_sitemap_v1(text,text,integer) to anon;
