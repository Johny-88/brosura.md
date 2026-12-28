-- Scoped inbox notices and name changes in the existing administration history.
begin;
set local lock_timeout='4s';

alter table private.notification_campaigns
 drop constraint notification_campaigns_scope_check,
 add constraint notification_campaigns_scope_check check(
  scope in ('all','business','category','item') or
  (scope='account' and status in ('sent','withdrawn') and notice_type='service'
   and business_id is null and delivery_channel='platform' and target='' and link='')
 );
alter table private.account_events
 drop constraint account_events_action_check,
 add constraint account_events_action_check check(
  action in ('suspend','restore','delete','block','unblock','edit','publish','unpublish','status','notify')
 );

create function private.admin_send_consumer_notice(p_actor uuid,p_target uuid,p_title text,p_body text,p_reason text)
 returns jsonb language plpgsql set search_path='' as $$
declare
 notice_id uuid:=gen_random_uuid();
 title_text text:=btrim(coalesce(p_title,''));
 body_text text:=btrim(coalesce(p_body,''));
begin
 if length(title_text) not between 1 and 100 or length(body_text) not between 1 and 600 then
  raise exception 'Invalid account notice';
 end if;
 if not exists(select from auth.users where id=p_target and deleted_at is null and not coalesce(is_anonymous,false)
   and not coalesce(banned_until>now(),false) and not private.account_email_blocked(email))
  or private.account_role_status('consumer',p_target,'active')<>'active'
  or exists(select from private.account_holds where kind='person' and target=p_target) then
  raise exception 'Consumer inbox unavailable' using errcode='42501';
 end if;
 -- A sent account notice has one explicit inbox recipient and no fan-out or push job.
 insert into private.notification_campaigns(id,name,title,body,scope,target,source,link,status,created_by,
  ttl_days,notice_type,delivery_channel,sent_at,expires_at)
 values(notice_id,'Notificare pentru utilizator',title_text,body_text,'account','','web','','sent',p_actor,
  14,'service','platform',now(),now()+interval '14 days');
 insert into private.notification_recipients(campaign_id,user_id,delivered_at)
 values(notice_id,p_target,now());
 insert into private.account_events(actor,kind,subject,target_id,action,reason,new_value)
 values(p_actor,'consumer',private.account_hash(p_target::text),p_target,'notify',p_reason,'{"channel":"inbox"}');
 return jsonb_build_object('state','complete','notice',notice_id);
end $$;
revoke all on function private.admin_send_consumer_notice(uuid,uuid,text,text,text)
 from public,anon,authenticated,service_role;

-- Erase recorded name values and private notices for the affected role when its deletion commits.
create function private.admin_redact_deleted_account() returns trigger
 language plpgsql security definer set search_path='' as $$
begin
 update private.account_events e set previous_value=e.previous_value-'name',new_value=e.new_value-'name'
 where e.subject=new.subject and (e.kind=new.kind or (new.kind='person' and e.kind='consumer'))
  and (e.previous_value ? 'name' or e.new_value ? 'name');
 if new.kind in ('consumer','person') and new.target_id is not null then
  delete from private.notification_campaigns c using private.notification_recipients r
   where c.scope='account' and r.campaign_id=c.id and r.user_id=new.target_id;
 end if;
 return new;
end $$;
revoke all on function private.admin_redact_deleted_account() from public,anon,authenticated,service_role;
create trigger admin_redact_deleted_account after insert on private.account_events
 for each row when(new.action='delete') execute function private.admin_redact_deleted_account();

-- Extend the installed, MFA-protected lifecycle RPC. Refuse to install over a changed definition.
do $migration$
declare
 definition text:=pg_get_functiondef('private.account_manage(text,jsonb)'::regprocedure);
 changed text;
begin
 changed:=replace(definition,$old$not in ('preview','suspend','restore','delete','block','unblock','edit')$old$,
  $new$not in ('preview','suspend','restore','delete','block','unblock','edit','notify')$new$);
 if changed=definition then raise exception 'Unexpected account action validation'; end if;
 definition:=changed;

 changed:=replace(definition,$old$ if p_action='edit' then r:='other'; end if;$old$,
  $new$ if p_action in ('edit','notify') then r:='other'; end if;$new$);
 if changed=definition then raise exception 'Unexpected account reason validation'; end if;
 definition:=changed;

 changed:=replace(definition,$old$
 if saved is distinct from private.account_hash(snapshot::text) then raise exception 'Review expired or changed'; end if;
 if p_action='edit' then
$old$,$new$
 if saved is distinct from private.account_hash(snapshot::text) then raise exception 'Review expired or changed'; end if;
 if p_action='notify' then
  if k<>'consumer' or previous_state<>'active' or coalesce(snapshot->>'blocked','') in ('administrator','identity_restricted')
   or jsonb_typeof(p_data->'title') is distinct from 'string' or jsonb_typeof(p_data->'message') is distinct from 'string' then
   raise exception 'Consumer inbox unavailable' using errcode='42501';
  end if;
  return private.admin_send_consumer_notice(actor_id,t,p_data->>'title',p_data->>'message',r);
 end if;
 if p_action='edit' then
$new$);
 if changed=definition then raise exception 'Unexpected account review validation'; end if;
 definition:=changed;

 changed:=replace(definition,$old$   'name_changed',case when new_name is distinct from snapshot->'details'->>'name' then true end,
$old$,$new$   'name_changed',case when new_name is distinct from snapshot->'details'->>'name' then true end,
   'name',case when new_name is distinct from snapshot->'details'->>'name' then new_name end,
$new$);
 if changed=definition then raise exception 'Unexpected account edit fields'; end if;
 definition:=changed;

 changed:=replace(definition,$old$    jsonb_strip_nulls(jsonb_build_object('city',case when changed_fields ? 'city' then snapshot->'details'->>'city' end,
$old$,$new$    jsonb_strip_nulls(jsonb_build_object('name',case when changed_fields ? 'name' then snapshot->'details'->>'name' end,
     'city',case when changed_fields ? 'city' then snapshot->'details'->>'city' end,
$new$);
 if changed=definition then raise exception 'Unexpected account edit history'; end if;
 execute changed;
end
$migration$;
commit;
