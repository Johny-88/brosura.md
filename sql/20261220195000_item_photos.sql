-- Keep image_url as the primary image for existing clients and notifications.
set local lock_timeout='4s';
alter table public.items add column extra_images jsonb;
grant select(extra_images) on public.items to anon,authenticated;
create function private.valid_item_photos(bid uuid, main text, extras jsonb)
returns boolean language plpgsql immutable security invoker set search_path='' as $$
declare u text; seen text[]:=array[main];
begin
 if extras is null or extras='null'::jsonb then return true; end if;
 if jsonb_typeof(extras)<>'array' then return false;end if;
 if jsonb_array_length(extras)>4 or (jsonb_array_length(extras)>0 and coalesce(main,'')='') then return false;end if;
 for u in select jsonb_array_elements_text(extras) loop
  if u is null or u=any(seen) or length(u)>300 or
   u !~ '^https://(eyzcrtrnpngixcpdvzlg|qynruylnpbfahlswarbe)[.]supabase[.]co/storage/v1/object/public/brochure-images/[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}[.](jpg|png|webp|gif)$'
   or split_part(u,'/',10) is distinct from bid::text then return false;end if;
  seen:=array_append(seen,u);
 end loop;
 return true;
end $$;
revoke all on function private.valid_item_photos(uuid,text,jsonb) from public,anon;
grant execute on function private.valid_item_photos(uuid,text,jsonb) to authenticated,service_role;
alter table public.items add constraint item_photos_limit check (extra_images is null or private.valid_item_photos(business_id,image_url,extra_images));
-- Update installed functions preserving role and publication checks.
do $migration$
declare src text; pair text[];
begin
 src:=pg_get_functiondef('private.brosura_workspace_v1(uuid,text,jsonb)'::regprocedure);
 foreach pair slice 1 in array array[
  ['''image_url'',''destination_url''','''image_url'',''extra_images'',''destination_url'''],
  ['image_url,destination_url,packages,published)','image_url,extra_images,destination_url,packages,published)'],
  ['next_item.image_url,next_item.destination_url','next_item.image_url,next_item.extra_images,next_item.destination_url'],
  ['image_url=next_item.image_url,','image_url=next_item.image_url,extra_images=next_item.extra_images,'],
  ['v:=to_jsonb(it)||(ip->target::text);',$patch$v:=to_jsonb(it)||(ip->target::text);
  if not private.valid_item_photos(b.id,v->>'image_url',v->'extra_images') then raise exception 'Invalid item photos' using errcode='23514';end if;$patch$]
 ] loop
  if array_length(string_to_array(src,pair[1]),1) is distinct from 2 then raise exception 'Unexpected workspace version'; end if;
  src:=replace(src,pair[1],pair[2]);
 end loop;
 execute src;
 src:=pg_get_functiondef('public.brosura_public_snapshot_v1(text,uuid)'::regprocedure);
 if strpos(src,'i.image_url,i.destination_url')=0 then raise exception 'Unexpected snapshot version';end if;
 execute replace(src,'i.image_url,i.destination_url','i.image_url,i.extra_images,i.destination_url');
 src:=pg_get_functiondef('public.brosura_media_visible(text)'::regprocedure);
 if strpos(src,'i.image_url=any(urls)')=0 then raise exception 'Unexpected media visibility version';end if;
 execute replace(src,'i.image_url=any(urls)','(i.image_url=any(urls) or i.extra_images ?| urls)');
end $migration$;
notify pgrst,'reload schema';
