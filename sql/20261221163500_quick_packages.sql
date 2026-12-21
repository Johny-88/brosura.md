-- Serialize with workspace saves and publication. Never publish other draft fields.
create function private.brosura_quick_packages_v1(p_business_id uuid,p_item_id uuid,p_price numeric,p_expected jsonb,p_packages jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 b public.businesses%rowtype;
 i public.items%rowtype;
 patches jsonb; patch jsonb; effective jsonb; live boolean;
 k text:=p_item_id::text;
begin
 select * into b from public.businesses where id=p_business_id and owner_id=auth.uid() and access_status='active' for update;
 if not found then raise exception 'Not permitted' using errcode='42501';end if;
 select item_patches into patches from public.brosura_workspace_drafts where business_id=b.id for update;
 patches:=coalesce(patches,'{}');
 patch:=coalesce(patches->k,'{}');
 select * into i from public.items where business_id=b.id and id=p_item_id and not moderation_hidden and deleted_at is null for update;
 if not found or jsonb_typeof(patch)<>'object' then raise exception 'Item not permitted' using errcode='42501';end if;
 effective:=to_jsonb(i)||patch;
 if effective->>'deleted_at' is not null or (effective->>'published')::boolean is not true
  or (effective->>'price')::numeric is distinct from p_price
  or effective->'packages' is distinct from coalesce(p_expected,'null'::jsonb)
  or effective->>'offer_price' is not null then
  raise exception 'Item changed' using errcode='40001';
 end if;
 p_packages:=nullif(p_packages,'null'::jsonb);
 if not private.valid_item_packages(p_packages,p_price,null) or (p_packages->>'end')::timestamptz<=now() then
  raise exception 'Invalid package pricing' using errcode='23514';
 end if;
 -- A pending price change or discount removal must be published with its packages.
 live:=b.published is true and i.published is true and
  (p_packages is null or (i.price=p_price and i.offer_price is null)) is true;
 if live then
  update public.items set packages=p_packages where business_id=b.id and id=i.id and packages is distinct from p_packages;
  patch:=patch-'packages';
 else
  patch:=patch||jsonb_build_object('packages',p_packages);
 end if;
 if patch='{}'::jsonb then patches:=patches-k;
 else patches:=jsonb_set(patches,array[k],patch);end if;
 if patches<>'{}'::jsonb or exists(select 1 from public.brosura_workspace_drafts where business_id=b.id) then
  insert into public.brosura_workspace_drafts(business_id,business_patch,item_patches) values(b.id,'{}',patches)
  on conflict(business_id) do update set item_patches=excluded.item_patches,updated_at=now()
  where public.brosura_workspace_drafts.item_patches is distinct from excluded.item_patches;
 end if;
 return jsonb_build_object('id',i.id,'live',live);
end $$;
create function public.brosura_quick_packages_v1(p_business_id uuid,p_item_id uuid,p_price numeric,p_expected jsonb,p_packages jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select private.brosura_quick_packages_v1(p_business_id,p_item_id,p_price,p_expected,p_packages)
$$;
revoke all on function private.brosura_quick_packages_v1(uuid,uuid,numeric,jsonb,jsonb),public.brosura_quick_packages_v1(uuid,uuid,numeric,jsonb,jsonb) from public,anon,service_role;
grant execute on function private.brosura_quick_packages_v1(uuid,uuid,numeric,jsonb,jsonb),public.brosura_quick_packages_v1(uuid,uuid,numeric,jsonb,jsonb) to authenticated;
notify pgrst,'reload schema';
