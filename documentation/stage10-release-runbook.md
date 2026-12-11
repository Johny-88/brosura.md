# Architecture release runbook — Stage 10
Status: preparation only. **No permission to release to production or enable indexing.**
The exact original numbered Stage 10 heading is unavailable; this working scope follows the roadmap's release gates.

## Verified release baseline
- Production Vercel main remains READY at 59e474732cd97061e0fa0c6ad9217d81a38d752a; 45 database migration records.
- Development has 55 migrations, 38/38 RLS-enabled application tables. All ten new migration SQL files compared against actual applied staging history; nine byte-identical, Stage 7 differs only in surrounding whitespace. Exact staging version IDs are evidence, not mandatory production-generated timestamps.
- Owner chose to proceed after the 100 requests/sec burst passed; 250/sec, sustained full-site traffic and write contention remain unverified. Do not represent risk acceptance as a passed test.

## Ordered database changes
| Order | Staging migration version | Repository SQL | Git blob SHA |
|---|---|---|---|
| 1 | 20261210210038 | `sql/stage3_discovery_page_v1.sql` | `c5861f34e7783cc23db828251254bd82a2f6e799` |
| 2 | 20261210212024 | `sql/stage4_public_snapshot_v1.sql` | `5601acecc02abd392462a58aed3aa36a34a46c73` |
| 3 | 20261210213159 | `sql/stage5_sitemap_v1.sql` | `ae3ed6370a7a0a1809846118831c45049fd841c6` |
| 4 | 20261210214653 | `sql/stage6_billing_ledger_ambiguity.sql` | `a33fae884df483b61f1195162d983c122ecc74bf` |
| 5 | 20261210230909 | `sql/stage7_discovery_search_normalized.sql` | `35457a4effed9f86d7b958d8f2fe8d6253f7d96b` |
| 6 | 20261210233311 | `sql/workspace_drafts_v1.sql` | `3c665a749419ce2cd19fc7213b48830a37313b6e` |
| 7 | 20261210233349 | `sql/workspace_drafts_item_response_fix.sql` | `3417b207ac338e135c07e0b363be1f99069f3f50` |
| 8 | 20261210235706 | `sql/stage8_sitemap_uuid_ranges.sql` | `a12c5f6a516b181a28fc35daa83a90d4b3089bb3` |
| 9 | 20261211000705 | `sql/stage9_discovery_category_map.sql` | `e812e3c57eccf712f707aab06788a8df879f604f` |
| 10 | 20261211001509 | `sql/stage9_discovery_business_search.sql` | `e56bfd8eeaba26bfeeecf36cc6f003cda07a5509` |
| 11 | 20261211093349 | `sql/prelaunch_campaign_controls_and_fk_indexes.sql` | `3de6b1a86a27995feb23f0920f714ca09d499516` |

## Before any production migration
1. Freeze release commit, review diff and CI, verify protected main and required checks. Verify current production deployment and migration baseline have not changed. Any mismatch stops release.
2. Obtain explicit owner authorization. Confirm fresh database backup and independently verified recovery of media and Edge Function source; existing private archive and prior recovery project are not a fresh restore test. Do not copy production data into shared staging or promote the staging no-delivery push stub.
3. Review generated-column table rewrites/locks, current table sizes, maintenance window, and migration permissions. Prevent owner editing during migration and old-client rollback where needed; direct legacy API writes remain a known draft-workflow limitation. Preserve all pending draft records and storage assets. Keep homepage paused, all indexing disabled, campaigns commercially disabled per launch decision.
4. Rehearse the ordered chain against a separately authorized restricted recovery target. Do not run the chain on the already-migrated staging database; most files are deliberately not idempotent. Review only verified repository blobs, not copied chat SQL. Stop on first unexpected change; never skip a failed migration. No automatic destructive down migration.
5. Check Auth leaked-password protection, complete representative real authenticated browser flows and visual comparisons; explicitly disposition any residual risks. Verify current notification consent, dispatch controls and provider status before allowing real delivery. Confirm current billing/spend alerts and monitoring, without enabling paid add-ons without approval.

