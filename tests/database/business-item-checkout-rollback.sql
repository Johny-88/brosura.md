-- Run only on an isolated database after the checkout migration. Rolls back all fixtures.
begin;
insert into auth.users(id,aud,role,email,created_at,updated_at) values
('77000000-0000-4000-8000-000000000091','authenticated','authenticated','checkout-fixture-a@example.invalid',now(),now()),
('77000000-0000-4000-8000-000000000092','authenticated','authenticated','checkout-fixture-b@example.invalid',now(),now());
insert into public.businesses(id,owner_id,slug,name,published,access_status) values
('77000000-0000-4000-8000-000000000093','77000000-0000-4000-8000-000000000091','checkout-fixture-a','Checkout fixture',true,'active');
create temp table checkout_test(key text,id uuid);
grant select,insert on checkout_test to authenticated;
set local role authenticated;
select set_config('request.jwt.claim.sub','77000000-0000-4000-8000-000000000091',true);
do $$declare v jsonb;begin
 v:=public.brosura_workspace_v1('77000000-0000-4000-8000-000000000093','new_item','{"patch":{"kind":"product","title_ro":"Draft product","title_ru":"Draft product","price":100,"published":true,"destination_url":"https://shop.example.invalid/pay?id=product&currency=MDL"}}');
 if v->>'destination_url' is distinct from 'https://shop.example.invalid/pay?id=product&currency=MDL' then raise exception 'Product checkout draft not saved';end if;
 insert into checkout_test values ('product',(v->>'id')::uuid);
 v:=public.brosura_workspace_v1('77000000-0000-4000-8000-000000000093','new_item','{"patch":{"kind":"service","title_ro":"Draft service","title_ru":"Draft service","price":50,"published":true,"destination_url":"https://shop.example.invalid/pay/service"}}');
 if v->>'destination_url' is distinct from 'https://shop.example.invalid/pay/service' then raise exception 'Service checkout draft not saved';end if;
 insert into checkout_test values ('service',(v->>'id')::uuid);
 begin
  perform public.brosura_workspace_v1('77000000-0000-4000-8000-000000000093','item',jsonb_build_object('id',(select id from checkout_test where key='product'),'patch',jsonb_build_object('destination_url','http://shop.example.invalid/pay')));
  raise exception 'Non-HTTPS link accepted';
 exception when check_violation then if sqlerrm<>'BROSURA_INVALID_CHECKOUT_URL' then raise;end if;end;
 begin
  perform public.brosura_workspace_v1('77000000-0000-4000-8000-000000000093','item',jsonb_build_object('id',(select id from checkout_test where key='product'),'patch',jsonb_build_object('description_ro','https://shop.example.invalid/pay')));
  raise exception 'Ordinary text link accepted';
 exception when check_violation then if sqlerrm<>'BROSURA_EXTERNAL_LINK' then raise;end if;end;
end $$;
select set_config('request.jwt.claim.sub','77000000-0000-4000-8000-000000000092',true);
do $$begin
 begin
  perform public.brosura_workspace_v1('77000000-0000-4000-8000-000000000093','item',jsonb_build_object('id',(select id from checkout_test where key='product'),'patch',jsonb_build_object('destination_url','https://shop.example.invalid/pay/other')));
  raise exception 'Cross-owner change accepted';
 exception when insufficient_privilege then null;end;
end $$;
reset role;
set local role anon;
do $$begin
 if jsonb_array_length(public.brosura_public_snapshot_v1('checkout-fixture-a')->'items') is distinct from 0 then raise exception 'Draft checkout links are public';end if;
end $$;
reset role;set local role authenticated;
select set_config('request.jwt.claim.sub','77000000-0000-4000-8000-000000000091',true);
select public.brosura_workspace_v1('77000000-0000-4000-8000-000000000093','publish','{"design":{"inside":"bloom"}}');
reset role;set local role anon;
do $$declare v jsonb:=public.brosura_public_snapshot_v1('checkout-fixture-a');begin
 if jsonb_array_length(v->'items') is distinct from 2 then raise exception 'Published item count mismatch';end if;
 if not exists(select 1 from jsonb_array_elements(v->'items') x where x->>'kind'='product' and x->>'destination_url'='https://shop.example.invalid/pay?id=product&currency=MDL') then raise exception 'Published product URL missing';end if;
 if not exists(select 1 from jsonb_array_elements(v->'items') x where x->>'kind'='service' and x->>'destination_url'='https://shop.example.invalid/pay/service') then raise exception 'Published service URL missing';end if;
end $$;
reset role;set local role authenticated;
select set_config('request.jwt.claim.sub','77000000-0000-4000-8000-000000000091',true);
select public.brosura_workspace_v1('77000000-0000-4000-8000-000000000093','item',jsonb_build_object('id',(select id from checkout_test where key='product'),'patch',jsonb_build_object('destination_url',null)));
select public.brosura_workspace_v1('77000000-0000-4000-8000-000000000093','publish','{"design":{"inside":"bloom"}}');
reset role;set local role anon;
do $$declare v jsonb:=public.brosura_public_snapshot_v1('checkout-fixture-a');begin
 if not exists(select 1 from jsonb_array_elements(v->'items') x where x->>'kind'='product' and x->>'destination_url' is null) then raise exception 'Disabled link persisted';end if;
end $$;
reset role;
rollback;
select 'PASS: owner checkout links, validation, private draft, publication, removal, rollback' as result;