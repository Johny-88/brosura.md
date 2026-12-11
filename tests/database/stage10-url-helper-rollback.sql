-- Regression for deliberately privileged URL availability helper.
begin;
insert into auth.users(id,aud,role,email,created_at,updated_at) values
('a1000000-0000-4000-8000-000000000001','authenticated','authenticated','stage10-url-a@example.invalid',now(),now()),
('a1000000-0000-4000-8000-000000000002','authenticated','authenticated','stage10-url-b@example.invalid',now(),now());
insert into public.businesses(id,owner_id,slug,name,published,access_status) values
('a1000000-0000-4000-8000-000000000011','a1000000-0000-4000-8000-000000000001','stage10-url-a','Fixture A',true,'active'),
('a1000000-0000-4000-8000-000000000012','a1000000-0000-4000-8000-000000000002','stage10-url-b','Fixture B',false,'active');
set local role authenticated;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000001',true);
do $$begin
 if public.brochure_url_available('a1000000-0000-4000-8000-000000000011','stage10-url-a') is distinct from true then raise exception 'Own slug unavailable';end if;
 if public.brochure_url_available('a1000000-0000-4000-8000-000000000011','stage10-url-unused') is distinct from true then raise exception 'Free slug unavailable';end if;
 if public.brochure_url_available('a1000000-0000-4000-8000-000000000011','stage10-url-b') is distinct from false then raise exception 'Reserved slug available';end if;
 if public.brochure_url_available('a1000000-0000-4000-8000-000000000012','stage10-url-unused') is distinct from false then raise exception 'Cross-owner helper access';end if;
 if public.brochure_url_available('a1000000-0000-4000-8000-000000000011','admin') is distinct from false then raise exception 'Reserved route available';end if;
end$$;
reset role;
update public.businesses set access_status='suspended' where id='a1000000-0000-4000-8000-000000000011';
set local role authenticated;
select set_config('request.jwt.claim.sub','a1000000-0000-4000-8000-000000000001',true);
do $$begin
 if public.brochure_url_available('a1000000-0000-4000-8000-000000000011','stage10-url-unused') is distinct from false then raise exception 'Suspended owner access';end if;
end$$;
reset role;
rollback;
select 'PASS: URL availability helper ownership, suspension, reserved route and collision checks' result;
