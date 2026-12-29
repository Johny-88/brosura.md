begin;

-- Source fields and owner overrides are private. Published JSON reads go through scoped RPCs.
create table private.brosura_translation_control (
 singleton boolean primary key default true check (singleton),
 enabled boolean not null default false,
 monthly_units bigint not null default 0 check (monthly_units between 0 and 1000000000),
 business_daily_units int not null default 0 check (business_daily_units between 0 and 5000000),
 unit_price_micros_per_million bigint not null default 0 check (unit_price_micros_per_million between 0 and 1000000000),
 monthly_spend_micros bigint not null default 0 check (monthly_spend_micros between 0 and 10000000000),
 paused_until timestamptz
);
insert into private.brosura_translation_control default values;

create table private.brosura_translation_terms (
 business_id uuid primary key references public.businesses(id) on delete cascade,
 terms text[] not null default '{}'
);
create table private.brosura_translation_fields (
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.businesses(id) on delete cascade,
 item_id uuid references public.items(id) on delete cascade,
 path text[] not null,
 original jsonb not null,
 searchable boolean not null,
 revision uuid not null default gen_random_uuid(),
 edit_version uuid not null default gen_random_uuid(),
 source_language text check (source_language in ('ro','ru','en')),
 detected_language text check (detected_language in ('ro','ru','en')),
 automatic jsonb not null default '{}',
 manual jsonb not null default '{}',
 search_text text not null default '',
 due timestamptz not null default now(),
 attempts smallint not null default 0,
 state text not null default 'pending' check (state in ('pending','working','ready','failed')),
 lease uuid,
 charged boolean not null default false,
 unique nulls not distinct (business_id,item_id,path)
);
create index brosura_translation_ready on private.brosura_translation_fields (due,id) where state in ('pending','working');
create index brosura_translation_item on private.brosura_translation_fields (item_id) where item_id is not null;

create table private.brosura_translation_usage (
 month date primary key,
 units bigint not null default 0,
 spend_numerator bigint not null default 0
);
create table private.brosura_translation_daily (
 business_id uuid not null references public.businesses(id) on delete cascade,
 day date not null,
 units bigint not null default 0,
 primary key (business_id,day)
);
alter table private.brosura_translation_control enable row level security;
alter table private.brosura_translation_terms enable row level security;
alter table private.brosura_translation_fields enable row level security;
alter table private.brosura_translation_usage enable row level security;
alter table private.brosura_translation_daily enable row level security;
revoke all on private.brosura_translation_control,private.brosura_translation_terms,private.brosura_translation_fields,
 private.brosura_translation_usage,private.brosura_translation_daily from public,anon,authenticated;

create function private.translation_object(p jsonb) returns jsonb language sql immutable set search_path='' as $$
 select case when jsonb_typeof(p)='object' then p else '{}'::jsonb end
$$;
create function private.translation_array(p jsonb) returns jsonb language sql immutable set search_path='' as $$
 select case when jsonb_typeof(p)='array' then p else '[]'::jsonb end
