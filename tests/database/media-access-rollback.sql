begin;
insert into auth.users(id,aud,role,email,created_at,updated_at) values
('78000000-0000-4000-8000-000000000001','authenticated','authenticated','media-fixture-a@example.invalid',now(),now()),
('78000000-0000-4000-8000-000000000002','authenticated','authenticated','media-fixture-b@example.invalid',now(),now());
insert into public.businesses(id,owner_id,slug,name,published,access_status) values
('78000000-0000-4000-8000-000000000011','78000000-0000-4000-8000-000000000001','media-fixture-private','Media fixture',false,'active'),
('78000000-0000-4000-8000-000000000012','78000000-0000-4000-8000-000000000002','media-fixture-other','Other fixture',true,'active');
create temp table media_fixture(k text primary key,url text);grant select on media_fixture to anon,authenticated;
insert into media_fixture select x,'https://qynruylnpbfahlswarbe.supabase.co/storage/v1/object/public/brochure-images/'||x from (select '78000000-0000-4000-8000-000000000001/78000000-0000-4000-8000-000000000011/78000000-0000-4000-8000-00000000002'||g||'.png' x from generate_series(1,4) g)t;
update public.businesses set logo_url=(select url from media_fixture where k like '%021.png') where id='78000000-0000-4000-8000-000000000011';
set local role anon;
do $$begin
 if exists(select 1 from media_fixture where public.brosura_media_visible(k)) then raise exception 'Unpublished media accessible';end if;
 if public.brosura_media_visible('../x') or public.brosura_media_visible(null) or has_function_privilege('anon','public.brosura_media_owner_access(text)','EXECUTE') then raise exception 'Invalid path or anonymous owner access';end if;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','78000000-0000-4000-8000-000000000001',true);
do $$begin if exists(select 1 from media_fixture where not public.brosura_media_owner_access(k)) then raise exception 'Owner denied';end if;end$$;
select set_config('request.jwt.claim.sub','78000000-0000-4000-8000-000000000002',true);
do $$begin if exists(select 1 from media_fixture where public.brosura_media_owner_access(k)) then raise exception 'Cross-owner media access';end if;end$$;
reset role;
update public.businesses set published=true,design=jsonb_build_object('banner',(select url from media_fixture where k like '%022.png')),brochure_content=jsonb_build_object('gallery',jsonb_build_array((select url from media_fixture where k like '%023.png'))) where id='78000000-0000-4000-8000-000000000011';
insert into public.items(id,business_id,kind,title_ro,title_ru,price,published,image_url) values
('78000000-0000-4000-8000-000000000031','78000000-0000-4000-8000-000000000011','product','Image fixture','Image fixture',100,false,(select url from media_fixture where k like '%024.png'));
set local role anon;
do $$begin if (select count(*) from media_fixture where public.brosura_media_visible(k))<>3 then raise exception 'Published profile/design/gallery or draft item visibility incorrect';end if;end$$;
reset role;
update public.items set published=true where id='78000000-0000-4000-8000-000000000031';
set local role anon;
do $$begin if (select count(*) from media_fixture where public.brosura_media_visible(k))<>4 then raise exception 'Published item not visible';end if;end$$;
reset role;
update public.items set moderation_hidden=true where id='78000000-0000-4000-8000-000000000031';
set local role anon;
do $$begin if (select count(*) from media_fixture where public.brosura_media_visible(k))<>3 then raise exception 'Hidden item media leaked';end if;end$$;
reset role;
update public.businesses set access_status='suspended' where id='78000000-0000-4000-8000-000000000011';
set local role anon;
do $$begin if exists(select 1 from media_fixture where public.brosura_media_visible(k)) then raise exception 'Suspended media visible';end if;end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','78000000-0000-4000-8000-000000000001',true);
do $$begin if exists(select 1 from media_fixture where public.brosura_media_owner_access(k)) then raise exception 'Suspended owner media access';end if;end$$;
reset role;
rollback;
select 'PASS: publication-aware media helper; owner, cross-owner, anonymous, unpublished, published, hidden and suspended roles; rolled back' as result;
