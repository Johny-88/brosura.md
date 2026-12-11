-- Enforce explicit publication at the database boundary. No existing content changes.
CREATE OR REPLACE FUNCTION private.brosura_workspace_v1(p_business_id uuid, p_action text, p_data jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 b public.businesses%rowtype; d public.brosura_workspace_drafts%rowtype;
 it public.items%rowtype; next_item public.items%rowtype;
 bp jsonb; ip jsonb; v jsonb; target uuid; item_key text; n int; skipped int:=0;
 allowed_b constant text[]:=array['name','city','category_key','description_ro','description_ru','description_en','headline_ro','headline_ru','headline_en','logo_url','cover_url','contact_phone','website','contact_details','brochure_content','custom_slug','design'];
 allowed_i constant text[]:=array['kind','category','title_ro','title_ru','title_en','description_ro','description_ru','description_en','item_note','price','offer_price','offer_ends_at','image_url','destination_url','published','sort_position','deleted_at'];
begin
 if auth.uid() is null or p_action not in ('get','business','item','new_item','reorder','publish') or jsonb_typeof(p_data)<>'object' then
  raise exception 'Invalid workspace request' using errcode='22023';
 end if;
 if p_action='get' then
  select * into b from public.businesses where id=p_business_id and owner_id=auth.uid();
 else
  select * into b from public.businesses where id=p_business_id and owner_id=auth.uid() and access_status='active' for update;
 end if;
 if not found then raise exception 'Not permitted' using errcode='42501';end if;
 select * into d from public.brosura_workspace_drafts where business_id=b.id;
 bp:=coalesce(d.business_patch,'{}');ip:=coalesce(d.item_patches,'{}');
 -- Direct access to one's own draft row never grants control over protected fields.
 if exists(select 1 from jsonb_object_keys(bp) k where not(k=any(allowed_b))) or
 exists(select 1 from jsonb_each(ip) x where x.key !~ '^[0-9a-f-]{36}$' or jsonb_typeof(x.value)<>'object') then
  raise exception 'Invalid saved draft' using errcode='22023';
 end if;
 if p_action='get' then
  return jsonb_build_object('business',to_jsonb(b)||bp,'published_slug',coalesce(b.custom_slug,b.slug),'pending',bp<>'{}'::jsonb or ip<>'{}'::jsonb,
   'items',coalesce((select jsonb_agg(to_jsonb(i)||case when i.moderation_hidden then '{}'::jsonb else
    coalesce((select jsonb_object_agg(k,val) from jsonb_each(coalesce(ip->i.id::text,'{}')) e(k,val) where k=any(allowed_i)),'{}'::jsonb) end order by i.id)
    from public.items i where i.business_id=b.id and i.deleted_at is null and (i.moderation_hidden or (ip->i.id::text->>'deleted_at') is null)), '[]'::jsonb));
 elsif p_action='business' then
  if exists(select 1 from jsonb_object_keys(p_data) k where not(k=any(allowed_b))) then raise exception 'Invalid business draft fields' using errcode='22023';end if;
  bp:=bp||p_data;
  v:=to_jsonb(jsonb_populate_record(b,bp));
 elsif p_action in ('item','new_item') then
  v:=p_data->'patch';
  if jsonb_typeof(v) is distinct from 'object' or exists(select 1 from jsonb_object_keys(v) k where not(k=any(allowed_i))) then raise exception 'Invalid item draft fields' using errcode='22023';end if;
  if p_action='new_item' then
   -- Unpublished backing row provides stable UUID and existing constraints.
   -- The notification trigger returns without creating any event while unpublished.
   next_item:=jsonb_populate_record(null::public.items,v);
   insert into public.items(business_id,kind,category,title_ro,title_ru,title_en,description_ro,description_ru,description_en,item_note,price,offer_price,offer_ends_at,image_url,destination_url,published)
   values(b.id,next_item.kind,coalesce(next_item.category,''),coalesce(next_item.title_ro,''),coalesce(next_item.title_ru,''),coalesce(next_item.title_en,''),coalesce(next_item.description_ro,''),coalesce(next_item.description_ru,''),coalesce(next_item.description_en,''),next_item.item_note,next_item.price,next_item.offer_price,next_item.offer_ends_at,next_item.image_url,next_item.destination_url,false) returning * into it;
  else
   target:=(p_data->>'id')::uuid;
   select * into it from public.items where id=target and business_id=b.id and not moderation_hidden and deleted_at is null;
   if not found or ip->target::text->>'deleted_at' is not null then raise exception 'Item not permitted' using errcode='42501';end if;
  end if;
  target:=it.id;
  ip:=jsonb_set(ip,array[target::text],coalesce(ip->target::text,'{}')||v,true);
  v:=to_jsonb(it)||(ip->target::text);
 elsif p_action='reorder' then
  if jsonb_typeof(p_data->'ids') is distinct from 'array' or jsonb_array_length(p_data->'ids')>5000 then raise exception 'Invalid order';end if;
  n:=0;
  for item_key in select value from jsonb_array_elements_text(p_data->'ids') loop
   target:=item_key::uuid;
   if not exists(select 1 from public.items i where i.id=target and i.business_id=b.id and not i.moderation_hidden and i.deleted_at is null) or ip->target::text->>'deleted_at' is not null then raise exception 'Invalid item order';end if;
   n:=n+1;
   ip:=jsonb_set(ip,array[target::text],coalesce(ip->target::text,'{}')||jsonb_build_object('sort_position',n),true);
  end loop;
  v:=to_jsonb(n);
 elsif p_action='publish' then
  if jsonb_typeof(p_data->'design') is distinct from 'object' then raise exception 'Invalid design';end if;
  b:=jsonb_populate_record(b,bp||jsonb_build_object('design',p_data->'design'));
  update public.businesses x set name=b.name,city=b.city,category_key=b.category_key,description_ro=b.description_ro,description_ru=b.description_ru,description_en=b.description_en,
   headline_ro=b.headline_ro,headline_ru=b.headline_ru,headline_en=b.headline_en,logo_url=b.logo_url,cover_url=b.cover_url,contact_phone=b.contact_phone,website=b.website,
   contact_details=b.contact_details,brochure_content=b.brochure_content,custom_slug=b.custom_slug,design=b.design,published=true
   where x.id=p_business_id and x.owner_id=auth.uid() and x.access_status='active' returning * into b;
  if not found then raise exception 'Publication not permitted' using errcode='42501';end if;
  for item_key,v in select key,value from jsonb_each(ip) order by key loop
   if exists(select 1 from jsonb_object_keys(v) k where not(k=any(allowed_i))) then raise exception 'Invalid saved item draft';end if;
   target:=item_key::uuid;
   select * into it from public.items where id=target and business_id=b.id and not moderation_hidden and deleted_at is null for update;
   if not found then skipped:=skipped+1;continue;end if;
   next_item:=jsonb_populate_record(it,v);
   update public.items x set kind=next_item.kind,category=next_item.category,title_ro=next_item.title_ro,title_ru=next_item.title_ru,title_en=next_item.title_en,
    description_ro=next_item.description_ro,description_ru=next_item.description_ru,description_en=next_item.description_en,item_note=next_item.item_note,
    price=next_item.price,offer_price=next_item.offer_price,offer_ends_at=next_item.offer_ends_at,image_url=next_item.image_url,destination_url=next_item.destination_url,
    published=case when next_item.deleted_at is not null then false else next_item.published end,sort_position=next_item.sort_position,deleted_at=next_item.deleted_at
    where x.id=target and x.business_id=b.id and not x.moderation_hidden and x.deleted_at is null;
   if not found then raise exception 'Item publication not permitted' using errcode='42501';end if;
  end loop;
  insert into public.brochure_design_drafts(business_id,design) values(b.id,b.design)
   on conflict(business_id) do update set design=excluded.design;
  delete from public.brosura_workspace_drafts where business_id=b.id;
  return jsonb_build_object('published',true,'slug',coalesce(b.custom_slug,b.slug),'skipped',skipped);
 end if;
 insert into public.brosura_workspace_drafts(business_id,business_patch,item_patches) values(b.id,bp,ip)
 on conflict(business_id) do update set business_patch=excluded.business_patch,item_patches=excluded.item_patches,updated_at=now();
 return v;
end $function$
;
revoke all on function private.brosura_workspace_v1(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function private.brosura_workspace_v1(uuid,text,jsonb) to authenticated;
create or replace function public.brosura_workspace_v1(p_business_id uuid,p_action text,p_data jsonb default '{}'::jsonb) returns jsonb language sql security invoker set search_path='' as $$select private.brosura_workspace_v1(p_business_id,p_action,p_data)$$;
revoke all on function public.brosura_workspace_v1(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.brosura_workspace_v1(uuid,text,jsonb) to authenticated;
drop policy if exists business_owner_edit on public.businesses;
drop policy if exists item_owner_insert on public.items;
drop policy if exists item_owner_update on public.items;
revoke insert,update,delete on public.brosura_workspace_drafts from authenticated;
CREATE OR REPLACE FUNCTION private.brochure_url_available(p_business_id uuid, p_slug text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if auth.uid() is null or not exists(select 1 from public.businesses where id=p_business_id and owner_id=auth.uid() and access_status='active') then return false; end if;
 if exists(select 1 from public.businesses where id=p_business_id and slug=p_slug) then return true; end if;
 if not private.valid_brochure_url(p_slug) then return false; end if;
 return not exists(select 1 from private.brochure_url_registry where slug=p_slug and business_id<>p_business_id);
end $function$
;
revoke all on function private.brochure_url_available(uuid,text) from public,anon,authenticated;
grant execute on function private.brochure_url_available(uuid,text) to authenticated;
create or replace function public.brochure_url_available(p_business_id uuid,p_slug text) returns boolean language sql security invoker set search_path='' as $$select private.brochure_url_available(p_business_id,p_slug)$$;
revoke all on function public.brochure_url_available(uuid,text) from public,anon,authenticated;
grant execute on function public.brochure_url_available(uuid,text) to authenticated;
-- Bounded aggregate writes, not network-level DDoS protection.
create table private.brosura_stat_budget(business_id uuid not null references public.businesses(id) on delete cascade,event text not null check(event in ('view','share')),minute timestamptz not null,hits integer not null check(hits between 1 and 600),primary key(business_id,event));
alter table private.brosura_stat_budget enable row level security;
revoke all on private.brosura_stat_budget from public,anon,authenticated;
CREATE OR REPLACE FUNCTION private.record_brochure_stat(p_business_id uuid, p_scope text, p_target text, p_event text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if p_scope is null or p_scope not in ('brochure','item','category') or p_event is null or p_event not in ('view','share') or p_target is null or length(p_target)>300 then return false; end if;
 if not exists(select 1 from public.businesses b where b.id=p_business_id and b.published and b.access_status='active') then return false; end if;
 if p_scope='brochure' and p_target<>'' then return false; end if;
 if p_scope in ('item','category') and not exists(select 1 from public.items i where i.business_id=p_business_id and i.published and not i.moderation_hidden and i.deleted_at is null and ((p_scope='item' and i.id::text=p_target) or (p_scope='category' and i.category=p_target and p_target<>''))) then return false; end if;
 insert into private.brosura_stat_budget(business_id,event,minute,hits)
 values(p_business_id,p_event,date_trunc('minute',statement_timestamp()),1)
 on conflict(business_id,event) do update set minute=excluded.minute,hits=case when brosura_stat_budget.minute<excluded.minute then 1 else brosura_stat_budget.hits+1 end
 where brosura_stat_budget.minute<excluded.minute or (brosura_stat_budget.minute=excluded.minute and brosura_stat_budget.hits<case when p_event='view' then 600 else 120 end);
 if not found then return false;end if;
 insert into private.brochure_daily_statistics(business_id,scope,target,day,views,shares)
 values(p_business_id,p_scope,p_target,(now() at time zone 'UTC')::date,(p_event='view')::int,(p_event='share')::int)
 on conflict(business_id,scope,target,day) do update set views=brochure_daily_statistics.views+excluded.views,shares=brochure_daily_statistics.shares+excluded.shares;
 return true;
end $function$
;
