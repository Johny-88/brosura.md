-- Stage 3 benchmark: isolated empty staging ONLY. No persistent schema or data changes.
-- Returns EXPLAIN ANALYZE summaries, then rolls back all fixtures and candidate indexes.
begin;
do $$begin if exists(select 1 from public.businesses) or exists(select 1 from public.items) or exists(select 1 from auth.users) then raise exception 'Expected empty isolated staging';end if;end$$;
insert into auth.users(id,aud,role,email,created_at,updated_at) values ('77000000-0000-4000-8000-000000000099','authenticated','authenticated','benchmark-fixture@example.invalid',now(),now());
insert into public.businesses(id,owner_id,slug,name,published,access_status)
select md5('stage3-benchmark-'||g)::uuid,'77000000-0000-4000-8000-000000000099'::uuid,'stage3-bench-'||g,'Stage3 benchmark '||g,true,'active' from generate_series(1,1000) g;
update public.businesses set custom_slug=replace(slug,'bench','alias');
update public.businesses set custom_slug=replace(slug,'bench','custom');
insert into public.items(id,business_id,kind,title_ro,title_ru,price,published,moderation_hidden,deleted_at)
select md5('stage3-benchmark-'||g||'-'||k)::uuid,md5('stage3-benchmark-'||g)::uuid,'product','Stage3 fixture','Stage3 fixture',100,true,false,null from generate_series(1,1000) g cross join generate_series(1,20) k;
analyze public.businesses; analyze public.items;
create temp table stage3_metrics(label text,plan jsonb); grant insert on stage3_metrics to anon;
set local role anon;
do $$declare p json; begin
execute 'explain (analyze,buffers,format json) select id,slug,custom_slug,slug_aliases from public.businesses where published and access_status=''active'' and (slug=''stage3-custom-500'' or custom_slug=''stage3-custom-500'' or slug_aliases @> array[''stage3-custom-500'']::text[])' into p; insert into stage3_metrics values ('lookup_before',p::jsonb);
execute 'explain (analyze,buffers,format json) select id,business_id,title_ro,price from public.items where published and deleted_at is null and not moderation_hidden' into p; insert into stage3_metrics values ('all_items_before',p::jsonb);
execute 'explain (analyze,buffers,format json) select id,business_id,title_ro,price from public.items where published and deleted_at is null and not moderation_hidden and business_id=md5(''stage3-benchmark-500'')::uuid order by id limit 250' into p; insert into stage3_metrics values ('targeted_items',p::jsonb);
end$$;
reset role;
create index stage3_business_custom_slug_idx on public.businesses(custom_slug);
create index stage3_business_aliases_idx on public.businesses using gin(slug_aliases);
analyze public.businesses;
set local role anon;
do $$declare p json; begin
execute 'explain (analyze,buffers,format json) select id,slug,custom_slug,slug_aliases from public.businesses where published and access_status=''active'' and (slug=''stage3-custom-500'' or custom_slug=''stage3-custom-500'' or slug_aliases @> array[''stage3-custom-500'']::text[])' into p; insert into stage3_metrics values ('lookup_after',p::jsonb);
end$$;
reset role;
select label,plan->0->>'Execution Time' as execution_ms,plan->0->>'Planning Time' as planning_ms,plan->0->'Plan'->>'Node Type' as node,plan->0->'Plan'->>'Actual Rows' as rows,plan->0->'Plan'->>'Shared Hit Blocks' as hits,plan->0->'Plan'->>'Shared Read Blocks' as reads from stage3_metrics order by label;
rollback;
