-- Staging only; synthetic accounts and all mutations roll back.
begin;
-- Fixture IDs and slugs are reserved; any collision aborts the transaction. Existing staging data is preserved.
insert into auth.users(id,aud,role,email,created_at,updated_at) select ('77000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'authenticated','authenticated','stage6-role-'||n||'@example.invalid',now(),now() from generate_series(1,4)n;
insert into private.admin_users(user_id) values ('77000000-0000-4000-8000-000000000004');
insert into public.businesses(id,owner_id,slug,name,published,access_status) values
('77000000-0000-4000-8000-000000000011','77000000-0000-4000-8000-000000000001','stage6-owner-fixture','Owner fixture',true,'active'),
('77000000-0000-4000-8000-000000000012','77000000-0000-4000-8000-000000000002','stage6-other-fixture','Other fixture',false,'active');
insert into public.items(id,business_id,kind,title_ro,title_ru,price,published,moderation_hidden) values
('77000000-0000-4000-8000-000000000021','77000000-0000-4000-8000-000000000011','product','Visible product','Visible product',100,true,false),
('77000000-0000-4000-8000-000000000022','77000000-0000-4000-8000-000000000012','product','Private product','Private product',100,false,false);
insert into public.brochure_design_drafts(business_id,design) values ('77000000-0000-4000-8000-000000000012','{}');
insert into public.saved_selections(user_id,target_key,kind) values ('77000000-0000-4000-8000-000000000002','stage6-owner-fixture','favorite');
set local role authenticated;
select set_config('request.jwt.claim.sub','77000000-0000-4000-8000-000000000001',true);
do $$declare n int;j jsonb;begin
 if public.is_brochure_admin() then raise exception 'Owner has admin privileges';end if;
 if (select count(*) from public.businesses where slug in ('stage6-owner-fixture','stage6-other-fixture'))<>1 or (select count(*) from public.items where id in ('77000000-0000-4000-8000-000000000021','77000000-0000-4000-8000-000000000022'))<>1 or exists(select 1 from public.brochure_design_drafts where business_id='77000000-0000-4000-8000-000000000012') then raise exception 'Cross-owner private read';end if;
 update public.businesses set name='Owner updated' where id='77000000-0000-4000-8000-000000000011';get diagnostics n=row_count;if n<>0 then raise exception 'Direct owner update unexpectedly allowed';end if; perform public.brosura_workspace_v1('77000000-0000-4000-8000-000000000011','business','{"name":"Owner updated"}');
 update public.items set price=125 where id='77000000-0000-4000-8000-000000000021';get diagnostics n=row_count;if n<>0 then raise exception 'Direct owner product update unexpectedly allowed';end if; perform public.brosura_workspace_v1('77000000-0000-4000-8000-000000000011','item','{"id":"77000000-0000-4000-8000-000000000021","patch":{"price":125}}'); perform public.brosura_workspace_v1('77000000-0000-4000-8000-000000000011','publish','{"design":{}}');
 update public.items set price=1 where id='77000000-0000-4000-8000-000000000022';get diagnostics n=row_count;if n<>0 then raise exception 'Cross-owner update allowed';end if;
 insert into public.brochure_design_drafts(business_id,design) values ('77000000-0000-4000-8000-000000000011','{"inside":"editorial"}') on conflict(business_id) do update set design=excluded.design;
 begin insert into public.brochure_design_drafts(business_id,design) values ('77000000-0000-4000-8000-000000000012','{}') on conflict(business_id) do update set design=excluded.design;raise exception 'Cross-owner design write allowed';exception when insufficient_privilege then null;end;
 j:=public.business_billing('get','77000000-0000-4000-8000-000000000011','{}');
 if j->>'effective_plan'<>'standard' or (j->>'can_campaign')::boolean is distinct from false or jsonb_typeof(j->'ledger')<>'array' then raise exception 'Base tier entitlement mismatch %',j;end if;
 begin perform public.business_billing('get','77000000-0000-4000-8000-000000000012','{}');raise exception 'Cross-owner billing read allowed';exception when insufficient_privilege then null;end;
 begin perform public.business_billing('plan','77000000-0000-4000-8000-000000000011','{"plan":"plus","reason":"fixture"}');raise exception 'Self upgrade allowed';exception when insufficient_privilege then null;end;
 begin update public.businesses set access_status='suspended' where id='77000000-0000-4000-8000-000000000011';get diagnostics n=row_count;if n<>0 then raise exception 'Owner status change allowed';end if;exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claim.sub','77000000-0000-4000-8000-000000000003',true);
do $$declare n int;begin
 if public.is_brochure_admin() or exists(select 1 from public.saved_selections) then raise exception 'Consumer privilege leak';end if;
 insert into public.saved_selections(user_id,target_key,kind) values (auth.uid(),'stage6-owner-fixture','favorite'),(auth.uid(),'stage6-owner-fixture','web');
 if (select count(*) from public.saved_selections)<>2 then raise exception 'Consumer selection write failed';end if;
 begin insert into public.saved_selections(user_id,target_key,kind) values ('77000000-0000-4000-8000-000000000002','stage6-owner-fixture','web');raise exception 'Other user write allowed';exception when insufficient_privilege then null;end;
 delete from public.saved_selections where user_id='77000000-0000-4000-8000-000000000002';get diagnostics n=row_count;if n<>0 then raise exception 'Other user deletion allowed';end if;
 perform public.save_visitor_interests(array['accessories','accounting','agriculture']);
 if public.get_visitor_interests() is null then raise exception 'Interests not saved';end if;
 update public.businesses set name='Consumer edit' where id='77000000-0000-4000-8000-000000000011';get diagnostics n=row_count;if n<>0 then raise exception 'Consumer business update allowed';end if;
end$$;
select set_config('request.jwt.claim.sub','77000000-0000-4000-8000-000000000004',true);
do $$declare j jsonb;begin
 if not public.is_brochure_admin() or (select count(*) from public.businesses where slug in ('stage6-owner-fixture','stage6-other-fixture'))<>2 then raise exception 'Admin membership/read failed';end if;
 j:=public.business_billing('plan','77000000-0000-4000-8000-000000000011','{"plan":"plus","reason":"synthetic role test"}');
 if j->>'effective_plan'<>'plus' or (j->>'can_campaign')::boolean is distinct from true then raise exception 'Admin upgrade failed %',j;end if;
 j:=public.business_billing('status','77000000-0000-4000-8000-000000000011','{"status":"suspended","reason":"synthetic role test"}');
 if j->>'access_status'<>'suspended' or (j->>'can_campaign')::boolean is distinct from false then raise exception 'Suspension entitlement incorrect %',j;end if;
end$$;
reset role;
set local role anon;
do $$begin
 if exists(select 1 from public.businesses where slug in ('stage6-owner-fixture','stage6-other-fixture')) or exists(select 1 from public.items where id in ('77000000-0000-4000-8000-000000000021','77000000-0000-4000-8000-000000000022')) then raise exception 'Suspended or draft data exposed';end if;
 if public.brosura_public_snapshot_v1('stage6-owner-fixture')->>'status'<>'missing' then raise exception 'Public cache leak after suspension';end if;
 if public.brosura_sitemap_v1('business','77',1)::text like '%stage6-owner-fixture%' or public.brosura_sitemap_v1('business','77',1)::text like '%stage6-other-fixture%' or public.brosura_sitemap_v1('item','77',1)::text like '%stage6-owner-fixture%' or public.brosura_sitemap_v1('item','77',1)::text like '%stage6-other-fixture%' then raise exception 'Sitemap leak after suspension';end if;
end$$;
reset role;
rollback;
select 'PASS: owner, consumer, administrator, tier permissions, suspension and public data isolation; rollback' as result;