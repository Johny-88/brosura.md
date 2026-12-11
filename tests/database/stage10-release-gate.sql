-- Read-only release gate. Run ONLY after all ten architecture migrations on the intended target.
-- Does not change data, schema, Auth, notifications, or indexing.
do $$
declare bad text; r record; f oid; n int;
begin
 select string_agg(nspname||'.'||relname,', ') into bad
 from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where nspname in ('public','private','homepage_preview_private') and relkind in ('r','p') and not relrowsecurity;
 if bad is not null then raise exception 'RLS missing: %',bad;end if;
 for r in select * from (values
 ('public.brosura_discovery_page_v1(uuid,integer,text,text[],jsonb)',true,true),
 ('public.brosura_discovery_page_v2(uuid,integer,text,text[],jsonb)',true,true),
 ('public.brosura_public_snapshot_v1(text,uuid)',true,false),
 ('public.brosura_sitemap_v1(text,text,integer)',true,false),
 ('public.brosura_workspace_v1(uuid,text,jsonb)',false,true)
 ) as t(signature,anon_allowed,auth_allowed) loop
 f:=to_regprocedure(r.signature);
 if f is null then raise exception 'Missing RPC %',r.signature;end if;
 if (select prosecdef or not coalesce('search_path=""'=any(proconfig),false) from pg_proc where oid=f) then raise exception 'Unexpected RPC privileges/search path %',r.signature;end if;
 if has_function_privilege('anon',f,'execute') is distinct from r.anon_allowed or has_function_privilege('authenticated',f,'execute') is distinct from r.auth_allowed then raise exception 'Unexpected grant %',r.signature;end if;
 end loop;
 if has_table_privilege('anon','public.brosura_workspace_drafts','select,insert,update,delete') then raise exception 'Anonymous draft access';end if;
 if not has_table_privilege('authenticated','public.brosura_workspace_drafts','select') then raise exception 'Owner draft grant missing';end if;
 if has_table_privilege('anon','private.brochure_url_registry','select') or has_table_privilege('authenticated','private.brochure_url_registry','select') then raise exception 'URL registry exposed';end if;
 if has_function_privilege('anon','public.brochure_url_available(uuid,text)','execute') or not has_function_privilege('authenticated','public.brochure_url_available(uuid,text)','execute') then raise exception 'URL availability grant incorrect';end if;
 if (select count(*) from public.businesses b left join public.brosura_public_revisions rev on rev.business_id=b.id where rev.business_id is null)>0 then raise exception 'Missing public revision';end if;
 select count(*) into n from information_schema.columns where table_schema='public' and is_generated='ALWAYS' and ((table_name='items' and column_name in ('brosura_title_search','brosura_category_search')) or (table_name='businesses' and column_name in ('brosura_category_map','brosura_business_search')));
 if n<>4 then raise exception 'Missing generated search columns: %',n;end if;
end$$;
select 'PASS: release schema, RLS, RPC role grants, draft isolation, generated search columns and public revision coverage' as result;
