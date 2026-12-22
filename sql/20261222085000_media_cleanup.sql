-- Only keys actually detached from media fields enter this queue. No bucket sweep.
set local lock_timeout='4s';
create table private.media_cleanup (
 id uuid primary key default gen_random_uuid(),
 business_id uuid not null references public.businesses(id) on delete cascade,
 path text unique not null,
 object_id uuid not null,
 due timestamptz not null default now(),
 lease uuid,
 attempts integer not null default 0,
 failed boolean not null default false,
 queued timestamptz not null default now()
);
alter table private.media_cleanup enable row level security;
revoke all on private.media_cleanup from public,anon,authenticated,service_role;
create index media_cleanup_due on private.media_cleanup(due,id);
create index media_cleanup_owner on private.media_cleanup(business_id);
create index media_cleanup_lease on private.media_cleanup(lease) where lease is not null;

-- Project URLs in typed media positions only. Other text cannot trigger removal.
create function private.media_keys(doc jsonb) returns text[]
language sql immutable set search_path='' as $$
 with parts as (
  select doc as v union all select doc->'business_patch'
  union all select value from jsonb_each(coalesce(nullif(doc->'item_patches','null'),'{}'))
 ), urls as (
  select jsonb_path_query(v,'strict $.logo_url','{}',true) u from parts
  union all select jsonb_path_query(v,'strict $.cover_url','{}',true) from parts
  union all select jsonb_path_query(v,'strict $.design.logo','{}',true) from parts
  union all select jsonb_path_query(v,'strict $.design.coverImage','{}',true) from parts
  union all select jsonb_path_query(v,'strict $.design.banner','{}',true) from parts
  union all select jsonb_path_query(v,'strict $.brochure_content.gallery[*]','{}',true) from parts
  union all select jsonb_path_query(v,'strict $.brochure_content.videos[*]','{}',true) from parts
  union all select jsonb_path_query(v,'strict $.brochure_content.comparisons[*].before','{}',true) from parts
  union all select jsonb_path_query(v,'strict $.brochure_content.comparisons[*].after','{}',true) from parts
  union all select jsonb_path_query(v,'strict $.image_url','{}',true) from parts where v->>'deleted_at' is null
  union all select jsonb_path_query(v,'strict $.extra_images[*]','{}',true) from parts where v->>'deleted_at' is null
 )
 select array(select distinct split_part(u#>>'{}','/brochure-images/',2) from urls
 where u#>>'{}' ~ '^https://(eyzcrtrnpngixcpdvzlg|qynruylnpbfahlswarbe)[.]supabase[.]co/storage/v1/object/public/brochure-images/([a-f0-9-]{36}/){2}[a-f0-9-]{36}[.](jpg|png|webp|gif|mp4|webm)$' order by 1)
$$;

create function private.track_media_changes() returns trigger
language plpgsql security definer set search_path='' as $$
declare
 prior text[]:='{}'; current_keys text[]:='{}'; k text; bid uuid; uid uuid; obj uuid; owned boolean;
begin
 if tg_op<>'INSERT' then prior:=private.media_keys(to_jsonb(old));end if;
 if tg_op<>'DELETE' then current_keys:=private.media_keys(to_jsonb(new));end if;
 if prior=current_keys then return null;end if;
 if tg_table_name='businesses' then bid:=new.id;
 elsif tg_op='DELETE' then bid:=old.business_id;else bid:=new.business_id;end if;
 select owner_id into uid from public.businesses where id=bid;
 -- Account deletion already owns its entire storage prefix.
 if not found then return null;end if;
 for k in select distinct x from unnest(prior||current_keys) x
  where (x=any(prior))<>(x=any(current_keys)) order by x loop
  owned:=private.account_media_matches(k,uid::text,uid,bid);
  if not owned and not k=any(current_keys) then continue;end if;
  perform pg_advisory_xact_lock(hashtextextended(k,412));
  select o.id into obj from storage.objects o where o.bucket_id='brochure-images' and o.name=k;
  if k=any(current_keys) then
   if obj is null or exists(select from private.media_cleanup where path=k and lease is not null) then
    raise exception 'Media unavailable. Refresh the editor.' using errcode='23514';
   end if;
   if owned then delete from private.media_cleanup where path=k;end if;
  elsif obj is not null then
   insert into private.media_cleanup(business_id,path,object_id) values(bid,k,obj) on conflict(path) do nothing;
  end if;
 end loop;
 return null;
end $$;
create trigger track_media after insert or update of logo_url,cover_url,design,brochure_content on public.businesses for each row execute function private.track_media_changes();
create trigger track_media after insert or update of image_url,extra_images,deleted_at or delete on public.items for each row execute function private.track_media_changes();
create trigger track_media after insert or update of business_patch,item_patches or delete on public.brosura_workspace_drafts for each row execute function private.track_media_changes();
create trigger track_media after insert or update of design or delete on public.brochure_design_drafts for each row execute function private.track_media_changes();

create function private.media_retry(job uuid) returns void language plpgsql set search_path='' as $$
begin
 update private.media_cleanup set failed=true,lease=null,
 due=now()+make_interval(secs=>least(3600,30*power(2,least(7,attempts))::int)) where id=job;
 begin perform public.ops_report_issue('storage_error');exception when others then null;end;
end $$;

-- Keep the existing worker protocol. Account deletion always has priority.
create function private.dispatch_cleanup(p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 result jsonb; j private.media_cleanup%rowtype; batch uuid:=gen_random_uuid();
 shared boolean; first_id uuid; bid uuid; uid uuid; keys text[]:='{}'; obj storage.objects%rowtype;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Worker only' using errcode='42501';end if;
 if p_action in ('ack','fail') and exists(select from private.media_cleanup where id=(p_data->>'id')::uuid) then
  if not exists(select from private.media_cleanup where id=(p_data->>'id')::uuid and lease=(p_data->>'lease')::uuid and due>now() for update)
   then raise exception 'Stale lease';end if;
  for j in select * from private.media_cleanup where lease=(p_data->>'lease')::uuid for update loop
   if exists(select from storage.objects where bucket_id='brochure-images' and name=j.path) then
    perform private.media_retry(j.id);
   else delete from private.media_cleanup where id=j.id;end if;
  end loop;
  return '{}'::jsonb;
 end if;
 result:=private.account_worker(p_action,p_data);
 if p_action<>'take' or result<>'{}'::jsonb or not exists(select from private.account_control where enabled) then return result;end if;
 select business_id into bid from private.media_cleanup where due<=now() order by due,id limit 1;
 if bid is null then return result;end if;
 select owner_id into uid from public.businesses where id=bid and access_status='active' for share skip locked;
 if not found then
  update private.media_cleanup set due=now()+interval '5 minutes' where business_id=bid and due<=now();
  return result;
 end if;
 -- One cross-business check for the batch, then scope checks to the owner
 -- unless shared references were detected.
 shared:=private.account_shared_media(bid,uid);
 for j in select * from private.media_cleanup where business_id=bid and due<=now() order by due,id limit 20 for update skip locked loop
  if not pg_try_advisory_xact_lock(hashtextextended(j.path,412)) then continue;end if;
  select * into obj from storage.objects where bucket_id='brochure-images' and name=j.path;
  if not found then delete from private.media_cleanup where id=j.id;continue;end if;
  if j.lease is not null or obj.id<>j.object_id
   or to_jsonb(obj)->>'archived_at' is not null or to_jsonb(obj)->>'is_versioned'='true'
   or to_jsonb(obj)->>'is_delete_marker'='true' or not private.account_media_matches(j.path,obj.owner_id,uid,bid) then
   perform private.media_retry(j.id);continue;
  end if;
  -- Unpublished, hidden, and other businesses' references are protected too.
  if exists(select from public.businesses b where (shared or b.id=bid) and strpos(to_jsonb(b)::text,j.path)>0)
   or exists(select from public.items i where (shared or i.business_id=bid) and deleted_at is null and strpos(to_jsonb(i)::text,j.path)>0)
   or exists(select from public.brosura_workspace_drafts d where (shared or d.business_id=bid) and strpos(to_jsonb(d)::text,j.path)>0)
   or exists(select from public.brochure_design_drafts d where (shared or d.business_id=bid) and strpos(to_jsonb(d)::text,j.path)>0) then
   delete from private.media_cleanup where id=j.id;continue;
  end if;
  update private.media_cleanup set lease=batch,due=now()+interval '2 minutes',attempts=least(attempts+1,10) where id=j.id;
  first_id:=coalesce(first_id,j.id);keys:=array_append(keys,j.path);
 end loop;
 if first_id is null then return result;end if;
 return jsonb_build_object('id',first_id,'lease',batch,'business',bid,'owner',uid,
  'paths',keys,'before',cardinality(keys),'total',cardinality(keys));
end $$;
revoke all on function private.media_keys(jsonb),private.track_media_changes(),private.media_retry(uuid),private.dispatch_cleanup(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function private.dispatch_cleanup(text,jsonb) to service_role;
create or replace function public.account_cleanup_worker(p_action text,p_data jsonb default '{}') returns jsonb
 language sql security invoker set search_path='' as $$select private.dispatch_cleanup(p_action,p_data)$$;

-- Issue Centre: preserve the installed MFA check and all existing indicators.
do $migration$
declare src text; anchor text:='union all select ''cleanup_worker'',''storage''';
begin
 src:=pg_get_functiondef('private.admin_issue_centre()'::regprocedure);
 if array_length(string_to_array(src,anchor),1) is distinct from 2 then raise exception 'Unexpected Issue Centre version';end if;
 execute replace(src,anchor,$extra$union all select 'media_cleanup_pending','storage','warning',(select count(*) from (select 1 from private.media_cleanup where failed or (lease is not null and due<now()) or queued<now()-interval '15 minutes' limit 501) delayed),'[]'::jsonb
 $extra$||anchor);
end $migration$;
