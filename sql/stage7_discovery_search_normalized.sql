alter table public.items add column brosura_title_search text generated always as (public.brosura_discovery_normalize_v1(coalesce(title_ro,'')||' '||coalesce(title_ru,'')||' '||coalesce(title_en,''))) stored;
alter table public.items add column brosura_category_search text generated always as (public.brosura_discovery_normalize_v1(category)) stored;
create function public.brosura_discovery_page_v2(p_after uuid,p_limit integer,p_category text,p_words text[],p_labels jsonb)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare result jsonb;
begin
 if p_limit is null or p_limit<1 or p_limit>50 or p_category is null or length(p_category)>80
 or p_words is null or cardinality(p_words)>128 or length(array_to_string(p_words,' '))>2048
 or p_labels is null or jsonb_typeof(p_labels)<>'object' or octet_length(p_labels::text)>32768
 then raise exception 'Invalid discovery parameters' using errcode='22023'; end if;
 if exists(select 1 from unnest(p_words) w where w is null or w='' or length(w)>512)
 then raise exception 'Invalid discovery search word' using errcode='22023'; end if;
 if exists(select 1 from unnest(p_words) w where w !~ '^[[:alnum:]]+$') then return public.brosura_discovery_page_v1(p_after,p_limit,p_category,p_words,p_labels); end if;
 with visible as materialized (
   select b.id,case when p_labels ? b.category_key then b.category_key else 'other' end as category
   from public.businesses b where b.published and b.access_status='active'
 ), matching as materialized (
   select v.id from visible v join public.businesses b on b.id=v.id
   where (p_category='all' or v.category=p_category)
   and not exists (
     select 1 from unnest(p_words) w
     where strpos(public.brosura_discovery_normalize_v1(concat_ws(' ',b.name,b.city,p_labels->>v.category,b.description_ro,b.description_ru,b.description_en)),w)=0
       and not exists (
         select 1 from public.items i
         where i.business_id=b.id and i.published and i.deleted_at is null and not i.moderation_hidden
         and (strpos(i.brosura_title_search,w)>0 or (
           strpos(coalesce((select case when nullif(c->>'label','') is not null then public.brosura_discovery_normalize_v1(c->>'label') end
             from jsonb_array_elements(case when jsonb_typeof(b.brochure_content->'itemCategories')='array' then b.brochure_content->'itemCategories' else '[]'::jsonb end) c
             where c->>'key'=i.category and jsonb_typeof(c->'label')='string' limit 1),i.brosura_category_search),w)>0
         ))
       )
   )
 ), page as (
   select id from matching where p_after is null or id>p_after order by id limit p_limit
 ), payload as (
   select b.id,b.slug,b.custom_slug,b.slug_aliases,b.name,b.city,b.description_ro,b.description_ru,b.description_en,b.category_key,
   b.headline_ro,b.headline_ru,b.headline_en,b.logo_url,b.cover_url,b.contact_details,b.contact_phone,b.website,b.design,b.access_status,b.published,b.brochure_content
   from page p join public.businesses b on b.id=p.id
 )
 select jsonb_build_object('total',(select count(*) from matching),
   'categories',coalesce((select jsonb_agg(distinct category) from visible),'[]'::jsonb),
   'businesses',coalesce((select jsonb_agg(to_jsonb(payload) order by id) from payload),'[]'::jsonb),
   'has_more',exists(select 1 from matching where id>(select max(id::text)::uuid from page)))
 into result;
 return result;
end $$;

revoke all on function public.brosura_discovery_page_v2(uuid,integer,text,text[],jsonb) from public; grant execute on function public.brosura_discovery_page_v2(uuid,integer,text,text[],jsonb) to anon,authenticated;
