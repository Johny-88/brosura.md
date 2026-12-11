-- Isolated staging only. Draft campaigns only; no dispatch/provider calls.
begin;
do $$begin if exists(select 1 from auth.users) or exists(select 1 from public.businesses) then raise exception 'Expected empty staging';end if;end$$;
insert into auth.users(id,aud,role,email,created_at,updated_at) values ('77000000-0000-4000-8000-000000000001','authenticated','authenticated','stage6-campaign-owner@example.invalid',now(),now()),('77000000-0000-4000-8000-000000000002','authenticated','authenticated','stage6-campaign-admin@example.invalid',now(),now());
insert into private.admin_users(user_id) values ('77000000-0000-4000-8000-000000000002');
insert into public.businesses(id,owner_id,slug,name,published,access_status) values ('77000000-0000-4000-8000-000000000011','77000000-0000-4000-8000-000000000001','stage6-campaign-fixture','Campaign fixture',true,'active');
set local role authenticated;
select set_config('request.jwt.claim.sub','77000000-0000-4000-8000-000000000001',true);
do $$begin
 begin perform public.save_business_campaign('77000000-0000-4000-8000-000000000011',null,'Synthetic draft','business',null,null,true,false,null,'Test','','');raise exception 'Standard tier campaign unexpectedly allowed';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claim.sub','77000000-0000-4000-8000-000000000002',true);
select public.business_billing('plan','77000000-0000-4000-8000-000000000011','{"plan":"plus","reason":"synthetic draft permission test"}');
select set_config('request.jwt.claim.sub','77000000-0000-4000-8000-000000000001',true);
do $$declare campaign uuid;begin
 campaign:=public.save_business_campaign('77000000-0000-4000-8000-000000000011',null,'Synthetic draft','business',null,null,true,false,null,'Test','','');
 if not exists(select 1 from public.campaigns where id=campaign and status='draft') then raise exception 'Plus draft failed';end if;
end$$;
select set_config('request.jwt.claim.sub','77000000-0000-4000-8000-000000000002',true);
select public.business_billing('plan','77000000-0000-4000-8000-000000000011','{"plan":"plus","expires_at":"2000-01-01T00:00:00Z","reason":"synthetic expired entitlement"}');
select set_config('request.jwt.claim.sub','77000000-0000-4000-8000-000000000001',true);
do $$begin
 begin perform public.save_business_campaign('77000000-0000-4000-8000-000000000011',null,'Expired draft','business',null,null,true,false,null,'Test','','');raise exception 'Expired plan campaign unexpectedly allowed';exception when insufficient_privilege then null;end;
end$$;
reset role;
rollback;
select 'PASS: Standard and expired Plus denied, active Plus draft permitted; no campaign sent; rollback' as result;