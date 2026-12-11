-- Isolated staging only. Business field normalization and dynamic labels must preserve v1 results.
begin;
insert into auth.users(id,aud,role,email,created_at,updated_at) values ('99000000-0000-4000-8000-000000000091','authenticated','authenticated','stage9-business-text-fixture@example.invalid',now(),now());
insert into public.businesses(id,owner_id,slug,name,city,description_ro,description_ru,description_en,category_key,published,access_status) values
('99000000-0000-4000-8000-000000000092','99000000-0000-4000-8000-000000000091','stage9-business-text-fixture','Știință O’Connor','Chișinău','stage9desc Café','Кофе','stage9english','beauty',true,'active');
set local role anon;
do $$declare labels jsonb; words text[]; a jsonb; b jsonb;begin
for labels in select unnest(array['{"beauty":"Stage9label Frumusețe","other":"Other"}'::jsonb,'{"beauty":null,"other":"Stage9fallback"}'::jsonb,'{"other":"Stage9fallback"}'::jsonb,'{"beauty":{"word":"Stage9object"},"other":"Other"}'::jsonb]) loop
 for words in select unnest(array['{}','{stiinta}','{oconnor}','{chisinau}','{cafe}','{кофе}','{stage9english}','{stage9label}','{stage9fallback}','{stage9object}','{stage9desc,кофе}','{"stage9desc cafe"}','{stage9missing}'])::text[] loop
  a:=public.brosura_discovery_page_v1(null,24,'all',words,labels);b:=public.brosura_discovery_page_v2(null,24,'all',words,labels);
  if a<>b then raise exception 'Business text parity mismatch %, %',words,labels;end if;
 end loop;
end loop;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','99000000-0000-4000-8000-000000000091',true);
select public.brosura_workspace_v1('99000000-0000-4000-8000-000000000092','business','{"name":"stage9newname","description_ro":"stage9newdesc"}');
reset role;
set local role anon;
do $$begin
if public.brosura_discovery_page_v2(null,24,'all',array['stage9newname'],'{"beauty":"Beauty","other":"Other"}')->>'total'<>'0' then raise exception 'Draft business name leaked';end if;
if public.brosura_discovery_page_v2(null,24,'all',array['oconnor'],'{"beauty":"Beauty","other":"Other"}')->>'total'<>'1' then raise exception 'Published name disappeared';end if;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','99000000-0000-4000-8000-000000000091',true);
select public.brosura_workspace_v1('99000000-0000-4000-8000-000000000092','publish','{"design":{}}');
reset role;
set local role anon;
do $$begin
if public.brosura_discovery_page_v2(null,24,'all',array['stage9newname','stage9newdesc'],'{"beauty":"Beauty","other":"Other"}')->>'total'<>'1' then raise exception 'Published business not searchable';end if;
if public.brosura_discovery_page_v2(null,24,'all',array['oconnor'],'{"beauty":"Beauty","other":"Other"}')->>'total'<>'0' then raise exception 'Stale business searchable';end if;
end$$;
reset role;
rollback;
select 'PASS: 52 v1/v2 comparisons, dynamic labels, multilingual normalization and publication freshness' result;
