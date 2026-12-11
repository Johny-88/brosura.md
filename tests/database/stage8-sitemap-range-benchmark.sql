-- Staging only. Existing test account/data remain intact. All fixtures and reference RPC roll back.
begin;
set local statement_timeout='90s';
-- Stage 5: public-only sitemap inventory. No private data, no aliases or drafts.
-- Shard by UUID prefix, with bounded subpages for large shards.
create function public.stage8_sitemap_reference(p_kind text,p_prefix text default null,p_page integer default 1)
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
   from public.businesses b where b.published and b.access_status='active' and left(b.id::text,2)=p_prefix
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
   where i.published and i.deleted_at is null and not i.moderation_hidden and left(i.id::text,2)=p_prefix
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
revoke all on function public.stage8_sitemap_reference(text,text,integer) from public,anon,authenticated;
grant execute on function public.stage8_sitemap_reference(text,text,integer) to anon;

insert into auth.users(id,aud,role,email,created_at,updated_at) values ('88000000-0000-4000-8000-000000000099','authenticated','authenticated','stage8-sitemap-fixture@example.invalid',now(),now());
insert into public.businesses(id,owner_id,slug,name,category_key,published,access_status)
select md5('stage8-sitemap-business-'||g)::uuid,'88000000-0000-4000-8000-000000000099'::uuid,'stage8-sitemap-'||g,'Stage8 fixture '||g,'other',g%23<>0,case when g%31=0 then 'suspended' else 'active' end from generate_series(1,1000) g;
insert into public.items(id,business_id,kind,title_ro,title_ru,price,published,moderation_hidden,deleted_at,category)
select md5('stage8-sitemap-item-'||g||'-'||j)::uuid,md5('stage8-sitemap-business-'||g)::uuid,'product','Fixture '||j,'Тест '||j,100,j%17<>0 and j%29<>0,j%19=0,case when j%29=0 then now() else null end,'' from generate_series(1,1000) g cross join generate_series(1,30) j;
analyze public.businesses;analyze public.items;
create temporary table stage8_results(kind text, prefix text, old_ms numeric,new_ms numeric, same boolean, row_count integer);
grant all on stage8_results to anon;
set local role anon;
do $$declare k text; p text; a jsonb; b jsonb; t timestamptz; x numeric; y numeric; n int; begin
for n in 1..3 loop
for k,p in select * from (values ('index',null::text),('business','00'),('business','ab'),('business','ff'),('item','00'),('item','ab'),('item','ff')) s loop
if n%2=1 then
 t:=clock_timestamp();a:=public.stage8_sitemap_reference(k,p,1);x:=extract(epoch from clock_timestamp()-t)*1000;
 t:=clock_timestamp();b:=public.brosura_sitemap_v1(k,p,1);y:=extract(epoch from clock_timestamp()-t)*1000;
else
 t:=clock_timestamp();b:=public.brosura_sitemap_v1(k,p,1);y:=extract(epoch from clock_timestamp()-t)*1000;
 t:=clock_timestamp();a:=public.stage8_sitemap_reference(k,p,1);x:=extract(epoch from clock_timestamp()-t)*1000;
end if;
if a<>b then raise exception 'Sitemap mismatch %, %',k,p;end if;
insert into stage8_results values(k,p,x,y,a=b,jsonb_array_length(a));
end loop;end loop;
if public.brosura_sitemap_v1('item','ff',2)<>'[]'::jsonb then raise exception 'Unexpected second page';end if;
begin perform public.brosura_sitemap_v1('item','xx',1);raise exception 'Invalid prefix accepted';exception when invalid_parameter_value then null;end;
end$$;
reset role;
select kind,prefix,round(avg(old_ms),2) old_avg_ms,round(avg(new_ms),2) new_avg_ms,bool_and(same) parity,max(row_count) rows from stage8_results group by kind,prefix order by kind,prefix;
rollback;
