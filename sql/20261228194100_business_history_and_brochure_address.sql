-- Keep the public business name on its deletion event and return the current brochure address.
begin;
set local lock_timeout='4s';

create or replace function private.admin_redact_deleted_account() returns trigger
 language plpgsql security definer set search_path='' as $$
begin
 update private.account_events e set previous_value=e.previous_value-'name',new_value=e.new_value-'name'
 where e.subject=new.subject and (e.kind=new.kind or (new.kind='person' and e.kind='consumer'))
  and (e.previous_value ? 'name' or e.new_value ? 'name');
 -- The lifecycle writes the delete event while the locked business row still exists.
 if new.kind='business' then
  update private.account_events e
   set previous_value=coalesce(e.previous_value,'{}'::jsonb)||jsonb_build_object('name',b.name)
   from public.businesses b
   where e.id=new.id and b.id=new.target_id and nullif(btrim(b.name),'') is not null;
 end if;
 if new.kind in ('consumer','person') and new.target_id is not null then
  delete from private.notification_campaigns c using private.notification_recipients r
   where c.scope='account' and r.campaign_id=c.id and r.user_id=new.target_id;
 end if;
 return new;
end $$;

create or replace function private.account_history(p_data jsonb) returns jsonb
 language sql stable set search_path='' as $$
 with input as (
  select nullif(p_data->>'kind','') kind,nullif(p_data->>'action','') action,
   nullif(p_data->>'id','')::uuid target,nullif(p_data->>'actor','')::uuid actor,
   nullif(p_data->>'from','')::date date_from,nullif(p_data->>'to','')::date date_to,
   left(lower(trim(coalesce(p_data->>'query',''))),120) query,
   greatest(0,least(1000000,coalesce((p_data->>'offset')::int,0))) skip,
   p_data->>'order'='oldest' oldest
 ), matches as (
  select e.id,e.kind,e.target_id,e.actor,e.action,e.reason,e.state,e.attempts,e.failure,e.created_at,e.completed_at,e.removed,
   e.previous_value,e.new_value,coalesce(b.name,a.display_name,
    case when e.kind='business' and e.action='delete' then e.previous_value->>'name' end,
    case when u.id is not null then coalesce(nullif(p.display_name,''),nullif(u.raw_user_meta_data->>'full_name',''),
      nullif(u.raw_user_meta_data->>'name',''),u.email) end) account_name,
   coalesce(b.id,a.id,u.id) is_live
  from private.account_events e cross join input i
  left join public.businesses b on e.kind='business' and b.id=e.target_id
  left join private.affiliate_accounts a on e.kind='affiliate' and a.id=e.target_id
  left join auth.users u on e.kind in ('person','consumer') and u.id=e.target_id
   and private.account_role_status('consumer',u.id,'active')<>'deleted'
  left join public.profiles p on p.id=u.id
  where (i.kind is null or i.kind=e.kind or (i.kind='consumer' and e.kind='person'))
   and (i.target is null or e.subject=private.account_hash(i.target::text))
   and (i.actor is null or i.actor=e.actor) and (i.action is null or i.action=e.action)
   and (i.date_from is null or e.created_at>=i.date_from::timestamp at time zone 'Europe/Chisinau')
   and (i.date_to is null or e.created_at<(i.date_to+1)::timestamp at time zone 'Europe/Chisinau')
   and (i.query='' or strpos(lower(concat_ws(' ',e.target_id,b.name,a.display_name,p.display_name,
     case when e.kind='business' and e.action='delete' then e.previous_value->>'name' end,
     u.raw_user_meta_data->>'full_name',u.raw_user_meta_data->>'name',u.email)),i.query)>0
     or (i.query ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' and e.subject=private.account_hash(i.query)))
  order by case when i.oldest then e.created_at end asc,e.created_at desc,e.id
  limit 21 offset (select skip from input)
 )
 select jsonb_build_object('rows',coalesce((select jsonb_agg(to_jsonb(r)) from (select * from matches limit 20) r),'[]'),
  'more',(select count(*)>20 from matches))
$$;

-- Extend the business review response without changing the internal slug or its callers.
do $migration$
declare
 definition text:=pg_get_functiondef('private.account_plan(text,uuid)'::regprocedure);
 changed text;
begin
 changed:=replace(definition,$old$'slug',b.slug,'published',b.published$old$,
  $new$'slug',b.slug,'custom_slug',b.custom_slug,'published',b.published$new$);
 if changed=definition then raise exception 'Unexpected business review details'; end if;
 execute changed;
end
$migration$;
commit;
