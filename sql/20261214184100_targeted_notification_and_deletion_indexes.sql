-- Target high-growth relationship lookups used in account deletion and notification retention.
-- Do not blanket-index every informational advisor finding.
set local lock_timeout='3s';
create index subscriptions_user_history_idx on public.subscriptions(user_id);
create index audience_identity_permissions_business_fk_idx on private.audience_identity_permissions(business_id);
create index device_push_jobs_subscription_fk_idx on private.device_push_jobs(subscription_id);
create index visitor_notification_reads_event_fk_idx on private.visitor_notification_reads(event_id);
create index brochure_notification_events_item_fk_idx on private.brochure_notification_events(item_id);
create index sms_jobs_user_fk_idx on private.sms_jobs(user_id);
