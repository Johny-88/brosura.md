# Broșura.md — launch readiness and technical recommendations

**Recorded:** 13 December 2026  
**Status:** Living recommendations and outstanding work; not a claim that every item is implemented.  
**Purpose:** Protect the platform, keep hosting costs controlled, and prioritise commercial launch rather than endless optimisation.

Review this document before major development or release decisions. Update checklist items only when the implementation and verification evidence exist. Mandatory architecture rules remain in [AGENTS.md](../AGENTS.md), including central account deletion and Issue Centre integration.

## Priority 1 — Before commercial launch

- [ ] **Administrator MFA and sensitive operations.** Implement authenticator-based MFA for administrators, with a safe enrolment and recovery procedure. Require elevated authentication server-side for permanent deletion, financial adjustments, affiliate payouts and other destructive or sensitive administrative actions. Do not impose MFA on ordinary customers or businesses without a separate decision. Verify recovery before enforcing MFA to avoid locking out the owner.
- [ ] **Compromised-password protection.** Verify availability on the existing Supabase plan and enable without a plan upgrade. Test registration/password changes; do not assume this protects existing sessions or replaces MFA.
- [ ] **Recovery readiness.** Refresh and verify recovery for database/schema, Auth, storage/media, affiliate and financial records. Verify actual recoverability, not merely the existence of a backup. The separate recovery rehearsal was behind production (47 versus 65 application tables at the audit); do not overwrite it or create a paid project without a safe plan and approval. Keep outgoing notifications and payment callbacks disabled in recovery tests.
- [ ] **Authenticated end-to-end testing.** Test actual user, business, affiliate and admin journeys on desktop and mobile, including signup, login/recovery, brochure editing, templates, publishing, products/services, discounts, favourites, subscriptions, notifications, permissions, affiliate attribution, payout handling and subscription management. Mocked tests alone do not establish real production functionality.
- [ ] **Account deletion and cache verification.** Verify with isolated test data that each deletion scope removes owned records and media, stops pending work, revokes applicable access, and does not affect unrelated businesses, logins or roles. Confirm retention of required financial evidence and that public CDN/media caches do not expose deleted or suspended content beyond the intended short freshness window. Staging deletion history showed completed operations and media removal; authenticated end-to-end verification remains important.
- [ ] **Billing and cost controls.** Verify Vercel and Supabase plan settings, remaining usage allowances, spend alerts/limits and optional add-ons. The paid Speed Insights Plus is not necessary for launch. The 10–13 December billing window showed $3.90 in team-wide Speed Insights Plus charges, but current activation status was not exposed by the connected API; historical charges do not prove it remains active. Check the dashboard. No plan upgrades or paid services without explicit owner approval.

## Priority 2 — Before substantial growth

- [ ] **Optimise JavaScript without sacrificing functionality.** Preserve content-hashed assets and deferred admin, business and media modules. Remove real duplication and split specialised code where appropriate. Avoid simply raising limits to make builds pass. The 13 December pre-Issue Centre audit measured shared JS 788,768 bytes (205,191 Brotli), CSS 464,796 bytes (73,686 Brotli), admin JS 64,765, business JS 56,762 and media JS 5,966 bytes. The 1,000,000-byte shared JS hard budget (800,000-byte warning) was intentionally raised in PR #23; the CSS budget is 465,000 bytes. These are internal build limits, not hosting memory quotas. Re-measure current assets before changes.
- [ ] **Review template CSS delivery.** Where justified, separate template-specific styling without affecting existing designs, mobile/desktop layout, previews or covers. Do not remove styling merely to reduce bytes; preserve regression checks.
- [ ] **Mobile runtime memory tests.** Measure browser heap, DOM and event listener growth across repeated navigation, editing, template previews, image handling and overlays. Download size is not runtime memory. Test representative lower-end devices or browser emulation; report limitations.
- [ ] **Updated high-volume testing.** Repeat earlier catalogue benchmarks with current affiliate, deletion, notification and Issue Centre workloads. Use isolated staging/synthetic data, not production load testing. Measure sustained and burst concurrency, p95 latency, error rate, connection pressure, memory, bandwidth and cost. Include thousands of businesses/users and tens of thousands of visitors as target scenarios; monthly visitor totals alone do not establish peak capacity. Do not claim capacity without evidence.
- [ ] **Review missing foreign-key indexes.** The earlier advisor identified 18 foreign keys without covering indexes and overlapping SELECT policies on two public tables. Prioritise measured query/deletion bottlenecks and avoid unnecessary indexes or permission changes. Verify query plans and security regressions.
- [ ] **Notification historical retention.** A 180-day policy and batch archiving mechanism already exist but automatic archiving was disabled at audit. Test that archived expired notification recipient/job details preserve aggregate campaign counters and never delete active notifications, subscriptions, users or financial evidence. Verify batch size, scheduler impact, retries, backlog and privacy requirements before enabling. No immediate need to enable while volumes remain tiny.
- [ ] **Affiliate tracking data growth.** Define privacy-conscious retention and aggregation for old click/tracking records while preserving legitimate attribution and financial evidence. Review reporting query costs and pagination; pre-aggregate only when measurements justify it.
- [ ] **Affiliate click-abuse protection (before aggressive affiliate acquisition).** Existing per-affiliate tracking cap was 300 new clicks/minute. Evaluate bot inflation, abusive traffic, shared limits and false positives; never treat clicks alone as commission entitlement. Preserve confirmed-payment-based commissions, idempotency and referral aliases/Sub-IDs.
- [ ] **Expand Issue Centre integrations as needed.** PR #64 established bounded category reporting and live indicators from existing records; push queue, deletion and SMS failure transitions are captured. Connect actual SMS/billing/advertising providers and trusted external infrastructure/security telemetry when available. Add actionable context safely, avoid raw secrets/personal data, and do not imply unconnected systems are fully monitored. Retain no visitor-side polling, bounded storage and no additional paid infrastructure by default.

