begin;
do $$begin if exists(select 1 from public.businesses) or exists(select 1 from public.items) or exists(select 1 from auth.users) then raise exception 'Expected empty staging';end if;end$$;
insert into auth.users(id,aud,role,email,created_at,updated_at) values ('77000000-0000-4000-8000-000000000099','authenticated','authenticated','discovery-fixture@example.invalid',now(),now());
insert into public.businesses(id,owner_id,slug,name,category_key,published,access_status,brochure_content)
select md5('stage3-discovery-'||g)::uuid,'77000000-0000-4000-8000-000000000099'::uuid,'stage3-discovery-'||g,case when g=1 then 'Cafenea Știință' else 'Stage3 discovery '||g end,case when g%2=0 then 'beauty' else 'other' end,g<>53,case when g=52 then 'suspended' else 'active' end,'{"itemCategories":[{"key":"manual","label":"Îngrijire specială"}]}'::jsonb from generate_series(1,53) g;
insert into public.items(id,business_id,kind,title_ro,title_ru,price,published,moderation_hidden,deleted_at,category)
select md5('stage3-discovery-item-'||g)::uuid,md5('stage3-discovery-'||g)::uuid,'product',case when g=1 then 'Cafea cu lapte' when g=2 then 'SECRETTERM' else 'Fixture' end,case when g=1 then 'Кофе' else 'Тест' end,100,true,g=2,null,case when g=1 then 'manual' else '' end from generate_series(1,53) g;
set local role anon;
do $$declare labels jsonb:='{"other":"Altele Other Другое","beauty":"Frumusețe Beauty Красота"}'; p jsonb; c uuid; n int:=0; seen uuid[]:='{}'; newids uuid[]; begin
loop
 p:=public.brosura_discovery_page_v1(c,24,'all','{}',labels);
 if (p->>'total')::int<>51 then raise exception 'Incorrect public total %',p->>'total';end if;
 select array_agg((b->>'id')::uuid order by b->>'id') into newids from jsonb_array_elements(p->'businesses') b;
 if newids is null then exit;end if;
 if seen && newids then raise exception 'Duplicate page';end if;
 seen:=seen||newids; n:=n+1; c:=newids[cardinality(newids)];
 if not (p->>'has_more')::boolean then exit;end if;
end loop;
if cardinality(seen)<>51 or n<>3 then raise exception 'Incorrect pagination: %, %',cardinality(seen),n;end if;
p:=public.brosura_discovery_page_v1(null,24,'all',array['stiinta','кофе','ingrijire'],labels);
if (p->>'total')::int<>1 or p->'businesses'->0->>'slug'<>'stage3-discovery-1' then raise exception 'Multilingual search incorrect';end if;
p:=public.brosura_discovery_page_v1(null,24,'beauty','{}',labels);
if (p->>'total')::int<>25 then raise exception 'Category mismatch';end if;
p:=public.brosura_discovery_page_v1(null,24,'all',array['secretterm'],labels);
if (p->>'total')::int<>0 then raise exception 'Hidden item leaked through search';end if;
p:=public.brosura_discovery_page_v1(null,24,'all',array['52'],labels);
if (p->>'total')::int<>0 then raise exception 'Suspended business leaked';end if;
begin perform public.brosura_discovery_page_v1(null,51,'all','{}',labels); raise exception 'Unbounded page accepted'; exception when invalid_parameter_value then null;end;
end$$;
reset role;
rollback;
select 'PASS: 53 synthetic businesses; 51 visible, 3 pages, category and multilingual custom-category search, hidden/suspended visibility, bounded request' as result;