## Release after separate authorization
- Apply the eleven reviewed migrations in order to the verified production database only, recording each actual version and result. Check every migration and run tests/database/stage10-release-gate.sql after all eleven. Do not run synthetic fixtures in production.
- Deploy a production-configured build of the reviewed commit; do not promote a staging-configured build. Prefer staged production deployment without domain assignment if the current configuration supports it; verify configuration and owner approvals first. Test the staged production build using read-only checks, then route domains only after approval. Keep noindex and launch pause in place. No Search Console submission until separate indexing switch.
- Verify published brochure, item, missing route, homepage pause, cache headers, Auth redirects, admin controls and dashboard; use dedicated authorized test account for writes and confirm drafts not published. Confirm live production deployment target/commit, not a pinned development URL.
- Observe error rate, latency and billing; if any critical regression, privacy leak or broken published link, stop rollout, restore previous application deployment and disable edits as necessary. Keep additive schema and pending draft data; never drop draft table or generated fields on app rollback. Review compatibility of old client with draft records (legacy directly published writes). Database restoration is a last resort after impact assessment and explicit approval, as it may discard later user changes.
- SEO launch (separate explicit decision): coordinate production sitemap/robots/meta/header indexing controls, canonical origin, public homepage unpause, Search Console and crawler verification. Account, admin, private preview remain noindex. Do not expose draft content.
- Document actual release commit, migration versions, test results, monitoring and rollback destination in the baseline.

## New verification
- tests/database/stage10-release-gate.sql (3068d29669311708690bf24e7ca20c5b5144a9df) passed staging. Checks RLS, five RPC privilege matrices/search path, anonymous draft exclusion, private registry grant, generated columns and revision coverage. Initial PL/pgSQL alias collision in test corrected; no schema change.
- tests/database/stage10-url-helper-rollback.sql (e586551c52b0bd0de5873493f09ed15dae5f4c09) passed: own/free/colliding/reserved slugs, cross-owner and suspended owner checks. Privileged URL helper intentionally consults private reservation registry, returns boolean only; retain explicit owner guard and grants. It can disclose whether a slug is reserved, not identity or private business details. Existing advisor warning remains documented rather than silenced; leaked-password protection remains open.
- No live production mutation, no infrastructure purchases. Recovery rehearsal, actual release, SEO activation and remaining real-browser/load/visual gates are not certified by this runbook.

## December 11 follow-up pre-launch audit (not release approval)
- Inspected development deployment READY at e613e43bcee95ba64f520709f1087373f99b2428; Architecture regression push workflow succeeded. This is the earlier tested commit, not certification of subsequent commits.
- New migration 11 applied only to development; verify parity, migration lock impact and isolated rehearsal before production. Development now has 56 migration records. All three new FK indexes are valid and ready. Missing covering FK advisor findings decreased 16 to 13. The new indexes support cascade/referential checks on favourites, subscriptions and URL registry; no production performance gain is claimed. Remaining 13 are mostly low-volume administrative and campaign-related relations; benchmark before adding. Keep existing unused indexes pending representative usage. Four overlapping policies preserve distinct owner/admin/public logic; consolidate only with role-matrix equivalence tests. Auth connection allocation is 10 absolute, not tuned yet.
- Repeated security advisor: 27 private-table RLS-no-policy INFO findings (deny by default; no ordinary grants on those tables), one intentional public authenticated SECURITY DEFINER URL helper warning (owner and suspension guard tested), leaked-password protection disabled. No rls_auto_enable function in staging; production permissions still require read-only inspection. 38/38 app tables and 10/10 storage tables have RLS enabled. Leaked-password setting requires Auth dashboard/management permission not provided by current tools.
- Re-ran staging release gate, URL helper rollback, role matrix, campaign entitlement rollback, workspace drafts rollback and visibility rollback: passed. Sitemap and catalogue pagination rollback scripts stopped at empty-database preconditions; preserve existing fixtures and adapt tests, do not bypass assertions. SQL role simulation is not real browser authentication. A separate rollback test confirmed active Plus web/push send requests rejected with Notifications paused and push authorization false; no notifications sent. Business enabled/testing mode both false, SMS false, global platform promotional flag unchanged false. Controlled admin delivery and SMS bypass still require verification.
- Critical media gap: brochure-images bucket is public, 5 MiB limit and JPEG/PNG/WebP/GIF allowlist. Any known URL can be downloaded regardless of draft publication state. Do not simply flip bucket private: current public brochure assets would break. Implement and test private draft media and publication-aware delivery/migration before certification. No verified media recovery in this pass. Existing legacy direct-write draft limitation also requires disposition. Anonymous statistics RPC validates visible targets/event types but has no demonstrated rate limit; abuse/load review open.
- Outstanding: genuine authenticated browser workflows, actual Android/Safari visual testing, performance metrics and sustained staging load, recovery verification, legal readiness, final migration parity/rehearsal, protected release freeze and production verification. No production changes, indexing activation, real promotions or infrastructure purchases. No deferred critical issue approved.
