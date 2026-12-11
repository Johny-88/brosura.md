-- Isolated staging only; all fixtures and their revision changes roll back.
begin;
insert into auth.users(id,aud,role,email,created_at,updated_at) values
('77000000-0000-4000-8000-000000000001','authenticated','authenticated','snapshot-fixture@example.invalid',now(),now());
insert into public.businesses(id,owner_id,slug,name,published,access_status) values
('77000000-0000-4000-8000-000000000011','77000000-0000-4000-8000-000000000001','snapshot-fixture','Snapshot fixture',true,'active'),
('77000000-0000-4000-8000-000000000012','77000000-0000-4000-8000-000000000001','snapshot-hidden','Hidden fixture',false,'active');
insert into public.items(id,business_id,kind,title_ro,title_ru,price,published,moderation_hidden) values
('77000000-0000-4000-8000-000000000021','77000000-0000-4000-8000-000000000011','product','Public product','Public product',100,true,false),
('77000000-0000-4000-8000-000000000022','77000000-0000-4000-8000-000000000011','product','Hidden product','Hidden product',100,true,true);
create temp table snapshot_test(label text primary key, revision uuid);grant select,insert,update on snapshot_test to anon,authenticated;
set local role anon;
do $$declare s jsonb;r uuid;begin
 s:=public.brosura_public_snapshot_v1('snapshot-fixture');
 if s->>'status'<>'full' or jsonb_array_length(s->'items')<>1 or s->'business' ? 'owner_id' then raise exception 'Public snapshot incorrect';end if;
 r:=(s->>'revision')::uuid;insert into snapshot_test values('initial',r);
 s:=public.brosura_public_snapshot_v1('snapshot-fixture',r);
 if s->>'status'<>'unchanged' or s ? 'business' or s ? 'items' then raise exception 'Conditional response incorrect';end if;
 if public.brosura_public_snapshot_v1('snapshot-hidden')->>'status'<>'missing' then raise exception 'Draft leaked';end if;
 if (select count(*) from public.brosura_public_revisions where business_id in ('77000000-0000-4000-8000-000000000011','77000000-0000-4000-8000-000000000012'))<>1 then raise exception 'Hidden revision leaked';end if;
 if has_table_privilege('anon','public.brosura_public_revisions','INSERT') or has_table_privilege('authenticated','public.brosura_public_revisions','UPDATE') then raise exception 'Revision writes exposed';end if;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','77000000-0000-4000-8000-000000000001',true);
update public.items set price=120,offer_price=90,offer_ends_at=now()+interval '1 day' where id='77000000-0000-4000-8000-000000000021';
reset role;
set local role anon;
do $$declare s jsonb;r uuid;begin
 select revision into r from snapshot_test where label='initial';
 s:=public.brosura_public_snapshot_v1('snapshot-fixture',r);
 if s->>'status'<>'full' or (s->'items'->0->>'price')::numeric<>120 or (s->'items'->0->>'offer_price')::numeric<>90 then raise exception 'Owner price edit did not invalidate';end if;
 insert into snapshot_test values('edited',(s->>'revision')::uuid);
end$$;
reset role;
update public.businesses set name='Updated name',design='{"inside":"editorial"}'::jsonb where slug='snapshot-fixture';
set local role anon;
do $$declare s jsonb;begin
 s:=public.brosura_public_snapshot_v1('snapshot-fixture',(select revision from snapshot_test where label='edited'));
 if s->>'status'<>'full' or s->'business'->>'name'<>'Updated name' then raise exception 'Design/name update did not invalidate';end if;
 insert into snapshot_test values('design',(s->>'revision')::uuid);
end$$;
reset role;
update public.items set moderation_hidden=true where id='77000000-0000-4000-8000-000000000021';
set local role anon;
do $$declare s jsonb;begin
 s:=public.brosura_public_snapshot_v1('snapshot-fixture',(select revision from snapshot_test where label='design'));
 if s->>'status'<>'full' or jsonb_array_length(s->'items')<>0 then raise exception 'Hidden item still cached';end if;
 insert into snapshot_test values('moderated',(s->>'revision')::uuid);
end$$;
reset role;
insert into public.items(id,business_id,kind,title_ro,title_ru,price,published,moderation_hidden) values
('77000000-0000-4000-8000-000000000023','77000000-0000-4000-8000-000000000011','service','Added service','Added service',50,true,false);
set local role anon;
do $$declare s jsonb;begin
 s:=public.brosura_public_snapshot_v1('snapshot-fixture',(select revision from snapshot_test where label='moderated'));
 if s->>'status'<>'full' or jsonb_array_length(s->'items')<>1 then raise exception 'New service did not invalidate';end if;
 insert into snapshot_test values('added',(s->>'revision')::uuid);
end$$;
reset role;
delete from public.items where id='77000000-0000-4000-8000-000000000023';
set local role anon;
do $$declare s jsonb;begin
 s:=public.brosura_public_snapshot_v1('snapshot-fixture',(select revision from snapshot_test where label='added'));
 if s->>'status'<>'full' or jsonb_array_length(s->'items')<>0 then raise exception 'Deleted service did not invalidate';end if;
 insert into snapshot_test values('deleted',(s->>'revision')::uuid);
end$$;
reset role;
update public.businesses set custom_slug='snapshot-new-url' where slug='snapshot-fixture';
set local role anon;
do $$declare s jsonb;begin
 if public.brosura_public_snapshot_v1('snapshot-fixture',(select revision from snapshot_test where label='deleted'))->>'status'<>'missing' then raise exception 'Old URL still visible';end if;
 s:=public.brosura_public_snapshot_v1('snapshot-new-url');
 if s->>'status'<>'full' then raise exception 'New URL missing';end if;
 insert into snapshot_test values('renamed',(s->>'revision')::uuid);
end$$;
reset role;
update public.businesses set access_status='suspended' where slug='snapshot-fixture';
set local role anon;
do $$begin
 if public.brosura_public_snapshot_v1('snapshot-new-url',(select revision from snapshot_test where label='renamed'))->>'status'<>'missing' then raise exception 'Suspended business served from cache';end if;
 if (select count(*) from public.brosura_public_revisions where business_id in ('77000000-0000-4000-8000-000000000011','77000000-0000-4000-8000-000000000012'))<>0 then raise exception 'Suspended revision visible';end if;
end$$;
reset role;
update public.businesses set access_status='active',published=false where slug='snapshot-fixture';
set local role anon;
do $$begin if public.brosura_public_snapshot_v1('snapshot-new-url')->>'status'<>'missing' then raise exception 'Unpublished business visible';end if;end$$;
reset role;
rollback;
select 'PASS: snapshot, unchanged revision, owner edit, design, moderation, insert, delete, custom URL, suspension, unpublish, grants and RLS; rolled back' as result;
