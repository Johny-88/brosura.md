-- Isolated staging only. All synthetic data rolled back.
begin;
do $$begin if exists(select 1 from public.businesses where id::text like '77%') or exists(select 1 from public.items where id::text like '88%') then raise exception 'Fixture shard collision; choose unused shard';end if;end$$;
create temp table sitemap_baseline(inventory jsonb);grant select,insert on sitemap_baseline to anon;
set local role anon;insert into sitemap_baseline values(public.brosura_sitemap_v1('index'));reset role;
insert into auth.users(id,aud,role,email,created_at,updated_at) values ('77000000-0000-4000-8000-000000000001','authenticated','authenticated','sitemap-fixture@example.invalid',now(),now());
insert into public.businesses(id,owner_id,slug,name,published,access_status) values
('77000000-0000-4000-8000-000000000011','77000000-0000-4000-8000-000000000001','seo-original','SEO fixture',true,'active'),
('77000000-0000-4000-8000-000000000012','77000000-0000-4000-8000-000000000001','seo-draft','SEO draft',false,'active'),
('77000000-0000-4000-8000-000000000013','77000000-0000-4000-8000-000000000001','seo-suspended','SEO suspended',true,'suspended');
update public.businesses set custom_slug='seo-current' where slug='seo-original';
insert into public.items(id,business_id,kind,title_ro,title_ru,price,published,moderation_hidden,deleted_at) values
('88000000-0000-4000-8000-000000000021','77000000-0000-4000-8000-000000000011','product','Public product','Public product',100,true,false,null),
('88000000-0000-4000-8000-000000000022','77000000-0000-4000-8000-000000000011','service','Public service','Public service',50,true,false,null),
('88000000-0000-4000-8000-000000000023','77000000-0000-4000-8000-000000000011','product','Hidden','Hidden',100,true,true,null),
('88000000-0000-4000-8000-000000000024','77000000-0000-4000-8000-000000000011','product','Deleted','Deleted',100,false,false,now()),
('88000000-0000-4000-8000-000000000025','77000000-0000-4000-8000-000000000012','product','Draft parent','Draft parent',100,true,false,null),
('88000000-0000-4000-8000-000000000026','77000000-0000-4000-8000-000000000013','product','Suspended parent','Suspended parent',100,true,false,null);
set local role anon;
do $$declare inv jsonb;begin
 inv:=public.brosura_sitemap_v1('index');
 if (select coalesce(jsonb_agg(x order by x->>'kind'), '[]') from jsonb_array_elements(inv) x where x->>'prefix'=case when x->>'kind'='business' then '77' else '88' end)<> '[{"kind":"business","prefix":"77","count":1},{"kind":"item","prefix":"88","count":2}]'::jsonb then raise exception 'Bad inventory %',inv;end if;
 if public.brosura_sitemap_v1('business','77',1)<>'["/seo-current"]'::jsonb then raise exception 'Canonical business shard incorrect';end if;
 if public.brosura_sitemap_v1('item','88',1)<>'["/seo-current/88000000-0000-4000-8000-000000000021","/seo-current/88000000-0000-4000-8000-000000000022"]'::jsonb then raise exception 'Public item shard incorrect';end if;
 if public.brosura_sitemap_v1('item','88',2)<>'[]'::jsonb then raise exception 'Empty page incorrect';end if;
 begin perform public.brosura_sitemap_v1('item','xx',1);raise exception 'Invalid prefix accepted';exception when invalid_parameter_value then null;end;
end$$;
reset role;
update public.businesses set access_status='suspended' where slug='seo-original';
set local role anon;
do $$begin if public.brosura_sitemap_v1('index')<>(select inventory from sitemap_baseline) or public.brosura_sitemap_v1('item','88',1)<>'[]'::jsonb then raise exception 'Suspension not reflected';end if;end$$;
reset role;
rollback;
select 'PASS: canonical slugs, public products/services, hidden/deleted/draft/suspended exclusions, bounds and fresh withdrawal; rollback' as result;