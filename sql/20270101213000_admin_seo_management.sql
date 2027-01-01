-- SEO publication settings, scoped to canonical content and protected by active administrator MFA.
begin;
set local lock_timeout='4s';

create table private.seo_overrides (
 kind text not null,
 target text not null,
 locale text not null check (locale in ('ro','ru','en')),
 business_id uuid references public.businesses(id) on delete cascade,
 item_id uuid references public.items(id) on delete cascade,
 title text check (char_length(title) between 1 and 90),
 description text check (char_length(description) between 1 and 220),
 noindex boolean not null default false,
 og_nonce uuid,
 revision uuid not null default gen_random_uuid(),
 primary key (kind,target,locale),
 check (case kind
  when 'platform' then target in ('directory','marketing') and business_id is null and item_id is null
  when 'landing' then locale='ro' and business_id is null and item_id is null
  when 'business' then business_id is not null and target=business_id::text and item_id is null
  when 'item' then business_id is not null and item_id is not null and target=item_id::text
  else false end),
 check (locale='ro' or (not noindex and og_nonce is null)),
 check (og_nonce is null or kind='business')
);
create index seo_overrides_business_idx on private.seo_overrides(business_id) where business_id is not null;
create index seo_overrides_item_idx on private.seo_overrides(item_id) where item_id is not null;

create table private.seo_redirects (
 source text primary key check (source ~ '^[a-z0-9-]{1,63}$'),
 business_id uuid not null references public.businesses(id) on delete cascade,
 revision uuid not null default gen_random_uuid()
);
create index seo_redirects_business_idx on private.seo_redirects(business_id);

create table private.seo_history (
 id uuid primary key default gen_random_uuid(),
 actor uuid references auth.users(id) on delete set null,
 business_id uuid references public.businesses(id) on delete cascade,
 item_id uuid references public.items(id) on delete cascade,
 kind text not null,
 target text not null,
 locale text,
 action text not null check (action in ('save','reset','regenerate','redirect_add','redirect_remove')),
 eligibility_before boolean,
 eligibility_after boolean,
 created_at timestamptz not null default now()
);
create index seo_history_recent_idx on private.seo_history(created_at desc,id desc);
create index seo_history_business_idx on private.seo_history(business_id) where business_id is not null;
create index seo_history_item_idx on private.seo_history(item_id) where item_id is not null;
create index seo_history_actor_idx on private.seo_history(actor) where actor is not null;

alter table private.seo_overrides enable row level security;
alter table private.seo_redirects enable row level security;
alter table private.seo_history enable row level security;
revoke all on private.seo_overrides,private.seo_redirects,private.seo_history from public,anon,authenticated,service_role;

create function private.seo_slug_valid(value text) returns boolean
language sql immutable strict set search_path='' as $$
 select value ~ '^[a-z0-9-]{1,63}$' and value !~ '^[0-9]{16}$' and
  value not in ('admin','login','cabinet','business','privacy','transparency','r','api','assets','affiliate-admin','all','robots','sitemap','director')
$$;

create function private.seo_rules(p_kind text,p_target text) returns jsonb
language sql stable set search_path='' as $$
 select coalesce(jsonb_object_agg(locale,jsonb_strip_nulls(jsonb_build_object(
  'title',title,'description',description,'noindex',case when noindex then true end,'og_nonce',og_nonce))),'{}'::jsonb)
 from private.seo_overrides where kind=p_kind and target=p_target
$$;

