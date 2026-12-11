-- Run ONLY against the isolated Supabase test project, never production.
-- This transaction uses synthetic identities and rolls back even on success.
begin;
insert into auth.users (id,aud,role,email,created_at,updated_at) values
('77000000-0000-4000-8000-000000000001','authenticated','authenticated','architecture-fixture-1@example.invalid',now(),now()),
('77000000-0000-4000-8000-000000000002','authenticated','authenticated','architecture-fixture-2@example.invalid',now(),now());
insert into public.businesses(id,owner_id,slug,name,published,access_status) values
('77000000-0000-4000-8000-000000000011','77000000-0000-4000-8000-000000000001','architecture-fixture-public','Architecture fixture public',true,'active'),
('77000000-0000-4000-8000-000000000012','77000000-0000-4000-8000-000000000002','architecture-fixture-draft','Architecture fixture draft',false,'active'),
('77000000-0000-4000-8000-000000000013','77000000-0000-4000-8000-000000000002','architecture-fixture-suspended','Architecture fixture suspended',true,'suspended');
insert into public.items(id,business_id,kind,title_ro,title_ru,price,published,moderation_hidden,deleted_at) values
('77000000-0000-4000-8000-000000000021','77000000-0000-4000-8000-000000000011','product','Fixture public','Fixture public',100,true,false,null),
('77000000-0000-4000-8000-000000000022','77000000-0000-4000-8000-000000000011','service','Fixture hidden','Fixture hidden',100,true,true,null),
('77000000-0000-4000-8000-000000000023','77000000-0000-4000-8000-000000000011','service','Fixture archived','Fixture archived',100,false,false,now()),
('77000000-0000-4000-8000-000000000024','77000000-0000-4000-8000-000000000012','product','Fixture draft parent','Fixture draft parent',100,true,false,null),
('77000000-0000-4000-8000-000000000025','77000000-0000-4000-8000-000000000013','product','Fixture suspended parent','Fixture suspended parent',100,true,false,null);
set local role anon;
do $$begin
if (select count(*) from public.businesses where slug like 'architecture-fixture-%')<>1 then raise exception 'Anonymous business visibility failed';end if;
if (select count(*) from public.items where title_ro like 'Fixture %')<>1 then raise exception 'Anonymous item visibility failed';end if;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','77000000-0000-4000-8000-000000000001',true);
do $$declare n integer;begin
if auth.uid() is distinct from '77000000-0000-4000-8000-000000000001'::uuid then raise exception 'Test identity not set';end if;
if (select count(*) from public.businesses where slug='architecture-fixture-draft')<>0 then raise exception 'Cross-owner read allowed';end if;
update public.businesses set name='Architecture fixture updated' where id='77000000-0000-4000-8000-000000000011';get diagnostics n=row_count;if n<>0 then raise exception 'Direct owner edit unexpectedly allowed';end if; perform public.brosura_workspace_v1('77000000-0000-4000-8000-000000000011','business','{"name":"Architecture fixture updated"}'); perform public.brosura_workspace_v1('77000000-0000-4000-8000-000000000011','publish','{"design":{}}');
update public.businesses set name='Forbidden edit' where id='77000000-0000-4000-8000-000000000012';get diagnostics n=row_count;if n<>0 then raise exception 'Cross-owner edit allowed';end if;
end$$;
reset role;
rollback;
select '5 staged row-visibility and owner-permission assertions passed; fixture transaction rolled back' as result;
