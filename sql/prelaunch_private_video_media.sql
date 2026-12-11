CREATE OR REPLACE FUNCTION public.brosura_media_owner_access(p_key text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare bid uuid;
begin
 if auth.uid() is null or p_key is null or p_key !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|gif|mp4|webm)$' or split_part(p_key,'/',1)<>auth.uid()::text then return false;end if;
 bid:=split_part(p_key,'/',2)::uuid;
 return exists(select 1 from public.businesses b where b.id=bid and b.owner_id=auth.uid() and b.access_status='active');
end$function$
;
CREATE OR REPLACE FUNCTION public.brosura_media_visible(p_key text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare bid uuid; urls text[];
begin
 if p_key is null or p_key !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|gif|mp4|webm)$' then return false; end if;
 bid:=split_part(p_key,'/',2)::uuid;
 urls:=array['https://eyzcrtrnpngixcpdvzlg.supabase.co/storage/v1/object/public/brochure-images/'||p_key,'https://qynruylnpbfahlswarbe.supabase.co/storage/v1/object/public/brochure-images/'||p_key];
 return exists(select 1 from public.businesses b where b.id=bid and b.published and b.access_status='active' and (
 b.logo_url=any(urls) or b.cover_url=any(urls) or b.design->>'logo'=any(urls) or b.design->>'coverImage'=any(urls) or b.design->>'banner'=any(urls)
 or exists(select 1 from unnest(urls) u(url) where (b.brochure_content->'gallery') @> jsonb_build_array(u.url) or (b.brochure_content->'videos') @> jsonb_build_array(u.url) or (b.brochure_content->'comparisons') @> jsonb_build_array(jsonb_build_object('before',u.url)) or (b.brochure_content->'comparisons') @> jsonb_build_array(jsonb_build_object('after',u.url)))
 or exists(select 1 from public.items i where i.business_id=b.id and i.published and not i.moderation_hidden and i.deleted_at is null and i.image_url=any(urls))));
end$function$
;