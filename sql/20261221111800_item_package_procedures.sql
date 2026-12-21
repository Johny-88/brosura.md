-- Accept the new procedure unit without changing existing package values or grants.
set local lock_timeout='4s';
create or replace function private.valid_item_packages(p jsonb, regular numeric, promo numeric)
returns boolean language plpgsql immutable security invoker set search_path='' as $$
declare r jsonb; q integer; total numeric; prev integer:=1;
begin
 if p is null or p='null'::jsonb then return true; end if;
 if regular is null or regular<=0 or regular<>round(regular,2) or promo is not null
 or jsonb_typeof(p)<>'object' or p-array['unit','rows','end']<>'{}'::jsonb
 or coalesce(p->>'unit','') not in ('piece','session','procedure','consultation','hour','day','lesson')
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
