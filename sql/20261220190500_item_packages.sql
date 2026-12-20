-- Item-owned package pricing. Existing rows stay unchanged. Drafts use the same
-- business-scoped item patches, publication transaction and deletion lifecycle.
set local lock_timeout='4s';
alter table public.items add column packages jsonb;
grant select(packages) on public.items to anon,authenticated;
create function private.valid_item_packages(p jsonb, regular numeric, promo numeric)
returns boolean language plpgsql immutable security invoker set search_path='' as $$
declare r jsonb; q integer; total numeric; prev integer:=1;
begin
 if p is null or p='null'::jsonb then return true; end if;
 if regular is null or regular<=0 or regular<>round(regular,2) or promo is not null
 or jsonb_typeof(p)<>'object' or p-array['unit','rows','end']<>'{}'::jsonb
 or coalesce(p->>'unit','') not in ('piece','session','consultation','hour','day','lesson')
 or jsonb_typeof(p->'rows') is distinct from 'array' or jsonb_array_length(p->'rows') not between 1 and 5 then return false; end if;
 if p?'end' and (jsonb_typeof(p->'end')<>'string' or p->>'end' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}[.][0-9]{3}Z$') then return false; end if;
 if p?'end' then perform (p->>'end')::timestamptz; end if;
 for r in select value from jsonb_array_elements(p->'rows') loop
  if jsonb_typeof(r)<>'object' or r-array['qty','total','url']<>'{}'::jsonb
   or jsonb_typeof(r->'qty') is distinct from 'number' or jsonb_typeof(r->'total') is distinct from 'number'
   or (r?'url' and (jsonb_typeof(r->'url')<>'string' or not private.valid_item_checkout_url(r->>'url'))) then return false; end if;
  q:=(r->>'qty')::integer; total:=(r->>'total')::numeric;
  if q<=prev or q>9999 or total<=0 or total>=regular*q or total<>round(total,2) then return false; end if;
  prev:=q;
 end loop;
 return true;
exception when data_exception then return false;
end $$;
revoke all on function private.valid_item_packages(jsonb,numeric,numeric) from public,anon;
grant execute on function private.valid_item_packages(jsonb,numeric,numeric) to authenticated,service_role;
alter table public.items add constraint valid_package_pricing check (packages is null or private.valid_item_packages(packages,price,offer_price));
-- Extend the installed functions in place without changing their grants, security,
-- ownership checks or unrelated fields. Abort if any expected fragment changed.
do $migration$
declare src text; pair text[];
begin
 src:=pg_get_functiondef('private.brosura_workspace_v1(uuid,text,jsonb)'::regprocedure);
 foreach pair slice 1 in array array[
  ['''destination_url'',''published''','''destination_url'',''packages'',''published'''],
  ['image_url,destination_url,published)','image_url,destination_url,packages,published)'],
  ['next_item.destination_url,false)','next_item.destination_url,next_item.packages,false)'],
  ['destination_url=next_item.destination_url,','destination_url=next_item.destination_url,packages=next_item.packages,'],
  ['v:=to_jsonb(it)||(ip->target::text);',$patch$v:=to_jsonb(it)||(ip->target::text);
  if not private.valid_item_packages(v->'packages',(v->>'price')::numeric,(v->>'offer_price')::numeric) then raise exception 'Invalid package pricing' using errcode='23514';end if;$patch$]
 ] loop
  if array_length(string_to_array(src,pair[1]),1) is distinct from 2 then raise exception 'Unexpected workspace version'; end if;
  src:=replace(src,pair[1],pair[2]);
 end loop;
 execute src;
 src:=pg_get_functiondef('public.brosura_public_snapshot_v1(text,uuid)'::regprocedure);
 if strpos(src,'i.destination_url,i.category')=0 then raise exception 'Unexpected snapshot version';end if;
 execute replace(src,'i.destination_url,i.category','i.destination_url,i.packages,i.category');
end $migration$;
notify pgrst,'reload schema';
