begin;
insert into auth.users(id,aud,role,email,created_at,updated_at) values('79000000-0000-4000-8000-000000000001','authenticated','authenticated','release-owner@example.invalid',now(),now()),('79000000-0000-4000-8000-000000000002','authenticated','authenticated','release-other@example.invalid',now(),now());
insert into public.businesses(id,owner_id,slug,name,published,access_status) values('79000000-0000-4000-8000-000000000011','79000000-0000-4000-8000-000000000001','release-guard-fixture','Original',true,'active');
insert into public.items(id,business_id,kind,title_ro,title_ru,price,published) values('79000000-0000-4000-8000-000000000021','79000000-0000-4000-8000-000000000011','product','Original item','Original item',100,true);
set local role authenticated;
select set_config('request.jwt.claim.sub','79000000-0000-4000-8000-000000000001',true);
do $$declare n int; j jsonb;begin
 update public.businesses set name='Bypass' where id='79000000-0000-4000-8000-000000000011';get diagnostics n=row_count;if n<>0 then raise exception 'Owner business bypass';end if;
 update public.items set price=1 where id='79000000-0000-4000-8000-000000000021';get diagnostics n=row_count;if n<>0 then raise exception 'Owner item bypass';end if;
 begin insert into public.items(business_id,kind,title_ro,title_ru,published) values('79000000-0000-4000-8000-000000000011','product','Bypass','Bypass',true);raise exception 'Owner insert bypass';exception when insufficient_privilege then null;end;
 if not public.brochure_url_available('79000000-0000-4000-8000-000000000011','release-guard-fixture') then raise exception 'URL helper regression';end if;
 perform public.brosura_workspace_v1('79000000-0000-4000-8000-000000000011','business','{"name":"Draft name"}');
 perform public.brosura_workspace_v1('79000000-0000-4000-8000-000000000011','item','{"id":"79000000-0000-4000-8000-000000000021","patch":{"price":125}}');
 j:=public.brosura_workspace_v1('79000000-0000-4000-8000-000000000011','new_item','{"patch":{"kind":"service","title_ro":"New service","title_ru":"New service","price":50,"published":true}}');if j->>'id' is null then raise exception 'New draft creation failed';end if;
end$$;
reset role;
set local role anon;
do $$declare j jsonb;begin j:=public.brosura_public_snapshot_v1('release-guard-fixture');if j->'business'->>'name'<>'Original' or jsonb_array_length(j->'items')<>1 or (j->'items'->0->>'price')::numeric<>100 then raise exception 'Draft leak';end if;end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','79000000-0000-4000-8000-000000000002',true);
do $$begin
 begin perform public.brosura_workspace_v1('79000000-0000-4000-8000-000000000011','publish','{"design":{}}');raise exception 'Other account publication';exception when insufficient_privilege then null;end;
 if public.brochure_url_available('79000000-0000-4000-8000-000000000011','release-guard-fixture') then raise exception 'Other account URL helper';end if;
end$$;
select set_config('request.jwt.claim.sub','79000000-0000-4000-8000-000000000001',true);
select public.brosura_workspace_v1('79000000-0000-4000-8000-000000000011','publish','{"design":{}}');
reset role;
insert into private.brosura_stat_budget values('79000000-0000-4000-8000-000000000011','view',date_trunc('minute',statement_timestamp()),599);
set local role anon;
do $$declare j jsonb;begin
 j:=public.brosura_public_snapshot_v1('release-guard-fixture');if j->'business'->>'name'<>'Draft name' or jsonb_array_length(j->'items')<>2 then raise exception 'Publication regression';end if;
 if not public.record_brochure_stat('79000000-0000-4000-8000-000000000011','brochure','','view') then raise exception 'Valid event denied';end if;
 if public.record_brochure_stat('79000000-0000-4000-8000-000000000011','brochure','','view') then raise exception 'Analytics limit bypass';end if;
end$$;
reset role;
rollback;
select 'PASS: direct writes denied; draft and publish; cross-account denied; URL helper; analytics cap' as result;