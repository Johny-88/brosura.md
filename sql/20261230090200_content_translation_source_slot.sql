begin;

-- A legacy locale column is the storage location, not necessarily the language
-- of the text a business wrote there. Keep the original slot stable when owners
-- add or edit a different locale in the existing workspace.
alter table private.brosura_translation_fields add column source_slot text check (source_slot in ('ro','ru','en'));
create function private.translation_slot(p jsonb,p_preferred text) returns text
language sql immutable set search_path='' as $$
 select case when jsonb_typeof(p)='object' then
  case when p?p_preferred then p_preferred when p?'ro' then 'ro' when p?'ru' then 'ru' when p?'en' then 'en' end
 end
$$;
revoke all on function private.translation_slot(jsonb,text) from public,anon,authenticated,service_role;
update private.brosura_translation_fields f set source_slot=private.translation_slot(f.original,f.source_language);

create or replace function private.translation_original(f private.brosura_translation_fields) returns text
language sql immutable set search_path='' as $$
 select case when jsonb_typeof(f.original)='string' then f.original#>>'{}'
  else f.original->>private.translation_slot(f.original,coalesce(f.source_slot,f.source_language)) end
$$;

create or replace function private.translation_hint(f private.brosura_translation_fields) returns text
language sql immutable set search_path='' as $$
 select coalesce(f.source_language,f.detected_language,
  case when jsonb_typeof(f.original)='object' and (select count(*) from jsonb_object_keys(f.original))>1
   then f.source_slot end)
$$;

create function private.translation_apply_source_revision() returns trigger
language plpgsql set search_path='' as $$
begin
 if tg_op='INSERT' then
  new.source_slot:=private.translation_slot(new.original,new.source_language);
  return new;
 end if;
 if new.source_language is distinct from old.source_language then
  new.source_slot:=private.translation_slot(new.original,coalesce(new.source_language,old.source_slot));
 else
  new.source_slot:=private.translation_slot(new.original,old.source_slot);
 end if;
 if new.original is distinct from old.original then
  new.edit_version:=gen_random_uuid();
 end if;
 if private.translation_original(new) is distinct from private.translation_original(old)
  or new.source_language is distinct from old.source_language
 then
  new.revision:=gen_random_uuid();
  new.detected_language:=null;
  new.automatic:='{}';
  new.state:=case when new.original='null'::jsonb then 'ready' else 'pending' end;
  new.attempts:=0;
  new.lease:=null;
  new.charged:=false;
  new.due:=now();
 elsif new.original is distinct from old.original and old.state in ('ready','failed')
  and cardinality(private.translation_targets(new))>0
 then
  new.state:='pending';
  new.attempts:=0;
  new.lease:=null;
  new.charged:=false;
  new.due:=now();
 end if;
 return new;
end $$;
revoke all on function private.translation_apply_source_revision() from public,anon,authenticated,service_role;
-- Trigger name sorts before translation_index_field, which reads the resulting source and revisions.
create trigger translation_apply_source_revision before insert or update of original,source_language
 on private.brosura_translation_fields for each row execute function private.translation_apply_source_revision();

create or replace function private.translation_sync(p_business uuid,p_item uuid,p_row jsonb) returns void
language plpgsql set search_path='' as $$
begin
 with fields as materialized (select * from private.translation_inventory(p_row,p_item is not null)),
 upsert as (
  insert into private.brosura_translation_fields as f(business_id,item_id,path,original,searchable)
   select p_business,p_item,s.path,s.original,s.searchable from fields s
   on conflict(business_id,item_id,path) do update set original=excluded.original,searchable=excluded.searchable
   where f.original is distinct from excluded.original or f.searchable is distinct from excluded.searchable
 )
 update private.brosura_translation_fields f set original='null'
 where f.business_id=p_business and f.item_id is not distinct from p_item and f.original<>'null'::jsonb
 and not exists(select 1 from fields s where f.path=s.path);
end $$;
commit;
