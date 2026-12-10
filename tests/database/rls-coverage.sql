-- Read-only security gate: run against the isolated development database after every migration.
-- Does not depend on Supabase's platform-managed ensure_rls event trigger.
do $$
declare missing text;
begin
  select string_agg(format('%I.%I', n.nspname, c.relname), ', ' order by n.nspname,c.relname)
  into missing
  from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname in ('public','private','homepage_preview_private')
    and c.relkind in ('r','p') and not c.relrowsecurity;
  if missing is not null then
    raise exception 'RLS gate failed: %', missing;
  end if;
end $$;
select count(*) as application_tables, count(*) filter (where c.relrowsecurity) as rls_enabled
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname in ('public','private','homepage_preview_private') and c.relkind in ('r','p');
