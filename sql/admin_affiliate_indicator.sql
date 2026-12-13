-- Admin-only catalogue: expose only a boolean, not affiliate identity or financial data.
begin;
CREATE OR REPLACE FUNCTION private.admin_catalog_page(p_search text, p_filter text, p_offset integer, p_limit integer, p_business_id uuid, p_item_offset integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare q text:=left(lower(trim(coalesce(p_search,''))),120);off integer:=greatest(0,coalesce(p_offset,0));lim integer:=least(20,greatest(1,coalesce(p_limit,20)));ioff integer:=greatest(0,coalesce(p_item_offset,0));outdata jsonb;
begin
 perform private.notification_admin_check();
 if p_business_id is not null then
  return jsonb_build_object('items',coalesce((select jsonb_agg(to_jsonb(i) order by i.id) from (select id,business_id,title_ro,title_ru,title_en,published,moderation_hidden from public.items where business_id=p_business_id and deleted_at is null order by id offset ioff limit 30)i),'[]'::jsonb),'total',(select count(*) from public.items where business_id=p_business_id and deleted_at is null),'offset',ioff);
 end if;
 if p_filter is null or p_filter not in ('all','published','draft','suspended') then raise exception 'Invalid filter';end if;
 with matching as materialized(select b.id from public.businesses b where (p_filter='all' or (p_filter='published' and b.published and b.access_status='active') or (p_filter='draft' and not b.published and b.access_status='active') or (p_filter='suspended' and b.access_status in ('suspended','paused'))) and (q='' or strpos(lower(concat_ws(' ',b.name,b.slug,b.custom_slug)),q)>0 or exists(select 1 from public.items i where i.business_id=b.id and i.deleted_at is null and strpos(lower(concat_ws(' ',i.title_ro,i.title_ru,i.title_en)),q)>0))),
 page as (select b.id,b.name,b.slug,b.custom_slug,b.access_status,b.published,b.category_key,b.created_at from matching m join public.businesses b on b.id=m.id order by b.id offset off limit lim),
 rows as (select p.*,exists(select 1 from private.affiliate_referrals ar where ar.business_id=p.id) affiliate_referred,private.billing_snapshot(p.id) billing,(select count(*) from public.items i where i.business_id=p.id and i.deleted_at is null) item_total,coalesce((select jsonb_agg(to_jsonb(i) order by i.id) from (select id,business_id,title_ro,title_ru,title_en,published,moderation_hidden from public.items where business_id=p.id and deleted_at is null order by id limit 30)i),'[]'::jsonb) items from page p)
 select jsonb_build_object('businesses',coalesce((select jsonb_agg(to_jsonb(r) order by r.id) from rows r),'[]'::jsonb),'total',(select count(*) from matching),'offset',off,'totals',jsonb_build_object('businesses',(select count(*) from public.businesses),'published',(select count(*) from public.businesses where published and access_status='active'),'suspended',(select count(*) from public.businesses where access_status='suspended'),'items',(select count(*) from public.items where deleted_at is null)),'sms_price_bani',(select sms_price_bani from private.billing_settings where id)) into outdata;
 return outdata;
end$function$;
commit;
