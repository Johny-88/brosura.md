begin;
-- Reserved synthetic ids; don't touch existing staging user data.
insert into auth.users(id,aud,role,email,created_at,updated_at) values ('77000000-0000-4000-8000-000000000071','authenticated','authenticated','draft-fixture-a@example.invalid',now(),now()),('77000000-0000-4000-8000-000000000072','authenticated','authenticated','draft-fixture-b@example.invalid',now(),now());
insert into public.businesses(id,owner_id,slug,name,published,access_status) values
('77000000-0000-4000-8000-000000000073','77000000-0000-4000-8000-000000000071','workspace-fixture-a','Original name',false,'active'),
('77000000-0000-4000-8000-000000000074','77000000-0000-4000-8000-000000000072','workspace-fixture-b','Other owner',true,'active');
create temp table workspace_test(id uuid);grant select,insert on workspace_test to authenticated,anon;
set local role authenticated;
select set_config('request.jwt.claim.sub','77000000-0000-4000-8000-000000000071',true);
do $$declare v jsonb;begin
 v:=public.brosura_workspace_v1('77000000-0000-4000-8000-000000000073','business','{"name":"Draft name","custom_slug":"workspace-fixture-renamed","brochure_content":{"about":{"ro":"Private draft"}}}');
 if v->>'name'<>'Draft name' then raise exception 'Business draft response';end if;
 v:=public.brosura_workspace_v1('77000000-0000-4000-8000-000000000073','new_item','{"patch":{"kind":"product","title_ro":"Draft product","title_ru":"Draft product","price":100,"published":true}}');
 if v->>'id' is null or (v->>'published')::boolean is distinct from true then raise exception 'Invalid item draft response %',v;end if;
 insert into workspace_test values ((v->>'id')::uuid);
 v:=public.brosura_workspace_v1('77000000-0000-4000-8000-000000000073','get');
 if v->'business'->>'name'<>'Draft name' or jsonb_array_length(v->'items')<>1 or (v->'business'->>'published')::boolean is distinct from false then raise exception 'Draft reload failed';end if;
 begin perform public.brosura_workspace_v1('77000000-0000-4000-8000-000000000074','business','{"name":"unauthorized"}');raise exception 'Cross-owner draft write';exception when insufficient_privilege then null;end;
end$$;
reset role;
set local role anon;
do $$begin
 if public.brosura_public_snapshot_v1('workspace-fixture-a')->>'status'<>'missing' or public.brosura_public_snapshot_v1('workspace-fixture-renamed')->>'status'<>'missing' then raise exception 'Unpublished draft visible';end if;
 if exists(select 1 from public.items where id=(select id from workspace_test)) then raise exception 'Draft item exposed';end if;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','77000000-0000-4000-8000-000000000071',true);
do $$declare v jsonb;begin
 v:=public.brosura_workspace_v1('77000000-0000-4000-8000-000000000073','publish','{"design":{"inside":"editorial"}}');
 if (v->>'published')::boolean is distinct from true or v->>'slug'<>'workspace-fixture-renamed' then raise exception 'Publish failed %',v;end if;
 perform public.brosura_workspace_v1('77000000-0000-4000-8000-000000000073','business','{"name":"Second draft"}');
 perform public.brosura_workspace_v1('77000000-0000-4000-8000-000000000073','item',jsonb_build_object('id',(select id from workspace_test),'patch',jsonb_build_object('price',125)));
end$$;
reset role;
set local role anon;
do $$declare v jsonb;begin
 v:=public.brosura_public_snapshot_v1('workspace-fixture-renamed');
 if v->'business'->>'name'<>'Draft name' or (v->'items'->0->>'price')::numeric<>100 then raise exception 'Pending edit changed published content %',v;end if;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','77000000-0000-4000-8000-000000000071',true);
select public.brosura_workspace_v1('77000000-0000-4000-8000-000000000073','publish','{"design":{"inside":"bloom"}}');
reset role;
set local role anon;
do $$declare v jsonb;begin
 v:=public.brosura_public_snapshot_v1('workspace-fixture-renamed');
 if v->'business'->>'name'<>'Second draft' or (v->'items'->0->>'price')::numeric<>125 or v->'business'->'design'->>'inside'<>'bloom' then raise exception 'Republish failed';end if;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','77000000-0000-4000-8000-000000000071',true);
do $$declare v jsonb;begin
 v:=public.brosura_workspace_v1('77000000-0000-4000-8000-000000000073','new_item','{"patch":{"kind":"service","title_ro":"New service","title_ru":"New service","price":50,"published":true}}');
 insert into workspace_test values ((v->>'id')::uuid);
 perform public.brosura_workspace_v1('77000000-0000-4000-8000-000000000073','reorder',jsonb_build_object('ids',(select jsonb_agg(id order by id) from workspace_test)));
 perform public.brosura_workspace_v1('77000000-0000-4000-8000-000000000073','item',jsonb_build_object('id',(select id from public.items where business_id='77000000-0000-4000-8000-000000000073' and title_ro='Draft product'),'patch',jsonb_build_object('published',false,'deleted_at',now())));
end$$;
reset role;
set local role anon;
do $$declare v jsonb;begin
 v:=public.brosura_public_snapshot_v1('workspace-fixture-renamed');
 if jsonb_array_length(v->'items')<>1 or v->'items'->0->>'title_ro'<>'Draft product' then raise exception 'Pending delete/new service changed public contents';end if;
 if has_table_privilege('anon','public.brosura_workspace_drafts','select') then raise exception 'Anonymous draft access';end if;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','77000000-0000-4000-8000-000000000071',true);
select public.brosura_workspace_v1('77000000-0000-4000-8000-000000000073','publish','{"design":{"inside":"bloom"}}');
reset role;
set local role anon;
do $$declare v jsonb;begin
 v:=public.brosura_public_snapshot_v1('workspace-fixture-renamed');
 if jsonb_array_length(v->'items')<>1 or v->'items'->0->>'title_ro'<>'New service' then raise exception 'Draft delete/add publication failed';end if;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','77000000-0000-4000-8000-000000000071',true);
do $$begin
 perform public.brosura_workspace_v1('77000000-0000-4000-8000-000000000073','business','{"custom_slug":"workspace-fixture-b","name":"Conflict pending"}');
 begin perform public.brosura_workspace_v1('77000000-0000-4000-8000-000000000073','publish','{"design":{}}');raise exception 'Conflicting URL accepted';exception when unique_violation then null;end;
end$$;
reset role;
set local role anon;
do $$declare v jsonb;begin
 v:=public.brosura_public_snapshot_v1('workspace-fixture-renamed');
 if v->'business'->>'name'<>'Second draft' or jsonb_array_length(v->'items')<>1 then raise exception 'Partial publish after conflict';end if;
end$$;
reset role;
rollback;
select 'PASS: first publish, republish, private draft, isolation, pending add/delete/reorder, failed URL conflict atomicity; rollback' as result;