-- Public projections contain only effective metadata for live content, never audit data or private SEO notes.
create function private.seo_public(p_kind text,p_target text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if p_kind in ('platform','landing') then
  return private.seo_rules(p_kind,p_target);
 elsif p_kind='landing_exclusions' then
  return coalesce((select jsonb_agg(target order by target) from private.seo_overrides where kind='landing' and noindex),'[]'::jsonb);
 elsif p_kind='redirect' and private.seo_slug_valid(p_target) then
  select jsonb_build_object('id',b.id,'slug',coalesce(b.custom_slug,b.slug)) into result
  from private.seo_redirects r join public.businesses b on b.id=r.business_id
  where r.source=p_target and b.published and b.access_status='active'
   and private.seo_slug_valid(coalesce(b.custom_slug,b.slug))
   and not exists(select from private.brochure_url_registry u where u.slug=p_target)
   and not exists(select from public.businesses x where x.slug=p_target or x.custom_slug=p_target or x.slug_aliases @> array[p_target]);
  return result;
 elsif p_kind='card' and private.seo_slug_valid(p_target) then
  select jsonb_build_object('id',b.id,'slug',b.slug,'custom_slug',b.custom_slug,'name',b.name,'city',b.city,
   'published',b.published,'access_status',b.access_status,'logo_url',b.logo_url,'cover_url',b.cover_url,
   'logo',b.design->>'logo','cover',b.design->>'coverImage','sections',b.design->'sections',
   'gallery',b.brochure_content->'gallery','og_nonce',o.og_nonce) into result
  from public.businesses b left join private.seo_overrides o on o.kind='business' and o.target=b.id::text and o.locale='ro'
  where b.published and b.access_status='active' and (b.custom_slug=p_target or (b.custom_slug is null and b.slug=p_target));
  return result;
 end if;
 return null;
end $$;

create function public.brosura_seo_public(p_kind text,p_target text) returns jsonb
language sql stable security invoker set search_path='' as $$select private.seo_public(p_kind,p_target)$$;

create function private.seo_snapshot(p_business uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('business',private.seo_rules('business',b.id::text),
  'items',coalesce((select jsonb_object_agg(item_id,rules) from
   (select o.item_id,jsonb_object_agg(o.locale,jsonb_strip_nulls(jsonb_build_object(
    'title',o.title,'description',o.description,'noindex',case when o.noindex then true end))) rules
    from private.seo_overrides o join public.items i on i.id=o.item_id and i.business_id=b.id
    where o.business_id=b.id and o.kind='item' and i.published and not i.moderation_hidden and i.deleted_at is null
    group by o.item_id) rules),'{}'::jsonb))
 from public.businesses b where b.id=p_business and b.published and b.access_status='active'
$$;

-- Keep the deployed snapshot projection, including concurrently deployed catalogue fields.
do $migration$
declare definition text:=pg_get_functiondef('public.brosura_public_snapshot_v1(text,uuid)'::regprocedure);
 changed text;
begin
 changed:=replace(definition,$anchor$'business',to_jsonb(b),'items',item_payload$anchor$,
  $replacement$'business',to_jsonb(b),'items',item_payload,'seo',private.seo_snapshot(b.id)$replacement$);
 if definition=changed then raise exception 'Public snapshot projection has changed'; end if;
 execute changed;
end
$migration$;

create function private.seo_changed() returns trigger
language plpgsql security definer set search_path='' as $$
declare owner uuid:=case when tg_op='DELETE' then old.business_id else new.business_id end;
begin
 insert into public.brosura_public_revisions(business_id,revision)
 select id,gen_random_uuid() from public.businesses where id=owner
 on conflict(business_id) do update set revision=excluded.revision;
 return null;
end $$;
create trigger seo_brochure_revision after insert or update or delete on private.seo_overrides
for each row execute function private.seo_changed();

create function private.admin_seo(p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 uid uuid:=private.account_admin();
 k text:=p_data->>'kind'; t text:=p_data->>'target'; l text:=coalesce(p_data->>'locale','ro');
 q text:=left(trim(coalesce(p_data->>'query','')),80);
 page_offset integer:=least(10000,greatest(0,coalesce((p_data->>'offset')::integer,0)));
 bid uuid; iid uuid; source_slug text:=p_data->>'source'; destination text; result jsonb;
 heading text; snippet text; held boolean; nonce uuid;
 existing private.seo_overrides%rowtype;
 redirection private.seo_redirects%rowtype;
begin
 if not private.admin_mfa_elevated() then raise exception 'Verified administrator MFA required' using errcode='42501'; end if;
 if p_action='authorize' then return to_jsonb(true); end if;

 if p_action='list' then
  if k='business' then
   return (select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from
    (select id,name,city,coalesce(custom_slug,slug) slug,published,access_status from public.businesses
     where q='' or strpos(lower(concat_ws(' ',name,city,slug,custom_slug)),lower(q))>0
     order by lower(name),id limit 21 offset page_offset) x);
  elsif k='item' and t ~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' then
   return (select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from
    (select id,coalesce(nullif(title_ro,''),nullif(title_ru,''),nullif(title_en,''),id::text) name,kind,published,moderation_hidden
     from public.items where business_id=t::uuid and deleted_at is null
     and (q='' or strpos(lower(concat_ws(' ',title_ro,title_ru,title_en)),lower(q))>0)
     order by coalesce(title_ro,title_ru,title_en),id limit 21 offset page_offset) x);
  end if;
  raise exception 'Invalid SEO list' using errcode='22023';
 end if;

 if p_action='history' then
  return (select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from
   (select id,actor,kind,target,locale,action,eligibility_before,eligibility_after,created_at
    from private.seo_history order by created_at desc,id desc limit 21 offset page_offset) x);
 end if;
 if p_action='redirects' then
  return (select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) from
   (select r.source,r.revision,coalesce(b.custom_slug,b.slug) destination,b.name,
    (b.published and b.access_status='active' and private.seo_public('redirect',r.source) is not null) active
    from private.seo_redirects r join public.businesses b on b.id=r.business_id order by r.source limit 21 offset page_offset) x);
 end if;
 if p_action in ('redirect_add','redirect_remove') then
  if private.seo_slug_valid(source_slug) is not true then raise exception 'Invalid redirect source' using errcode='22023'; end if;
  if p_action='redirect_add' then
   if t is null or t !~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' then raise exception 'Invalid redirect target' using errcode='22023'; end if;
   select id,coalesce(custom_slug,slug) into bid,destination from public.businesses
    where id=t::uuid and published and access_status='active' for share;
   if bid is null or private.seo_slug_valid(destination) is not true or destination=source_slug
    or exists(select from private.brochure_url_registry where slug=source_slug)
    or exists(select from public.businesses b where b.slug=source_slug or b.custom_slug=source_slug or b.slug_aliases @> array[source_slug])
    then raise exception 'Redirect requires an unused source and a live canonical brochure' using errcode='22023'; end if;
   insert into private.seo_redirects(source,business_id) values(source_slug,bid);
  else
   delete from private.seo_redirects where source=source_slug and revision::text=p_data->>'revision' returning * into redirection;
   bid:=redirection.business_id;
   if bid is null then raise exception 'Redirect changed. Reload before editing.' using errcode='40001'; end if;
  end if;
  insert into private.seo_history(actor,business_id,kind,target,action) values(uid,bid,'redirect',source_slug,p_action);
  return to_jsonb(true);
 end if;

 if l not in ('ro','ru','en') or k is null or t is null then raise exception 'Invalid SEO target' using errcode='22023'; end if;
 if k='platform' and t in ('directory','marketing') then
  destination:='/';
 elsif k='landing' and l='ro' and t ~ '^/director/(categorii(/(frumusete|coafura-si-frizerie|manichiura-si-pedichiura|restaurante|cafenele|stomatologie)(/(chisinau|balti|cahul))?)?|localitati(/(chisinau|balti|cahul))?)$' then
  destination:=t;
 elsif k in ('business','item') and t ~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' then
  if k='business' then
   select id,'/'||coalesce(custom_slug,slug) into bid,destination from public.businesses where id=t::uuid for key share;
  else
   select b.id,i.id,'/'||coalesce(b.custom_slug,b.slug)||'/'||i.id::text into bid,iid,destination
   from public.items i join public.businesses b on b.id=i.business_id where i.id=t::uuid and i.deleted_at is null for key share of b,i;
  end if;
 end if;
 if destination is null then raise exception 'SEO target unavailable' using errcode='22023'; end if;
 if p_action='read' then
  select * into existing from private.seo_overrides where kind=k and target=t and locale=l;
  return jsonb_build_object('path',destination,'title',existing.title,'description',existing.description,'noindex',coalesce(existing.noindex,false),'revision',existing.revision);
 end if;
 if p_action not in ('save','reset','regenerate') or (p_action='regenerate' and (k<>'business' or l<>'ro'))
 then raise exception 'Invalid SEO action' using errcode='22023'; end if;

 perform pg_advisory_xact_lock(hashtextextended('seo:'||k||':'||t||':'||l,0));
 select * into existing from private.seo_overrides where kind=k and target=t and locale=l for update;
 if existing.revision::text is distinct from p_data->>'revision' then
  raise exception 'SEO settings changed. Reload before editing.' using errcode='40001';
 end if;
 if p_action='save' then
  heading:=nullif(trim(regexp_replace(coalesce(p_data->>'title',''),'[[:space:]]+',' ','g')),'');
  snippet:=nullif(trim(regexp_replace(coalesce(p_data->>'description',''),'[[:space:]]+',' ','g')),'');
  if char_length(heading)>90 or char_length(snippet)>220 or concat(heading,snippet) ~ '[<>[:cntrl:]]'
   then raise exception 'Invalid metadata text' using errcode='22023'; end if;
  held:=l='ro' and coalesce((p_data->>'noindex')::boolean,false);
 elsif p_action='regenerate' then
  if not exists(select from public.businesses where id=bid and published and access_status='active')
   then raise exception 'Card regeneration requires a published brochure' using errcode='22023'; end if;
  heading:=existing.title; snippet:=existing.description; held:=coalesce(existing.noindex,false);
 else
  held:=false;
 end if;
 nonce:=case when p_action='regenerate' then gen_random_uuid() else existing.og_nonce end;
 if heading is null and snippet is null and not held and nonce is null then
  delete from private.seo_overrides where kind=k and target=t and locale=l;
  result:=null;
 else
  insert into private.seo_overrides(kind,target,locale,business_id,item_id,title,description,noindex,og_nonce)
   values(k,t,l,bid,iid,heading,snippet,held,nonce)
  on conflict(kind,target,locale) do update set title=excluded.title,description=excluded.description,
   noindex=excluded.noindex,og_nonce=excluded.og_nonce,revision=gen_random_uuid()
  returning to_jsonb(seo_overrides.revision) into result;
 end if;
 insert into private.seo_history(actor,business_id,item_id,kind,target,locale,action,eligibility_before,eligibility_after)
 values(uid,bid,iid,k,t,l,p_action,coalesce(existing.noindex,false),held);
 return jsonb_build_object('path',destination,'title',heading,'description',snippet,'noindex',held,'revision',result);
exception
 when insufficient_privilege or data_exception or integrity_constraint_violation or serialization_failure then raise;
 when others then
  -- Failed changes roll back to the exception boundary before recording a fixed category.
  begin
   if not exists(select from private.ops_incidents where code='database_error' and last_seen>=now()-interval '10 minutes') then
    perform private.ops_record_category('database_error');
   end if;
  exception when others then null;
  end;
  return jsonb_build_object('unavailable',true);
end $$;

create function public.admin_seo(p_action text,p_data jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$select private.admin_seo(p_action,p_data)$$;

revoke all on function private.seo_slug_valid(text),private.seo_rules(text,text),private.seo_public(text,text),
 public.brosura_seo_public(text,text),private.seo_snapshot(uuid),private.seo_changed(),
 private.admin_seo(text,jsonb),public.admin_seo(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function private.seo_public(text,text),public.brosura_seo_public(text,text),private.seo_snapshot(uuid) to anon;
grant execute on function private.admin_seo(text,jsonb),public.admin_seo(text,jsonb) to authenticated;
commit;
