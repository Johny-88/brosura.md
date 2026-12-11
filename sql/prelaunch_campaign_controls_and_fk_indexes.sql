-- Pre-launch development hardening. Production execution requires separate release approval.
-- Three covering indexes: existing FK cascades on favourites/subscriptions and URL registry.
-- These support item/business deletion without scanning growing child tables; no index removals.
-- Staging statistics showed 14 favourites, 31 subscriptions and 10 registry matching statements;
-- these are synthetic development workload counts, not a production benchmark.
create index if not exists favorites_item_fk_idx on public.favorites (item_id);
create index if not exists subscriptions_business_item_fk_idx on public.subscriptions (business_id,item_id);
create index if not exists brochure_url_registry_business_fk_idx on private.brochure_url_registry (business_id);
-- Preserve platform/essential notification settings. Disable commercial delivery at launch.
update private.notification_control set business_enabled=false,business_testing_mode=false,updated_at=now()
where id and (business_enabled is distinct from false or business_testing_mode is distinct from false);
update private.billing_settings set sms_enabled=false where id and sms_enabled is distinct from false;
do $$begin
 if not exists(select 1 from private.notification_control where id and not business_enabled and not business_testing_mode) then raise exception 'Commercial campaign configuration unsafe';end if;
 if not exists(select 1 from private.billing_settings where id and not sms_enabled) then raise exception 'SMS configuration unsafe';end if;
end$$;
