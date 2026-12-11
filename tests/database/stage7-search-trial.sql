begin;
do $$begin if exists(select 1 from auth.users) or exists(select 1 from public.businesses) or exists(select 1 from public.items) then raise exception 'Expected empty isolated staging';end if;end$$;
insert into auth.users(id,aud,role,email,created_at,updated_at) values ('77000000-0000-4000-8000-000000000099','authenticated','authenticated','stage7-benchmark@example.invalid',now(),now());
insert into public.businesses(id,owner_id,slug,name,category_key,published,access_status,brochure_content)
select md5('stage7-benchmark-'||g)::uuid,'77000000-0000-4000-8000-000000000099'::uuid,'stage7-bench-'||g,case when g=500 then 'Cafenea Știință' else 'Stage7 benchmark '||g end,'other',g<>999,case when g=998 then 'suspended' else 'active' end,'{"itemCategories":[{"key":"manual","label":"Îngrijire specială"}]}'::jsonb from generate_series(1,1000) g;
insert into public.items(id,business_id,kind,title_ro,title_ru,price,published,moderation_hidden,deleted_at,category)
select md5('stage7-benchmark-'||g||'-'||k)::uuid,md5('stage7-benchmark-'||g)::uuid,'product',case when g=500 and k=1 then 'Cafea specială' when g=501 and k=1 then 'Secretterm' else 'Stage7 fixture' end,case when g=500 and k=2 then 'Кофе' else 'Test' end,100,true,g=501 and k=1,null,case when g=500 and k=2 then 'manual' else '' end from generate_series(1,1000) g cross join generate_series(1,20) k;
analyze public.businesses;analyze public.items;
create extension if not exists pg_trgm with schema extensions;
create index stage7_item_title_trgm_idx on public.items using gin (public.brosura_discovery_normalize_v1(coalesce(title_ro,'')||' '||coalesce(title_ru,'')||' '||coalesce(title_en,'')) extensions.gin_trgm_ops) where published and deleted_at is null and not moderation_hidden;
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
 ), words as materialized (select distinct w from unnest(p_words) w),
 item_categories as materialized (
   select distinct i.business_id,i.category from public.items i join visible v on v.id=i.business_id
   where cardinality(p_words)>0 and i.published and i.deleted_at is null and not i.moderation_hidden
   and (p_category='all' or v.category=p_category)
 ), category_matches as materialized (
   select distinct ic.business_id,w.w from item_categories ic join public.businesses b on b.id=ic.business_id cross join words w
   where strpos(public.brosura_discovery_normalize_v1(coalesce((select nullif(c->>'label','')
        from jsonb_array_elements(case when jsonb_typeof(b.brochure_content->'itemCategories')='array' then b.brochure_content->'itemCategories' else '[]'::jsonb end) c
        where c->>'key'=ic.category and jsonb_typeof(c->'label')='string' limit 1),ic.category)),w.w)>0
 ), title_matches as materialized (
   select distinct i.business_id,w.w from words w join public.items i
   on public.brosura_discovery_normalize_v1(coalesce(i.title_ro,'')||' '||coalesce(i.title_ru,'')||' '||coalesce(i.title_en,'')) like '%'||w.w||'%'
   join visible v on v.id=i.business_id
   where i.published and i.deleted_at is null and not i.moderation_hidden and (p_category='all' or v.category=p_category)
 ), matching as materialized (
   select v.id from visible v join public.businesses b on b.id=v.id
   where (p_category='all' or v.category=p_category)
   and not exists (
     select 1 from words w where strpos(public.brosura_discovery_normalize_v1(concat_ws(' ',b.name,b.city,p_labels->>v.category,b.description_ro,b.description_ru,b.description_en)),w.w)=0
     and not exists(select 1 from title_matches t where t.business_id=v.id and t.w=w.w)
     and not exists(select 1 from category_matches t where t.business_id=v.id and t.w=w.w)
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

revoke all on function public.brosura_discovery_page_v2(uuid,integer,text,text[],jsonb) from public; grant execute on function public.brosura_discovery_page_v2(uuid,integer,text,text[],jsonb) to anon,authenticated;analyze public.items;
create temp table stage7_metrics(version text,case_name text,ms numeric);grant insert on stage7_metrics to anon;
set local role anon;
do $$declare q text[];a jsonb;b jsonb;t timestamptz;lab text; labels jsonb:='{"other":"Altele Other Другое"}';begin
for lab,q in select * from (values ('rare',array['cafea','speciala']),('multilingual',array['stiinta','кофе','ingrijire']),('common',array['fixture']),('short',array['ca']),('hidden',array['secretterm']),('empty',array[]::text[]),('phrase',array['cafea speciala'])) v(lab,q) loop
 t:=clock_timestamp();a:=public.brosura_discovery_page_v1(null,24,'all',q,labels);insert into stage7_metrics values ('v1',lab,extract(epoch from clock_timestamp()-t)*1000);
 t:=clock_timestamp();b:=public.brosura_discovery_page_v2(null,24,'all',q,labels);insert into stage7_metrics values ('v2',lab,extract(epoch from clock_timestamp()-t)*1000);
 if a<>b then raise exception 'Search parity failed %',lab;end if;
end loop;
end$$;
reset role;
select * from stage7_metrics order by case_name,version;
rollback;