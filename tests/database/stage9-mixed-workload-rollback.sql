-- Stage 9: sequential mixed-workload baseline on isolated staging ONLY.
-- Uses transaction rollback, synthetic reserved fixture IDs and no production data writes.
-- This is a DB service-time benchmark, NOT a concurrent HTTP load test.
begin;
set local statement_timeout='90s';
set local lock_timeout='5s';
insert into auth.users(id,aud,role,email,created_at,updated_at) values
('99000000-0000-4000-8000-000000000099','authenticated','authenticated','stage9-load-fixture@example.invalid',now(),now());
insert into public.businesses(id,owner_id,slug,name,category_key,published,access_status,brochure_content)
select md5('stage9-load-business-'||g)::uuid,'99000000-0000-4000-8000-000000000099'::uuid,'stage9-load-'||g,'Stage9 fixture '||g,case when g%2=0 then 'beauty' else 'other' end,g%23<>0,case when g%31=0 then 'suspended' else 'active' end,'{"itemCategories":[{"key":"manual","label":"Fixture category"}]}'::jsonb
from generate_series(1,1000) g;
insert into public.items(id,business_id,kind,title_ro,title_ru,price,published,moderation_hidden,deleted_at,category)
select md5('stage9-load-item-'||g||'-'||j)::uuid,md5('stage9-load-business-'||g)::uuid,case when j%5=0 then 'service' else 'product' end,
case when g=1 and j=1 then 'stage9needle' else 'Fixture product '||j end,'Тест '||j,100,j%17<>0 and j%29<>0,j%19=0,case when j%29=0 then now() else null end,'manual'
from generate_series(1,1000) g cross join generate_series(1,30) j;
analyze public.businesses;analyze public.items;
create temporary table stage9_metrics(operation text,elapsed_ms double precision,payload_bytes int);
grant select,insert on stage9_metrics to anon,authenticated;
create temporary table stage9_state(revision uuid);
grant select,insert on stage9_state to anon,authenticated;
set local role anon;
do $$declare t timestamptz; d jsonb; n int; op text; labels jsonb:='{"other":"Other Altele","beauty":"Beauty Frumusețe"}'; rev uuid; slug text; begin
for n in 1..20 loop
 for op in select unnest(array['discovery','category','search_common','search_rare','search_missing','snapshot_full','snapshot_validated','snapshot_missing','sitemap_item','sitemap_index']) loop
  slug:='stage9-load-'||(n*2+1);
  if (n*2+1)%23=0 or (n*2+1)%31=0 then slug:='stage9-load-1';end if;
  if op='snapshot_validated' then rev:=(public.brosura_public_snapshot_v1(slug)->>'revision')::uuid;end if;
  t:=clock_timestamp();
  case op
   when 'discovery' then d:=public.brosura_discovery_page_v2(null,24,'all','{}',labels);
   when 'category' then d:=public.brosura_discovery_page_v2(null,24,'beauty','{}',labels);
   when 'search_common' then d:=public.brosura_discovery_page_v2(null,24,'all',array['fixture'],labels);
   when 'search_rare' then d:=public.brosura_discovery_page_v2(null,24,'all',array['stage9needle'],labels);
   when 'search_missing' then d:=public.brosura_discovery_page_v2(null,24,'all',array['stage9absentword'],labels);
   when 'snapshot_full' then d:=public.brosura_public_snapshot_v1(slug);
   when 'snapshot_validated' then d:=public.brosura_public_snapshot_v1(slug,rev);
   when 'snapshot_missing' then d:=public.brosura_public_snapshot_v1('stage9-load-23');
   when 'sitemap_item' then d:=public.brosura_sitemap_v1('item','ab',1);
   when 'sitemap_index' then d:=public.brosura_sitemap_v1('index');
  end case;
  insert into stage9_metrics values(op,extract(epoch from clock_timestamp()-t)*1000,octet_length(d::text));
  if op in ('discovery','category','search_common') and jsonb_array_length(d->'businesses')<>24 then raise exception 'Wrong page size %',op;end if;
  if op='search_rare' and ((d->>'total')::int<>1 or d->'businesses'->0->>'slug'<>'stage9-load-1') then raise exception 'Rare search mismatch';end if;
  if op='search_missing' and (d->>'total')::int<>0 then raise exception 'Missing search mismatch';end if;
  if op='snapshot_full' and (d->>'status'<>'full' or jsonb_array_length(d->'items')<>27) then raise exception 'Snapshot mismatch %',slug;end if;
  if op='snapshot_validated' and (d->>'status'<>'unchanged' or d?'items') then raise exception 'Cache validation mismatch';end if;
  if op='snapshot_missing' and d->>'status'<>'missing' then raise exception 'Draft parent leaked';end if;
 end loop;
end loop;
insert into stage9_state values ((public.brosura_public_snapshot_v1('stage9-load-1')->>'revision')::uuid);
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','99000000-0000-4000-8000-000000000099',true);
do $$declare t timestamptz; d jsonb; n int; bid uuid:=md5('stage9-load-business-1')::uuid; iid uuid; begin
for n in 1..10 loop
 t:=clock_timestamp();d:=public.brosura_workspace_v1(bid,'get');
 insert into stage9_metrics values('owner_workspace_get',extract(epoch from clock_timestamp()-t)*1000,octet_length(d::text));
 if jsonb_array_length(d->'items')<>29 then raise exception 'Owner workspace count mismatch';end if;
end loop;
for iid in select id from public.items where business_id=bid and published and not moderation_hidden and deleted_at is null order by id loop
 t:=clock_timestamp();d:=public.brosura_workspace_v1(bid,'item',jsonb_build_object('id',iid,'patch',jsonb_build_object('price',125)));
 insert into stage9_metrics values('owner_save_item_draft',extract(epoch from clock_timestamp()-t)*1000,octet_length(d::text));
end loop;
end$$;
reset role;
set local role anon;
do $$declare d jsonb;begin
 d:=public.brosura_public_snapshot_v1('stage9-load-1',(select revision from stage9_state));
 if d->>'status'<>'unchanged' then raise exception 'Draft modified published revision';end if;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','99000000-0000-4000-8000-000000000099',true);
do $$declare t timestamptz; d jsonb; begin
 t:=clock_timestamp();d:=public.brosura_workspace_v1(md5('stage9-load-business-1')::uuid,'publish','{"design":{}}');
 insert into stage9_metrics values('owner_publish_27_items',extract(epoch from clock_timestamp()-t)*1000,octet_length(d::text));
 if d->>'published'<>'true' or (d->>'skipped')::int<>0 then raise exception 'Publish failed';end if;
end$$;
reset role;
set local role anon;
do $$declare d jsonb;begin
 d:=public.brosura_public_snapshot_v1('stage9-load-1',(select revision from stage9_state));
 if d->>'status'<>'full' or jsonb_array_length(d->'items')<>27 or exists(select 1 from jsonb_array_elements(d->'items') i where (i->>'price')::numeric<>125) then raise exception 'Publication snapshot mismatch';end if;
end$$;
reset role;
select operation,count(*) samples,round(avg(elapsed_ms)::numeric,2) avg_ms,
round(percentile_cont(0.95) within group(order by elapsed_ms)::numeric,2) p95_ms,
round(max(elapsed_ms)::numeric,2) max_ms,round(avg(payload_bytes)) mean_json_bytes
from stage9_metrics group by operation order by operation;
rollback;
