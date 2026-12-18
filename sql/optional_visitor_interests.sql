-- Interest preferences are optional. Keep validation of category keys and existing privileges.
ALTER TABLE private.visitor_interests DROP CONSTRAINT visitor_interests_category_keys_check;

CREATE OR REPLACE FUNCTION private.validate_visitor_interests(p_keys text[])
 RETURNS text[]
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare cleaned text[];
begin
 select coalesce(array_agg(distinct k order by k), '{}'::text[]) into cleaned from unnest(p_keys) k where k is not null;
 if exists(select 1 from unnest(cleaned) k where not exists(select 1 from private.interest_categories c where c.key=k)) then raise exception 'Choose valid categories' using errcode='22023';end if;
 return cleaned;
end $function$;