$$;
create function private.translation_copy(p jsonb) returns jsonb language sql immutable set search_path='' as $$
 select case when jsonb_typeof(p)='string' and btrim(p#>>'{}')<>'' then p
 when jsonb_typeof(p)='object' then (
  select jsonb_object_agg(key,value) from jsonb_each(p)
  where key in ('ro','ru','en') and jsonb_typeof(value)='string' and btrim(value#>>'{}')<>''
 ) end
$$;

-- Public editable text inventory. Keep in step with the shared renderer when adding fields.
create function private.translation_inventory(p jsonb,p_item boolean)
returns table(path text[],original jsonb,searchable boolean)
language sql immutable set search_path='' as $$
 with flat as (
  select array[k] path,jsonb_build_object('ro',p->(k||'_ro'),'ru',p->(k||'_ru'),'en',p->(k||'_en')) val,true searchable
  from unnest(case when p_item then array['title','description'] else array['headline','description'] end) k
 ), categories as (
  select distinct on (x->>'key') array['@category',x->>'key'] path,x->'label' val,true searchable
  from jsonb_array_elements(private.translation_array(p#>'{brochure_content,itemCategories}')) with ordinality as c(x,n)
  where not p_item and length(x->>'key') between 1 and 100 order by x->>'key',n
 ), notes as (
  select array['item_note'] path,p->'item_note' note where p_item and jsonb_typeof(p->'item_note')='object'
  union all
  select array['item_note', (n-1)::text],x
  from jsonb_array_elements(private.translation_array(p->'item_note')) with ordinality as a(x,n) where p_item and n<=10
  union all
  select array['item_note','additionalNotes',(n-1)::text],x
  from jsonb_array_elements(private.translation_array(p#>'{item_note,additionalNotes}')) with ordinality as a(x,n) where p_item and n<=10
 ), all_fields as (
  select * from flat
  union all select * from categories
  union all select array['@category',p->>'category'],p->'category',true
   where p_item and btrim(p->>'category')<>''
  union all select array['brochure_content',k],p#>array['brochure_content',k],true
   from unnest(array['about','announcement']) k where not p_item
  union all select array['contact_details','slogan'],p#>'{contact_details,slogan}',true where not p_item
  union all select array['design','templateText',k],v,true
   from jsonb_each(private.translation_object(p#>'{design,templateText}')) as a(k,v)
   where not p_item and k in ('announcement','section_announcement','coverTitle','coverCategory','coverSubtitle','coverCity','coverContact','coverContact2','coverYear','coverExtra','coverVertical','coverSpec','coverBadge','stampTop','stampMiddle','stampBottom')
  union all select array['design','customTextBlocks',block,k],v->k,true
   from jsonb_each(private.translation_object(p#>'{design,customTextBlocks}')) as a(block,v)
   cross join unnest(array['title','text']) k
   where not p_item and block ~ '^custom-text-[a-zA-Z0-9_-]{1,64}$'
  union all select array['brochure_content','announcements',(n-1)::text],x,true
   from jsonb_array_elements(private.translation_array(p#>'{brochure_content,announcements}')) with ordinality as a(x,n)
   where not p_item and jsonb_typeof(x)='string'
  union all select array['brochure_content','announcements',(n-1)::text,k],x->k,true
   from jsonb_array_elements(private.translation_array(p#>'{brochure_content,announcements}')) with ordinality as a(x,n)
   cross join unnest(array['title','text','description']) k where not p_item
  union all select array['brochure_content','comparisons',(n-1)::text,k],x->k,false
   from jsonb_array_elements(private.translation_array(p#>'{brochure_content,comparisons}')) with ordinality as a(x,n)
   cross join unnest(array['title','description','caption']) k where not p_item and n<=10
  union all select array['brochure_content','gallery',(n-1)::text,k],x->k,false
   from jsonb_array_elements(private.translation_array(p#>'{brochure_content,gallery}')) with ordinality as a(x,n)
   cross join unnest(array['title','description','caption','alt']) k where not p_item and n<=30
  union all select path||k,note->k,false from notes cross join unnest(array['label','text','allergens']) k
   where coalesce(note->'allergensOnly','false'::jsonb)<>'true'::jsonb or k='allergens'
 )
 select f.path,c.value,f.searchable from all_fields f
 cross join lateral (select private.translation_copy(f.val) value) c where c.value is not null
$$;

create function private.translation_original(f private.brosura_translation_fields) returns text
language sql immutable set search_path='' as $$
 select case when jsonb_typeof(f.original)='string' then f.original#>>'{}'
 else coalesce(f.original->>f.source_language,f.original->>'ro',f.original->>'ru',f.original->>'en') end
$$;
create function private.translation_hint(f private.brosura_translation_fields) returns text
language sql immutable set search_path='' as $$
 select coalesce(f.source_language,f.detected_language,
  case when jsonb_typeof(f.original)='object' and (select count(*) from jsonb_object_keys(f.original))>1
   then case when f.original?'ro' then 'ro' when f.original?'ru' then 'ru' else 'en' end end)
$$;
create function private.translation_values(f private.brosura_translation_fields) returns jsonb
language sql immutable set search_path='' as $$
 with basis as (
  select private.translation_hint(f) source, private.translation_original(f) original
 ), translated as (
  select l,case
   when l=source then original
   when f.manual->l->>'revision'=f.revision::text then f.manual->l->>'text'
   when f.original->>l is not null and (source is null or f.original->>l<>original) then f.original->>l
   else f.automatic->>l
  end copy
  from basis cross join unnest(array['ro','ru','en']) l
 )
 select coalesce(jsonb_object_agg(l,copy) filter(where copy is not null),'{}'::jsonb) from translated
$$;
create function private.translation_targets(f private.brosura_translation_fields) returns text[]
language sql immutable set search_path='' as $$
 select array(select l from unnest(array['ro','ru','en']) l
  where l is distinct from private.translation_hint(f)
  and not (f.manual->l->>'revision' is not distinct from f.revision::text)
  and not (f.original->>l is not null and f.original->>l<>private.translation_original(f))
  and not f.automatic?l)
$$;

create function private.translation_refresh_search(f private.brosura_translation_fields) returns text
language sql stable set search_path='' as $$
 select case when f.searchable then public.brosura_discovery_normalize_v1(coalesce((
  select string_agg(e.value,' ') from jsonb_each_text(private.translation_values(f)) e
 ),'')) else '' end
$$;
create function private.translation_index_field() returns trigger
language plpgsql set search_path='' as $$
begin
 new.search_text:=private.translation_refresh_search(new);
 return new;
end $$;
create trigger translation_index_field before insert or update of original,revision,source_language,detected_language,automatic,manual
on private.brosura_translation_fields for each row execute function private.translation_index_field();

create function private.translation_sync(p_business uuid,p_item uuid,p_row jsonb) returns void
language plpgsql set search_path='' as $$
begin
 with fields as materialized (select * from private.translation_inventory(p_row,p_item is not null)),
 upsert as (
  insert into private.brosura_translation_fields as f(business_id,item_id,path,original,searchable)
   select p_business,p_item,s.path,s.original,s.searchable from fields s
   on conflict(business_id,item_id,path) do update set
    original=excluded.original,searchable=excluded.searchable,revision=gen_random_uuid(),edit_version=gen_random_uuid(),
    detected_language=null,automatic='{}',attempts=0,lease=null,charged=false,state='pending',due=now()
   where f.original is distinct from excluded.original or f.searchable is distinct from excluded.searchable
 )
 update private.brosura_translation_fields f set original='null',automatic='{}',revision=gen_random_uuid(),edit_version=gen_random_uuid(),
  detected_language=null,attempts=0,lease=null,charged=false,state='ready'
 where f.business_id=p_business and f.item_id is not distinct from p_item and f.original<>'null'::jsonb
 and not exists(select 1 from fields s where f.path=s.path);
end $$;

create function private.translation_source_change() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='businesses' then
  if new.published is distinct from true or new.access_status is distinct from 'active' then return new; end if;
  if tg_op='UPDATE' and new.published is not distinct from old.published and new.access_status is not distinct from old.access_status
   and row(new.description_ro,new.description_ru,new.description_en,new.headline_ro,new.headline_ru,new.headline_en,new.design,new.brochure_content,new.contact_details)
    is not distinct from row(old.description_ro,old.description_ru,old.description_en,old.headline_ro,old.headline_ru,old.headline_en,old.design,old.brochure_content,old.contact_details)
  then return new; end if;
  perform private.translation_sync(new.id,null,to_jsonb(new));
 else
  if tg_op='UPDATE' and new.business_id<>old.business_id then
   delete from private.brosura_translation_fields where business_id=old.business_id and item_id=old.id;
  end if;
  if tg_op='UPDATE' and row(new.published,new.deleted_at,new.moderation_hidden,new.business_id,new.title_ro,new.title_ru,new.title_en,new.description_ro,new.description_ru,new.description_en,new.item_note,new.category)
   is not distinct from row(old.published,old.deleted_at,old.moderation_hidden,old.business_id,old.title_ro,old.title_ru,old.title_en,old.description_ro,old.description_ru,old.description_en,old.item_note,old.category)
  then return new; end if;
  if new.published and new.deleted_at is null and not new.moderation_hidden then
   perform private.translation_sync(new.business_id,new.id,to_jsonb(new)||
    case when exists(
     select 1 from public.businesses b cross join lateral jsonb_array_elements(private.translation_array(b.brochure_content->'itemCategories')) c
     where b.id=new.business_id and c->>'key'=new.category and btrim(c->>'label')<>''
    ) then '{"category":null}'::jsonb else '{}'::jsonb end);
  end if;
 end if;
 return new;
end $$;
create trigger zz_brosura_translation_business after insert or update on public.businesses
 for each row execute function private.translation_source_change();
create trigger zz_brosura_translation_item after insert or update on public.items
 for each row execute function private.translation_source_change();

create function private.translation_visible(p_business uuid,p_item uuid) returns boolean
language sql stable set search_path='' as $$
 select exists(select 1 from public.businesses b where b.id=p_business and b.published and b.access_status='active' and
  (p_item is null or exists(select 1 from public.items i where i.id=p_item and i.business_id=b.id and i.published and not i.moderation_hidden and i.deleted_at is null)))
$$;

-- Only consumers of a current published snapshot can see these strings.
create function private.translation_public_payload(p_business uuid,p_items uuid[],p_source boolean default false) returns jsonb
language sql stable set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('item',f.item_id,'path',f.path,'values',v.val) ||
  case when p_source then jsonb_build_object('original',f.original) else '{}' end order by f.id),'[]'::jsonb)
 from private.brosura_translation_fields f
 cross join lateral (select private.translation_values(f) val) v
 where f.business_id=p_business and (f.item_id is null or f.item_id=any(p_items))
 and f.original<>'null'::jsonb and (f.automatic<>'{}' or f.manual<>'{}' or f.source_language is not null or f.detected_language is not null)
 and v.val<>'{}' and private.translation_visible(f.business_id,f.item_id)
$$;
create function public.brosura_content_translations(p_business_ids uuid[],p_item_ids uuid[])
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if p_business_ids is null or cardinality(p_business_ids)>30 or p_item_ids is null or cardinality(p_item_ids)>2500 then
  raise exception 'Invalid translation scope' using errcode='22023';
 end if;
 return coalesce((select jsonb_object_agg(b,private.translation_public_payload(b,p_item_ids))
  from (select distinct unnest(p_business_ids) b) ids where private.translation_visible(b,null)),'{}'::jsonb);
end $$;

create function private.translation_touch(p_business uuid) returns void
language sql set search_path='' as $$
 insert into public.brosura_public_revisions(business_id,revision)
 select id,gen_random_uuid() from public.businesses where id=p_business
 on conflict(business_id) do update set revision=excluded.revision
$$;

-- Read/source/manual/regenerate operations use the same canonical ownership and active status as publication.
create function public.brosura_manage_translations(p_business uuid,p_action text,p_data jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare b public.businesses%rowtype; f private.brosura_translation_fields; l text; v text; q text;
begin
 if auth.uid() is null then raise exception 'Not permitted' using errcode='42501'; end if;
 select * into b from public.businesses where id=p_business and owner_id=auth.uid()
  and access_status='active' for share;
 if not found then raise exception 'Not permitted' using errcode='42501'; end if;
 if p_action='preview' then
  return private.translation_public_payload(b.id,array(select id from public.items where business_id=b.id
   and published and not moderation_hidden and deleted_at is null order by id limit 5000),true);
 end if;
 if p_action='list' then
  q:=left(btrim(coalesce(p_data->>'query','')),120);
  return jsonb_build_object('terms',coalesce((select to_jsonb(terms) from private.brosura_translation_terms where business_id=b.id),'[]'),
   'rows',coalesce((select jsonb_agg(to_jsonb(s) order by s.id) from (
    select x.id,x.revision,x.edit_version,x.item_id,x.path,x.original,x.source_language,private.translation_hint(x) language,
     private.translation_original(x) source,x.automatic,x.manual,private.translation_values(x) translations,x.state,
     coalesce(nullif(i.title_ro,''),nullif(i.title_ru,''),i.title_en) item_title
    from private.brosura_translation_fields x left join public.items i on i.id=x.item_id
    where x.business_id=b.id and x.original<>'null'::jsonb and private.translation_visible(b.id,x.item_id)
     and (nullif(p_data->>'after','') is null or x.id>(p_data->>'after')::uuid)
     and (q='' or strpos(lower(private.translation_original(x)),lower(q))>0
      or strpos(lower(concat_ws(' ',i.title_ro,i.title_ru,i.title_en)),lower(q))>0)
    order by x.id limit 21
   ) s),'[]'));
 end if;
 if p_action='terms' then
  if jsonb_typeof(p_data->'terms') is distinct from 'array' or jsonb_array_length(p_data->'terms')>30
   or exists(select 1 from jsonb_array_elements(p_data->'terms') t where jsonb_typeof(t)<>'string' or length(btrim(t#>>'{}')) not between 1 and 100)
  then raise exception 'Invalid protected terms' using errcode='22023'; end if;
  insert into private.brosura_translation_terms(business_id,terms)
   values(b.id,array(select distinct btrim(t) from jsonb_array_elements_text(p_data->'terms') t order by btrim(t)))
   on conflict(business_id) do update set terms=excluded.terms;
  return 'true';
 end if;

 select * into f from private.brosura_translation_fields x where x.id=(p_data->>'id')::uuid and x.business_id=b.id
  and x.original<>'null'::jsonb and private.translation_visible(b.id,x.item_id) for update;
 if not found then raise exception 'Not permitted' using errcode='42501'; end if;
 if f.edit_version is distinct from (p_data->>'version')::uuid then raise exception 'Content changed' using errcode='40001'; end if;
 l:=p_data->>'language';
 if p_action='source' and (l is null or l in ('ro','ru','en')) then
  if l is not distinct from f.source_language then return 'true'; end if;
  update private.brosura_translation_fields set source_language=l,detected_language=null,automatic='{}',edit_version=gen_random_uuid(),
   state='pending',lease=null,charged=false,attempts=0,due=now()
   where id=f.id;
 elsif p_action='manual' and l in ('ro','ru','en') and l is distinct from private.translation_hint(f) then
  v:=btrim(p_data->>'text');
  if v is null or length(v) not between 1 and 12000 then raise exception 'Invalid translation' using errcode='22023'; end if;
  if private.launch_text_has_link(v) then raise exception 'BROSURA_EXTERNAL_LINK' using errcode='23514'; end if;
  update private.brosura_translation_fields set manual=jsonb_set(manual,array[l],jsonb_build_object('text',v,'revision',f.revision)),
   edit_version=gen_random_uuid(),attempts=case when state='working' then attempts else 0 end,
   state=case when state='working' then state else 'pending' end,
   due=case when state='working' then due else now() end where id=f.id;
 elsif p_action='regenerate' then
  -- A manual translation remains the public value until its owner explicitly replaces it.
  update private.brosura_translation_fields set automatic='{}',edit_version=gen_random_uuid(),state='pending',lease=null,charged=false,attempts=0,due=now()
   where id=f.id and (state in ('ready','failed') or (state='pending' and due>now()));
 elsif p_action='use_automatic' and l in ('ro','ru','en') and f.manual?l then
  update private.brosura_translation_fields set manual=manual-l,edit_version=gen_random_uuid(),state='pending',attempts=0,lease=null,charged=false,due=now()
   where id=f.id;
 else
  raise exception 'Invalid translation action' using errcode='22023';
 end if;
 perform private.translation_touch(b.id);
 return 'true';
end $$;

create function public.brosura_translation_worker(p_action text,p_data jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 ctl private.brosura_translation_control; f private.brosura_translation_fields; lease_id uuid;
 clock timestamptz:=clock_timestamp(); today date:=(clock at time zone 'UTC')::date;
 period date:=date_trunc('month',today::timestamp)::date;
 monthly private.brosura_translation_usage; daily bigint; units int; charge bigint;
 v jsonb; jobs jsonb; allowed jsonb:='[]'; lang text; outcome text;
 cursor_id uuid; row_id uuid;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service only' using errcode='42501'; end if;
 if p_action='backfill' then
  cursor_id:=nullif(p_data->>'after','')::uuid;
  if p_data->>'kind'='business' then
   for row_id in select id from public.businesses where published and access_status='active'
    and (cursor_id is null or id>cursor_id) order by id limit 10 for share
   loop
    if p_data->>'apply'='true' then
     perform private.translation_sync(b.id,null,to_jsonb(b)) from public.businesses b where b.id=row_id;
    end if;
    allowed:=allowed||to_jsonb(row_id);
   end loop;
  elsif p_data->>'kind'='item' then
   for row_id in select i.id from public.items i join public.businesses b on b.id=i.business_id
    where b.published and b.access_status='active' and i.published and i.deleted_at is null and not i.moderation_hidden
    and (cursor_id is null or i.id>cursor_id) order by i.id limit 10 for share of i
   loop
    if p_data->>'apply'='true' then
     perform private.translation_sync(i.business_id,i.id,to_jsonb(i)||
      case when exists(select 1 from public.businesses b cross join lateral jsonb_array_elements(private.translation_array(b.brochure_content->'itemCategories')) c
       where b.id=i.business_id and c->>'key'=i.category and btrim(c->>'label')<>'') then '{"category":null}'::jsonb else '{}'::jsonb end)
     from public.items i where i.id=row_id;
    end if;
    allowed:=allowed||to_jsonb(row_id);
   end loop;
  else raise exception 'Invalid backfill scope' using errcode='22023'; end if;
  return jsonb_build_object('count',jsonb_array_length(allowed),'next',allowed->>-1);
 end if;
 if p_action='cooldown' then
  update private.brosura_translation_control set paused_until=greatest(paused_until,clock+interval '30 minutes');
  return 'true';
 end if;
 if p_action='finish_many' then
  if jsonb_typeof(p_data->'jobs') is distinct from 'array' or jsonb_array_length(p_data->'jobs')>20 then
   raise exception 'Invalid result batch' using errcode='22023';
  end if;
  for v in select a.value from jsonb_array_elements(p_data->'jobs') a
   join private.brosura_translation_fields x on x.id=(a.value->>'id')::uuid
   order by x.business_id,x.id
  loop
   allowed:=allowed||public.brosura_translation_worker('finish',v);
  end loop;
  return allowed;
 end if;
 if p_action='claim' then
  select * into ctl from private.brosura_translation_control;
  if not ctl.enabled or ctl.paused_until>clock or ctl.monthly_units=0 or ctl.business_daily_units=0 then return '[]'; end if;
  -- Expired leased work can be retried, but previously reserved units stay charged.
  with candidate as (
   select x.id from private.brosura_translation_fields x
   where x.state in ('pending','working') and x.due<=clock and private.translation_visible(x.business_id,x.item_id)
   order by x.due,x.id limit 20 for update skip locked
  ), changed as (
   update private.brosura_translation_fields x set
    state=case when cardinality(private.translation_targets(x))=0 then 'ready'
     when x.attempts>=4 or length(private.translation_original(x))>12000 then 'failed' else 'working' end,
    lease=gen_random_uuid(),charged=false,due=clock+interval '5 minutes'
   from candidate c where x.id=c.id returning x.*
  )
  select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'lease',x.lease,'text',private.translation_original(x),
   'from',private.translation_hint(x),'targets',private.translation_targets(x),'brand',b.name,
   'terms',coalesce(to_jsonb(t.terms),'[]')) order by x.id) filter(where x.state='working'),'[]')
   into jobs from changed x join public.businesses b on b.id=x.business_id
   left join private.brosura_translation_terms t on t.business_id=b.id;
  return jobs;
 end if;
 if p_action='reserve' then
  if jsonb_typeof(p_data->'jobs') is distinct from 'array' or jsonb_array_length(p_data->'jobs')>20 then
   raise exception 'Invalid reservation' using errcode='22023';
  end if;
  -- One control lock serializes accounting across invocations, before any provider call.
  select * into ctl from private.brosura_translation_control for update;
  insert into private.brosura_translation_usage(month) values(period) on conflict do nothing;
  select * into monthly from private.brosura_translation_usage where month=period;
  for v in select value from jsonb_array_elements(p_data->'jobs') order by value->>'id' loop
   units:=(v->>'units')::int;
   if units is null or units not between 1 and 50000 then raise exception 'Invalid units' using errcode='22023'; end if;
   select * into f from private.brosura_translation_fields where id=(v->>'id')::uuid and state='working'
    and lease=(v->>'lease')::uuid and due>clock and not charged for update;
   if not found or not private.translation_visible(f.business_id,f.item_id) then continue; end if;
   charge:=units::bigint*ctl.unit_price_micros_per_million;
   daily:=coalesce((select d.units from private.brosura_translation_daily d where d.business_id=f.business_id and d.day=today),0);
   if not ctl.enabled or ctl.paused_until>clock or monthly.units+units>ctl.monthly_units or daily+units>ctl.business_daily_units
    or monthly.spend_numerator+charge>ctl.monthly_spend_micros*1000000
    or (ctl.unit_price_micros_per_million>0 and ctl.monthly_spend_micros=0)
   then
    update private.brosura_translation_fields set state='pending',lease=null,due=clock+interval '1 hour' where id=f.id;
    continue;
   end if;
   monthly.units:=monthly.units+units;
   monthly.spend_numerator:=monthly.spend_numerator+charge;
   insert into private.brosura_translation_daily as d(business_id,day,units) values(f.business_id,today,units)
    on conflict(business_id,day) do update set units=d.units+excluded.units;
   update private.brosura_translation_fields set charged=true,attempts=attempts+1 where id=f.id;
   allowed:=allowed||to_jsonb(f.id);
  end loop;
  update private.brosura_translation_usage set units=monthly.units,spend_numerator=monthly.spend_numerator where month=period;
  return allowed;
 end if;
 if p_action='finish' then
  lease_id:=(p_data->>'lease')::uuid;
  -- Acquire locks in the same order as publication. Keep source changes and the public cache token atomic.
  select business_id into row_id from private.brosura_translation_fields where id=(p_data->>'id')::uuid and lease=lease_id;
  if not found then return 'false'; end if;
  perform 1 from public.businesses where id=row_id for no key update;
  select * into f from private.brosura_translation_fields
   where id=(p_data->>'id')::uuid and lease=lease_id and state='working' and due>clock for update;
  if not found or not private.translation_visible(f.business_id,f.item_id) then return 'false'; end if;
  outcome:=p_data->>'outcome';
  if outcome in ('translated','protected') then
   lang:=p_data->>'language';
   if (outcome='translated' and (not f.charged or lang is null or lang not in ('ro','ru','en')))
    or jsonb_typeof(p_data->'values') is distinct from 'object'
    or exists(select 1 from jsonb_each(p_data->'values') e where e.key not in ('ro','ru','en')
      or jsonb_typeof(e.value)<>'string' or length(btrim(e.value#>>'{}')) not between 1 and 12000)
   then raise exception 'Invalid translation result' using errcode='22023'; end if;
   update private.brosura_translation_fields set automatic=automatic||(p_data->'values'),
    detected_language=coalesce(lang,detected_language),state='ready',lease=null,charged=false where id=f.id;
   perform private.translation_touch(f.business_id);
  elsif outcome in ('temporary','configuration','invalid','language','size') then
   update private.brosura_translation_fields set
    state=case when f.attempts>=4 or outcome in ('invalid','language','size') then 'failed' else 'pending' end,
    lease=null,charged=false,due=clock+case when outcome='configuration' then interval '1 hour'
     else interval '5 minutes' * power(4,greatest(f.attempts-1,0)) end
    where id=f.id;
  else raise exception 'Invalid outcome' using errcode='22023'; end if;
  return 'true';
 end if;
 if p_action='prune' then
  delete from private.brosura_translation_daily where day<today-7;
  delete from private.brosura_translation_usage where month<(period-interval '13 months')::date;
  return 'true';
 end if;
 raise exception 'Unknown worker action' using errcode='22023';
end $$;

create function public.brosura_content_snapshot_translations(p_business uuid,p_items uuid[])
returns jsonb language sql stable security definer set search_path='' as $$
 select case when cardinality(p_items)<=5000 then private.translation_public_payload(p_business,p_items) else '[]'::jsonb end
$$;

-- Preserve the existing revision/status contract and current columns (including packages and extra photos).
do $$
declare src text; anchor constant text:='''items'',item_payload)';
begin
 select pg_get_functiondef('public.brosura_public_snapshot_v1(text,uuid)'::regprocedure) into src;
 if strpos(src,anchor)=0 then raise exception 'Unexpected public snapshot definition'; end if;
 execute replace(src,anchor,'''items'',item_payload,''translations'',public.brosura_content_snapshot_translations(b.id,array(select (x->>''id'')::uuid from jsonb_array_elements(item_payload) x)))');
end $$;

create function public.brosura_translated_search_match(p_business uuid,p_word text) returns boolean
language sql stable security definer set search_path='' as $$
 select length(p_word) between 1 and 512 and exists(
  select 1 from private.brosura_translation_fields f where f.business_id=p_business and f.searchable
  and f.original<>'null'::jsonb and f.search_text<>'' and strpos(f.search_text,p_word)>0
  and private.translation_visible(f.business_id,f.item_id)
 )
$$;

-- Extend the installed discovery predicates without changing pagination, filtering, or returned columns.
do $$
declare src text;
begin
 select pg_get_functiondef('public.brosura_discovery_page_v2(uuid,integer,text,text[],jsonb)'::regprocedure) into src;
 if strpos(src,'strpos(b.brosura_business_search,w)=0')>0 then
  src:=replace(src,'strpos(b.brosura_business_search,w)=0',
   'strpos(b.brosura_business_search,w)=0 and not public.brosura_translated_search_match(b.id,w)');
 elsif strpos(src,',w)=0')>0 and strpos(src,'concat_ws(')>0 and strpos(src,'b.brosura_category_map')>0 then
  src:=replace(src,'b.description_en)),w)=0','b.description_en)),w)=0 and not public.brosura_translated_search_match(b.id,w)');
  if strpos(src,'not public.brosura_translated_search_match(b.id,w)')=0 then raise exception 'Unexpected discovery predicate'; end if;
 else raise exception 'Unexpected discovery search definition'; end if;
 if strpos(src,'''total'',(select count(*) from matching)')=0 then raise exception 'Unexpected discovery payload'; end if;
 execute replace(src,'''total'',(select count(*) from matching)',
  '''translation_ready'',true,''total'',(select count(*) from matching)');
end $$;

-- Count feature-owned data in the existing protected deletion review.
do $$
declare src text; anchor constant text:='''items'',(select count(*) from public.items where business_id=t),';
begin
 select pg_get_functiondef('private.account_plan(text,uuid)'::regprocedure) into src;
 if strpos(src,anchor)=0 then raise exception 'Unexpected account review definition'; end if;
 execute replace(src,anchor,anchor||'''translations'',(select count(*) from private.brosura_translation_fields where business_id=t),');
end $$;

-- Bounded, anonymous Issue Centre aggregate for repeated provider/worker failures.
do $$
declare src text; anchor constant text:='''infrastructure_error'',''security_error''';
begin
 select pg_get_functiondef('private.ops_record_category(text)'::regprocedure) into src;
 if strpos(src,anchor)=0 then raise exception 'Unexpected Issue Centre categories'; end if;
 execute replace(src,anchor,'''translation_error'','||anchor);
end $$;
alter table private.ops_incidents drop constraint if exists ops_incidents_code_check;
alter table private.ops_incidents add constraint ops_incidents_code_check check (code in
 ('push_error','inbox_error','sms_error','billing_error','affiliate_error','advertising_error','account_error','storage_error',
  'database_error','infrastructure_error','security_error','traffic_error','translation_error'));

revoke all on function public.brosura_manage_translations(uuid,text,jsonb),public.brosura_translation_worker(text,jsonb),
 public.brosura_content_translations(uuid[],uuid[]),public.brosura_content_snapshot_translations(uuid,uuid[]),
 public.brosura_translated_search_match(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.brosura_manage_translations(uuid,text,jsonb) to authenticated;
grant execute on function public.brosura_translation_worker(text,jsonb) to service_role;
grant execute on function public.brosura_content_translations(uuid[],uuid[]),public.brosura_content_snapshot_translations(uuid,uuid[]),
 public.brosura_translated_search_match(uuid,text) to anon,authenticated;

do $$
declare s record;
begin
 for s in select p.oid::regprocedure signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='private' and p.proname like 'translation\_%' escape '\'
 loop execute format('revoke all on function %s from public,anon,authenticated,service_role',s.signature);
 end loop;
end $$;

commit;
