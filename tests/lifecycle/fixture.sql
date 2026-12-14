-- Synthetic contract fixture. No real accounts, provider credentials or production inserts.
-- Column types and relationship keys only. Does not emulate Supabase RLS, storage or delivery.
create role anon; create role authenticated; create role service_role;
create schema private; create schema homepage_preview_private; create schema storage; create schema auth;
create table auth.users (id uuid primary key,email text,raw_user_meta_data jsonb,deleted_at timestamptz,banned_until timestamptz,phone text,created_at timestamptz,email_confirmed_at timestamptz);
create table auth.sessions (id uuid primary key,user_id uuid references auth.users on delete cascade,not_after timestamptz);
create table storage.objects (id uuid primary key,owner uuid,owner_id text,bucket_id text default 'brochure-images',name text);
create function auth.uid() returns uuid language sql as $$select current_setting('mock.user_id')::uuid$$;
create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('session_id',current_setting('mock.session_id'))$$;
create function auth.role() returns text language sql as $$select current_setting('mock.role')$$;
create table brochure_design_drafts (
  "design" jsonb,
  "updated_at" timestamp with time zone,
  "business_id" uuid,
  PRIMARY KEY (business_id)
);
create table brosura_public_revisions (
  "revision" uuid,
  "business_id" uuid,
  PRIMARY KEY (business_id)
);
create table brosura_workspace_drafts (
  "updated_at" timestamp with time zone,
  "business_id" uuid,
  "item_patches" jsonb,
  "business_patch" jsonb,
  PRIMARY KEY (business_id)
);
create table businesses (
  "id" uuid,
  "city" text,
  "name" text,
  "slug" text,
  "design" jsonb,
  "website" text,
  "logo_url" text,
  "owner_id" uuid,
  "cover_url" text,
  "published" boolean,
  "created_at" timestamp with time zone,
  "custom_slug" text,
  "headline_en" text,
  "headline_ro" text,
  "headline_ru" text,
  "category_key" text,
  "slug_aliases" text[],
  "access_status" text,
  "contact_phone" text,
  "description_en" text,
  "description_ro" text,
  "description_ru" text,
  "contact_details" jsonb,
  "brochure_content" jsonb,
  "brosura_category_map" jsonb,
  "brosura_business_search" text,
  PRIMARY KEY (id),
  UNIQUE (slug)
);
create table campaigns (
  "id" uuid,
  "name" text,
  "scope" text,
  "status" text,
  "item_id" uuid,
  "category" text,
  "created_at" timestamp with time zone,
  "message_en" text,
  "message_ro" text,
  "message_ru" text,
  "updated_at" timestamp with time zone,
  "business_id" uuid,
  "update_type" text,
  "include_link" boolean,
  "link_item_id" uuid,
  "business_deleted_at" timestamp with time zone,
  "include_brochure_followers" boolean,
  PRIMARY KEY (id)
);
create table favorites (
  "item_id" uuid,
  "user_id" uuid,
  "created_at" timestamp with time zone,
  PRIMARY KEY (user_id, item_id)
);
create table homepage_preview_private.homepage_preview_settings (
  "paused" boolean,
  "singleton" boolean,
  PRIMARY KEY (singleton)
);
create table items (
  "id" uuid,
  "kind" text,
  "price" numeric(12,2),
  "category" text,
  "title_en" text,
  "title_ro" text,
  "title_ru" text,
  "image_url" text,
  "item_note" jsonb,
  "published" boolean,
  "created_at" timestamp with time zone,
  "deleted_at" timestamp with time zone,
  "business_id" uuid,
  "offer_price" numeric(12,2),
  "offer_ends_at" timestamp with time zone,
  "sort_position" integer,
  "description_en" text,
  "description_ro" text,
  "description_ru" text,
  "destination_url" text,
  "moderation_hidden" boolean,
  "brosura_title_search" text,
  "brosura_category_search" text,
  UNIQUE (business_id, id),
  PRIMARY KEY (id)
);
create table private.access_audit (
  "id" uuid,
  "actor_id" uuid,
  "created_at" timestamp with time zone,
  "new_status" text,
  "old_status" text,
  "business_id" uuid,
  PRIMARY KEY (id)
);
create table private.admin_users (
  "user_id" uuid,
  PRIMARY KEY (user_id)
);
create table private.affiliate_accounts (
  "id" uuid,
  "status" text,
  "user_id" uuid,
  "created_at" timestamp with time zone,
  "display_name" text,
  "referral_code" text,
  "application_answers" jsonb,
  PRIMARY KEY (id),
  UNIQUE (referral_code),
  UNIQUE (user_id)
);
create table private.affiliate_adjustments (
  "id" uuid,
  "actor" uuid,
  "reason" text,
  "created_at" timestamp with time zone,
  "receipt_id" uuid,
  "amount_bani" bigint,
  "affiliate_id" uuid,
  PRIMARY KEY (id),
  UNIQUE (receipt_id)
);
create table private.affiliate_audit (
  "id" bigint,
  "actor" uuid,
  "action" text,
  "details" jsonb,
  "created_at" timestamp with time zone,
  PRIMARY KEY (id)
);
create table private.affiliate_clicks (
  "token" uuid,
  "subid1" text,
  "subid2" text,
  "claimed_by" uuid,
  "clicked_at" timestamp with time zone,
  "expires_at" timestamp with time zone,
  "affiliate_id" uuid,
  "referral_code" text,
  UNIQUE (claimed_by),
  PRIMARY KEY (token)
);
create table private.affiliate_commissions (
  "terms_id" uuid,
  "created_at" timestamp with time zone,
  "fixed_bani" bigint,
  "receipt_id" uuid,
  "amount_bani" bigint,
  "affiliate_id" uuid,
  "recurring_bani" bigint,
  "paid_month_number" integer,
  PRIMARY KEY (receipt_id)
);
create table private.affiliate_payout_requests (
  "id" uuid,
  "status" text,
  "payout_id" uuid,
  "amount_bani" bigint,
  "resolved_at" timestamp with time zone,
  "resolved_by" uuid,
  "affiliate_id" uuid,
  "requested_at" timestamp with time zone,
  "resolution_reason" text,
  UNIQUE (payout_id),
  PRIMARY KEY (id)
);
create table private.affiliate_payouts (
  "id" uuid,
  "paid_at" timestamp with time zone,
  "created_at" timestamp with time zone,
  "amount_bani" bigint,
  "recorded_by" uuid,
  "affiliate_id" uuid,
  "payment_reference" text,
  UNIQUE (payment_reference),
  PRIMARY KEY (id)
);
create table private.affiliate_referral_codes (
  "code" text,
  "created_at" timestamp with time zone,
  "affiliate_id" uuid,
  PRIMARY KEY (code)
);
create table private.affiliate_referrals (
  "subid1" text,
  "subid2" text,
  "terms_id" uuid,
  "business_id" uuid,
  "affiliate_id" uuid,
  "attributed_at" timestamp with time zone,
  "referral_code" text,
  "trial_ends_at" timestamp with time zone,
  "tracking_clicked_at" timestamp with time zone,
  PRIMARY KEY (business_id)
);
create table private.affiliate_signup_claims (
  "token" uuid,
  "user_id" uuid,
  "created_at" timestamp with time zone,
  "business_id" uuid,
  "affiliate_id" uuid,
  UNIQUE (business_id),
  PRIMARY KEY (user_id),
  UNIQUE (token)
);
create table private.affiliate_subscription_receipts (
  "id" uuid,
  "plan" text,
  "source" text,
  "paid_at" timestamp with time zone,
  "amount_bani" bigint,
  "business_id" uuid,
  "payment_key" text,
  "recorded_at" timestamp with time zone,
  "recorded_by" uuid,
  "service_month" date,
  UNIQUE (business_id, service_month),
  UNIQUE (payment_key),
  PRIMARY KEY (id)
);
create table private.affiliate_terms (
  "id" uuid,
  "model" text,
  "rate_bps" integer,
  "created_at" timestamp with time zone,
  "created_by" uuid,
  "fixed_bani" bigint,
  "paid_months" integer,
  "affiliate_id" uuid,
  UNIQUE (id, affiliate_id),
  PRIMARY KEY (id)
);
create table private.audience_identity_permissions (
  "user_id" uuid,
  "granted_at" timestamp with time zone,
  "name_scope" text,
  "business_id" uuid,
  PRIMARY KEY (user_id, business_id)
);
create table private.billing_audit (
  "id" bigint,
  "actor" uuid,
  "action" text,
  "details" jsonb,
  "created_at" timestamp with time zone,
  "business_id" uuid,
  PRIMARY KEY (id)
);
create table private.billing_notes (
  "id" uuid,
  "note" text,
  "paid_at" timestamp with time zone,
  "amount_mdl" numeric(12,2),
  "created_at" timestamp with time zone,
  "business_id" uuid,
  "invoice_reference" text,
  PRIMARY KEY (id)
);
create table private.billing_provider_events (
  "event_id" text,
  "provider" text,
  "event_type" text,
  "business_id" uuid,
  "occurred_at" timestamp with time zone,
  "recorded_at" timestamp with time zone,
  PRIMARY KEY (provider, event_id)
);
create table private.billing_settings (
  "id" boolean,
  "sms_enabled" boolean,
  "sms_price_bani" integer,
  PRIMARY KEY (id)
);
create table private.brochure_daily_statistics (
  "day" date,
  "scope" text,
  "views" bigint,
  "shares" bigint,
  "target" text,
  "business_id" uuid,
  PRIMARY KEY (business_id, scope, target, day)
);
create table private.brochure_notification_events (
  "id" uuid,
  "kind" text,
  "item_id" uuid,
  "created_at" timestamp with time zone,
  "business_id" uuid,
  PRIMARY KEY (id)
);
create table private.brochure_url_registry (
  "slug" text,
  "business_id" uuid,
  PRIMARY KEY (slug)
);
create table private.brosura_stat_budget (
  "hits" integer,
  "event" text,
  "minute" timestamp with time zone,
  "business_id" uuid,
  PRIMARY KEY (business_id, event)
);
create table private.business_audience_summary_cache (
  "summary" jsonb,
  "business_id" uuid,
  "calculated_at" timestamp with time zone,
  PRIMARY KEY (business_id)
);
create table private.business_billing (
  "plan" text,
  "source" text,
  "expires_at" timestamp with time zone,
  "updated_at" timestamp with time zone,
  "business_id" uuid,
  "balance_bani" bigint,
  "manual_override" boolean,
  "last_provider_at" timestamp with time zone,
  "provider_reference" text,
  "upgrade_requested_at" timestamp with time zone,
  PRIMARY KEY (business_id)
);
create table private.business_campaign_frequency (
  "channel" text,
  "business_id" uuid,
  "campaign_id" uuid,
  "reserved_at" timestamp with time zone,
  PRIMARY KEY (channel, campaign_id)
);
create table private.campaign_counters (
  "reads" bigint,
  "clicks" bigint,
  "ignored" bigint,
  "push_opens" bigint,
  "recipients" bigint,
  "campaign_id" uuid,
  "push_failed" bigint,
  "both_openings" bigint,
  "push_accepted" bigint,
  "push_openings" bigint,
  "push_processing" bigint,
  "unique_openings" bigint,
  PRIMARY KEY (campaign_id)
);
create table private.device_push_jobs (
  "status" text,
  "attempts" integer,
  "retry_at" timestamp with time zone,
  "retryable" boolean,
  "claimed_at" timestamp with time zone,
  "created_at" timestamp with time zone,
  "campaign_id" uuid,
  "subscription_id" uuid,
  PRIMARY KEY (campaign_id, subscription_id)
);
create table private.device_push_keys (
  "id" boolean,
  PRIMARY KEY (id)
);
create table private.device_push_subscriptions (
  "id" uuid,
  "p256dh" text,
  "user_id" uuid,
  "endpoint" text,
  "consented_at" timestamp with time zone,
  "consent_version" text,
  UNIQUE (endpoint),
  PRIMARY KEY (id)
);
create table private.interest_categories (
  "key" text,
  PRIMARY KEY (key)
);
create table private.notification_archive_audit (
  "job_rows" bigint,
  "campaign_id" uuid,
  "recipient_rows" bigint,
  "last_archived_at" timestamp with time zone,
  PRIMARY KEY (campaign_id)
);
create table private.notification_campaigns (
  "id" uuid,
  "body" text,
  "link" text,
  "name" text,
  "scope" text,
  "title" text,
  "source" text,
  "status" text,
  "target" text,
  "sent_at" timestamp with time zone,
  "ttl_days" integer,
  "created_at" timestamp with time zone,
  "created_by" uuid,
  "expires_at" timestamp with time zone,
  "business_id" uuid,
  "notice_type" text,
  "delivery_channel" text,
  "business_deleted_at" timestamp with time zone,
  PRIMARY KEY (id)
);
create table private.notification_control (
  "id" boolean,
  "enabled" boolean,
  "updated_at" timestamp with time zone,
  "daily_limit" integer,
  "business_enabled" boolean,
  "business_testing_mode" boolean,
  PRIMARY KEY (id)
);
create table private.notification_delivery_queue (
  "last_error" text,
  "campaign_id" uuid,
  "next_run_at" timestamp with time zone,
  "completed_at" timestamp with time zone,
  PRIMARY KEY (campaign_id)
);
create table private.notification_recipient_queue (
  "cancelled" boolean,
  "campaign_id" uuid,
  "cursor_user" uuid,
  "next_run_at" timestamp with time zone,
  "completed_at" timestamp with time zone,
  "expected_count" bigint,
  "inserted_count" bigint,
  PRIMARY KEY (campaign_id)
);
create table private.notification_recipients (
  "read_at" timestamp with time zone,
  "user_id" uuid,
  "clicked_at" timestamp with time zone,
  "campaign_id" uuid,
  "delivered_at" timestamp with time zone,
  "push_opened_at" timestamp with time zone,
  "direct_push_opened_at" timestamp with time zone,
  PRIMARY KEY (campaign_id, user_id)
);
create table private.notification_retention_policy (
  "id" boolean,
  "enabled" boolean,
  "batch_size" integer,
  "days_after_expiry" integer,
  PRIMARY KEY (id)
);
create table private.notification_worker_control (
  "id" boolean,
  "lease" uuid,
  "enabled" boolean,
  "heartbeat" timestamp with time zone,
  "campaign_id" uuid,
  "lease_until" timestamp with time zone,
  "push_batch_size" integer,
  "inbox_batch_size" integer,
  PRIMARY KEY (id)
);
create table private.sms_credit_ledger (
  "id" bigint,
  "kind" text,
  "actor" uuid,
  "reason" text,
  "reference" text,
  "created_at" timestamp with time zone,
  "delta_bani" bigint,
  "business_id" uuid,
  "balance_after_bani" bigint,
  UNIQUE (business_id, kind, reference),
  PRIMARY KEY (id)
);
create table private.sms_credit_reservations (
  "created_at" timestamp with time zone,
  "price_bani" integer,
  "settled_at" timestamp with time zone,
  "business_id" uuid,
  "campaign_id" uuid,
  "charged_segments" integer,
  "reserved_segments" integer,
  UNIQUE (campaign_id),
  PRIMARY KEY (business_id, campaign_id)
);
create table private.sms_jobs (
  "id" uuid,
  "status" text,
  "sent_at" timestamp with time zone,
  "user_id" uuid,
  "cost_mdl" numeric(12,4),
  "segments" integer,
  "created_at" timestamp with time zone,
  "campaign_id" uuid,
  "click_count" integer,
  "click_token" uuid,
  "delivered_at" timestamp with time zone,
  "first_clicked_at" timestamp with time zone,
  "provider_reference" text,
  UNIQUE (campaign_id, user_id),
  PRIMARY KEY (id)
);
create table private.verified_contacts (
  "phone" text,
  "user_id" uuid,
  "verified_at" timestamp with time zone,
  UNIQUE (phone),
  PRIMARY KEY (user_id)
);
create table private.visitor_identity_preference (
  "user_id" uuid,
  "visible" boolean,
  "updated_at" timestamp with time zone,
  PRIMARY KEY (user_id)
);
create table private.visitor_inbox_preferences (
  "enabled" boolean,
  "user_id" uuid,
  "updated_at" timestamp with time zone,
  PRIMARY KEY (user_id)
);
create table private.visitor_interests (
  "user_id" uuid,
  "updated_at" timestamp with time zone,
  "category_keys" text[],
  PRIMARY KEY (user_id)
);
create table private.visitor_notification_reads (
  "read_at" timestamp with time zone,
  "user_id" uuid,
  "event_id" uuid,
  PRIMARY KEY (user_id, event_id)
);
create table profiles (
  "id" uuid,
  "language" text,
  "created_at" timestamp with time zone,
  "display_name" text,
  PRIMARY KEY (id)
);
create table saved_selections (
  "kind" text,
  "user_id" uuid,
  "created_at" timestamp with time zone,
  "target_key" text,
  PRIMARY KEY (user_id, target_key, kind)
);
create table subscriptions (
  "id" uuid,
  "scope" text,
  "item_id" uuid,
  "user_id" uuid,
  "category" text,
  "consent_at" timestamp with time zone,
  "created_at" timestamp with time zone,
  "revoked_at" timestamp with time zone,
  "business_id" uuid,
  "update_type" text,
  "consent_version" text,
  PRIMARY KEY (id)
);
alter table brochure_design_drafts add FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;
alter table brosura_public_revisions add FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;
alter table brosura_workspace_drafts add FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;
alter table businesses add FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table campaigns add FOREIGN KEY (business_id, item_id) REFERENCES items(business_id, id) ON DELETE CASCADE;
alter table campaigns add FOREIGN KEY (business_id, link_item_id) REFERENCES items(business_id, id);
alter table campaigns add FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;
alter table favorites add FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE;
alter table favorites add FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table items add FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;
alter table private.access_audit add FOREIGN KEY (actor_id) REFERENCES auth.users(id);
alter table private.access_audit add FOREIGN KEY (business_id) REFERENCES businesses(id);
alter table private.admin_users add FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table private.affiliate_adjustments add FOREIGN KEY (affiliate_id) REFERENCES private.affiliate_accounts(id);
alter table private.affiliate_adjustments add FOREIGN KEY (receipt_id) REFERENCES private.affiliate_subscription_receipts(id);
alter table private.affiliate_clicks add FOREIGN KEY (affiliate_id) REFERENCES private.affiliate_accounts(id);
alter table private.affiliate_clicks add FOREIGN KEY (referral_code) REFERENCES private.affiliate_referral_codes(code);
alter table private.affiliate_commissions add FOREIGN KEY (affiliate_id) REFERENCES private.affiliate_accounts(id);
alter table private.affiliate_commissions add FOREIGN KEY (receipt_id) REFERENCES private.affiliate_subscription_receipts(id);
alter table private.affiliate_commissions add FOREIGN KEY (terms_id, affiliate_id) REFERENCES private.affiliate_terms(id, affiliate_id);
alter table private.affiliate_payout_requests add FOREIGN KEY (affiliate_id) REFERENCES private.affiliate_accounts(id);
alter table private.affiliate_payout_requests add FOREIGN KEY (payout_id) REFERENCES private.affiliate_payouts(id);
alter table private.affiliate_payouts add FOREIGN KEY (affiliate_id) REFERENCES private.affiliate_accounts(id);
alter table private.affiliate_referral_codes add FOREIGN KEY (affiliate_id) REFERENCES private.affiliate_accounts(id);
alter table private.affiliate_referrals add FOREIGN KEY (affiliate_id) REFERENCES private.affiliate_accounts(id);
alter table private.affiliate_referrals add FOREIGN KEY (referral_code) REFERENCES private.affiliate_referral_codes(code);
alter table private.affiliate_referrals add FOREIGN KEY (terms_id, affiliate_id) REFERENCES private.affiliate_terms(id, affiliate_id);
alter table private.affiliate_signup_claims add FOREIGN KEY (affiliate_id) REFERENCES private.affiliate_accounts(id);
alter table private.affiliate_signup_claims add FOREIGN KEY (token) REFERENCES private.affiliate_clicks(token);
alter table private.affiliate_terms add FOREIGN KEY (affiliate_id) REFERENCES private.affiliate_accounts(id);
alter table private.audience_identity_permissions add FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;
alter table private.audience_identity_permissions add FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table private.billing_audit add FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;
alter table private.billing_notes add FOREIGN KEY (business_id) REFERENCES businesses(id);
alter table private.billing_provider_events add FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;
alter table private.brochure_daily_statistics add FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;
alter table private.brochure_notification_events add FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;
alter table private.brochure_notification_events add FOREIGN KEY (item_id) REFERENCES items(id) ON DELETE CASCADE;
alter table private.brochure_url_registry add FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;
alter table private.brosura_stat_budget add FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;
alter table private.business_audience_summary_cache add FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;
alter table private.business_billing add FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;
alter table private.business_campaign_frequency add FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;
alter table private.campaign_counters add FOREIGN KEY (campaign_id) REFERENCES private.notification_campaigns(id) ON DELETE CASCADE;
alter table private.device_push_jobs add FOREIGN KEY (campaign_id) REFERENCES private.notification_campaigns(id) ON DELETE CASCADE;
alter table private.device_push_jobs add FOREIGN KEY (subscription_id) REFERENCES private.device_push_subscriptions(id) ON DELETE CASCADE;
alter table private.device_push_subscriptions add FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table private.notification_archive_audit add FOREIGN KEY (campaign_id) REFERENCES private.notification_campaigns(id) ON DELETE CASCADE;
alter table private.notification_campaigns add FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;
alter table private.notification_campaigns add FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table private.notification_delivery_queue add FOREIGN KEY (campaign_id) REFERENCES private.notification_campaigns(id) ON DELETE CASCADE;
alter table private.notification_recipient_queue add FOREIGN KEY (campaign_id) REFERENCES private.notification_campaigns(id) ON DELETE CASCADE;
alter table private.notification_recipients add FOREIGN KEY (campaign_id) REFERENCES private.notification_campaigns(id) ON DELETE CASCADE;
alter table private.notification_recipients add FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table private.sms_credit_ledger add FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;
alter table private.sms_credit_reservations add FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;
alter table private.sms_credit_reservations add FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE;
alter table private.sms_jobs add FOREIGN KEY (campaign_id) REFERENCES campaigns(id);
alter table private.sms_jobs add FOREIGN KEY (user_id) REFERENCES auth.users(id);
alter table private.verified_contacts add FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table private.visitor_identity_preference add FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table private.visitor_inbox_preferences add FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table private.visitor_interests add FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table private.visitor_notification_reads add FOREIGN KEY (event_id) REFERENCES private.brochure_notification_events(id) ON DELETE CASCADE;
alter table private.visitor_notification_reads add FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table profiles add FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table saved_selections add FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table subscriptions add FOREIGN KEY (business_id, item_id) REFERENCES items(business_id, id) ON DELETE CASCADE;
alter table subscriptions add FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;
alter table subscriptions add FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table private.notification_recipient_queue alter column cursor_user set default '00000000-0000-0000-0000-000000000000', alter column cursor_user set not null;
create function private.affiliate_totals(p_id uuid) returns jsonb language sql as $$ select jsonb_build_object('earned_bani',c.earned,'adjustment_bani',a.adjusted,'paid_bani',p.paid,'balance_bani',c.earned+a.adjusted-p.paid) from (select coalesce(sum(amount_bani),0) earned from private.affiliate_commissions where affiliate_id=p_id)c cross join (select coalesce(sum(amount_bani),0) adjusted from private.affiliate_adjustments where affiliate_id=p_id)a cross join (select coalesce(sum(amount_bani),0) paid from private.affiliate_payouts where affiliate_id=p_id)p $$;
