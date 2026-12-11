-- Isolated staging, rollback-only. Validate category edge cases and draft/publish freshness.
begin;
insert into auth.users(id,aud,role,email,created_at,updated_at) values ('99000000-0000-4000-8000-000000000081','authenticated','authenticated','stage9-category-fixture@example.invalid',now(),now());
insert into public.businesses(id,owner_id,slug,name,published,access_status,brochure_content) values
('99000000-0000-4000-8000-000000000082','99000000-0000-4000-8000-000000000081','stage9-category-fixture','Stage9 example',true,'active','{"itemCategories":[{"key":"stage9raw","label":"Știință Кофе"},{"key":"stage9raw","label":"stage9duplicate"},{"key":"stage9empty","label":""},{"key":"stage9empty","label":"stage9ignored"},{"key":"stage9number","label":1},{"key":"stage9number","label":"stage9text"}]}');
insert into public.items(id,business_id,kind,title_ro,title_ru,price,published,category) values
('99000000-0000-4000-8000-000000000083','99000000-0000-4000-8000-000000000082','product','Stage9 item','Тест',100,true,'stage9raw'),
('99000000-0000-4000-8000-000000000084','99000000-0000-4000-8000-000000000082','product','Stage9 item','Тест',100,true,'stage9empty'),
('99000000-0000-4000-8000-000000000085','99000000-0000-4000-8000-000000000082','product','Stage9 item','Тест',100,true,'stage9number');
set local role anon;
do $$declare labels jsonb:='{"other":"Other"}'; w text; a jsonb; b jsonb;begin
for w in select unnest(array['stiinta','кофе','stage9raw','stage9duplicate','stage9empty','stage9ignored','stage9number','stage9text','stage9absent']) loop
 a:=public.brosura_discovery_page_v1(null,24,'all',array[w],labels);b:=public.brosura_discovery_page_v2(null,24,'all',array[w],labels);
 if a<>b then raise exception 'Category parity mismatch %',w;end if;
end loop;
if public.brosura_discovery_page_v2(null,24,'all',array['stiinta','кофе'],labels)->>'total'<>'1' then raise exception 'Multilingual search mismatch';end if;
if public.brosura_discovery_page_v2(null,24,'all',array['stage9empty'],labels)->>'total'<>'1' then raise exception 'Empty label fallback failed';end if;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','99000000-0000-4000-8000-000000000081',true);
select public.brosura_workspace_v1('99000000-0000-4000-8000-000000000082','business','{"brochure_content":{"itemCategories":[{"key":"stage9raw","label":"stage9renamed"}]}}');
reset role;
set local role anon;
do $$begin
if public.brosura_discovery_page_v2(null,24,'all',array['stage9renamed'],'{"other":"Other"}')->>'total'<>'0' then raise exception 'Draft category leaked';end if;
if public.brosura_discovery_page_v2(null,24,'all',array['stiinta'],'{"other":"Other"}')->>'total'<>'1' then raise exception 'Published category disappeared';end if;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','99000000-0000-4000-8000-000000000081',true);
select public.brosura_workspace_v1('99000000-0000-4000-8000-000000000082','publish','{"design":{}}');
reset role;
set local role anon;
do $$begin
if public.brosura_discovery_page_v2(null,24,'all',array['stage9renamed'],'{"other":"Other"}')->>'total'<>'1' then raise exception 'Published category not searchable';end if;
if public.brosura_discovery_page_v2(null,24,'all',array['stiinta'],'{"other":"Other"}')->>'total'<>'0' then raise exception 'Stale category searchable';end if;
end$$;
reset role;
rollback;
select 'PASS: first-label parity, multilingual, blank/invalid labels, draft privacy and publish freshness' result;
