-- Run only on isolated development database. Never production.
-- All synthetic records are removed by transaction rollback.
begin;
insert into auth.users(id,aud,role,email,created_at,updated_at) values ('77000000-0000-4000-8000-000000000099','authenticated','authenticated','pagination-fixture@example.invalid',now(),now());
insert into public.businesses(id,owner_id,slug,name,published,access_status)
select md5('stage3-business-'||g)::uuid,'77000000-0000-4000-8000-000000000099'::uuid,'stage3-fixture-'||g,'Stage3 fixture '||g,g%5<>0,'active' from generate_series(1,100) g;
insert into public.items(id,business_id,kind,title_ro,title_ru,price,published,moderation_hidden,deleted_at)
select md5('stage3-item-'||g||'-'||k)::uuid,md5('stage3-business-'||g)::uuid,'product','Stage3 fixture '||g||'-'||k,'Stage3 fixture',100,true,k%5=0,null from generate_series(1,100) g cross join generate_series(1,50) k;
set local role anon;
do $$declare c uuid:='00000000-0000-0000-0000-000000000000'; n int; total int:=0; last_id uuid; pages int:=0; begin
if (select count(*) from public.businesses where published and access_status='active' and slug like 'stage3-fixture-%')<>80 then raise exception 'Expected 80 public businesses';end if;
if (select count(*) from public.items where published and deleted_at is null and not moderation_hidden and business_id in (select id from public.businesses where slug like 'stage3-fixture-%'))<>3200 then raise exception 'Expected 3200 public items';end if;
loop
 select count(*), (array_agg(id order by id desc))[1] into n,last_id from (select id from public.items where published and deleted_at is null and not moderation_hidden and business_id in (select id from public.businesses where slug like 'stage3-fixture-%') and id>c order by id asc limit 250) p;
 exit when n=0;
 if last_id<=c then raise exception 'Cursor did not advance';end if;
 total:=total+n; c:=last_id; pages:=pages+1;
end loop;
if total<>3200 or pages<>13 then raise exception 'Pagination lost rows: %, pages %',total,pages;end if;
end$$;
reset role;
rollback;
select 'PASS: 100 businesses / 5000 items; anonymous 80 businesses / 3200 items; 13 cursor pages; rolled back' as result;