## Priority 3 — Technical housekeeping

- [ ] **Remove the confirmed duplicate saved selections index.** `private` is not the affected schema: the two identical indexes are on `public.saved_selections`: `saved_selection_business_kind_user_idx` and `selection_business_kind_user_idx`. Confirm dependency and migration history before removing exactly one; keep the other intact.
- [ ] **Review unused indexes and primary-key advisory.** Earlier advisor reported 10 unused indexes and one private account evidence table without a primary key. Low traffic makes unused-index evidence weak; do not drop indexes indiscriminately. Confirm requirements before changing evidence identity or constraints.
- [ ] **Resolve obsolete GitHub PRs.** PR #59 (affiliate indicator) appears superseded by merged #60; PR #40 (Nocturne removal) is unmerged and based on an old tree. Check intended behaviour and close or reimplement safely; never blindly merge obsolete changes.

## Preserve existing architectural decisions

- Public cache: bounded process-local cache, maximum 128 entries / 16 MiB serialized snapshots, 1 MiB per entry, 15-minute internal TTL, database revision validation, no stale-on-backend-error fallback, and a short 15-second public CDN TTL. Static content-hashed assets cache for a year; private/account pages must not be shared cached. Keep fail-closed visibility/deletion protections. Serialized size is not total JS heap.
- Central account lifecycle: one authoritative server-side deletion system, explicit ownership and retained evidence, independent roles protected, verified storage cleanup, retries and audited completion. Follow [account lifecycle runbook](account-lifecycle.md).
- Affiliate ledger: positive confirmed payments only, duplicate receipt/commission/payout protection, configurable fixed/recurring/hybrid terms, paid-month durations, existing agreements preserved for past referrals, and 200 MDL minimum payout requests. Payment provider integration still requires verification.
- Scheduled jobs at audit: notification worker every 10 seconds (checks for eligible work), account cleanup every minute, notification retention daily. Issue Centre added no cron jobs or visitor polling. Keep idle operation cheap; do not add schedulers unnecessarily.
- Issue Centre: existing admin-only reporting, fixed bounded counters and restricted service producers. Follow [Issue Centre documentation](issue-centre.md). The separate external health monitor complements, rather than replaces, internal reporting.
- Preserve preview isolation, RLS, privacy, security and deployment regression tests. Do not disable release gates to force a deployment.

## Working order

1. Security, recovery and cost control.
2. Small database maintenance and targeted performance/retention improvements, grouped into coherent changes.
3. Real authenticated, mobile and capacity verification appropriate to launch and growth.
4. Commercial integrations and acquisition. Do not delay initial paying customers for low-priority optimisation once essential safeguards are verified.

**Release discipline:** Prefer grouped changes, isolated tests and minimal production deployments. Record evidence and limitations for completed work. No unnecessary rebuild, hosting upgrade, new project or paid monitoring service. Keep the recommendations separate from mandatory rules and confirmed features.

## Reference points

- [Account lifecycle PR #63](https://github.com/Johny-88/brosura.md/pull/63)
- [Issue Centre PR #64](https://github.com/Johny-88/brosura.md/pull/64)
- [JavaScript budget PR #23](https://github.com/Johny-88/brosura.md/pull/23)
- [Vercel project](https://vercel.com/ions-projects-3fd8cff7/brosura.md)
- [Supabase security advisor](https://supabase.com/dashboard/project/eyzcrtrnpngixcpdvzlg/advisors/security)

The audit was a source/database/configuration/build review, not a complete independent penetration test, authenticated browser walkthrough or sustained load certification. Revalidate measurements and provider settings before relying on them.
