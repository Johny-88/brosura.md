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

## Before any production migration
1. Freeze release commit, review diff and CI, verify protected main and required checks. Verify current production deployment and migration baseline have not changed. Any mismatch stops release.
2. Obtain explicit owner authorization. Confirm fresh database backup and independently verified recovery of media and Edge Function source; existing private archive and prior recovery project are not a fresh restore test. Do not copy production data into shared staging or promote the staging no-delivery push stub.
3. Review generated-column table rewrites/locks, current table sizes, maintenance window, and migration permissions. Prevent owner editing during migration and old-client rollback where needed; direct legacy API writes remain a known draft-workflow limitation. Preserve all pending draft records and storage assets. Keep homepage paused, all indexing disabled, campaigns commercially disabled per launch decision.
4. Rehearse the ordered chain against a separately authorized restricted recovery target. Do not run the chain on the already-migrated staging database; most files are deliberately not idempotent. Review only verified repository blobs, not copied chat SQL. Stop on first unexpected change; never skip a failed migration. No automatic destructive down migration.
5. Check Auth leaked-password protection, complete representative real authenticated browser flows and visual comparisons; explicitly disposition any residual risks. Verify current notification consent, dispatch controls and provider status before allowing real delivery. Confirm current billing/spend alerts and monitoring, without enabling paid add-ons without approval.

## Release after separate authorization
- Apply the ten reviewed migrations in order to the verified production database only, recording each actual version and result. Check every migration and run tests/database/stage10-release-gate.sql after all ten. Do not run synthetic fixtures in production.
- Deploy a production-configured build of the reviewed commit; do not promote a staging-configured build. Prefer staged production deployment without domain assignment if the current configuration supports it; verify configuration and owner approvals first. Test the staged production build using read-only checks, then route domains only after approval. Keep noindex and launch pause in place. No Search Console submission until separate indexing switch.
- Verify published brochure, item, missing route, homepage pause, cache headers, Auth redirects, admin controls and dashboard; use dedicated authorized test account for writes and confirm drafts not published. Confirm live production deployment target/commit, not a pinned development URL.
- Observe error rate, latency and billing; if any critical regression, privacy leak or broken published link, stop rollout, restore previous application deployment and disable edits as necessary. Keep additive schema and pending draft data; never drop draft table or generated fields on app rollback. Review compatibility of old client with draft records (legacy directly published writes). Database restoration is a last resort after impact assessment and explicit approval, as it may discard later user changes.
- SEO launch (separate explicit decision): coordinate production sitemap/robots/meta/header indexing controls, canonical origin, public homepage unpause, Search Console and crawler verification. Account, admin, private preview remain noindex. Do not expose draft content.
- Document actual release commit, migration versions, test results, monitoring and rollback destination in the baseline.

## New verification
- tests/database/stage10-release-gate.sql (3068d29669311708690bf24e7ca20c5b5144a9df) passed staging. Checks RLS, five RPC privilege matrices/search path, anonymous draft exclusion, private registry grant, generated columns and revision coverage. Initial PL/pgSQL alias collision in test corrected; no schema change.
- tests/database/stage10-url-helper-rollback.sql (e586551c52b0bd0de5873493f09ed15dae5f4c09) passed: own/free/colliding/reserved slugs, cross-owner and suspended owner checks. Privileged URL helper intentionally consults private reservation registry, returns boolean only; retain explicit owner guard and grants. It can disclose whether a slug is reserved, not identity or private business details. Existing advisor warning remains documented rather than silenced; leaked-password protection remains open.
- No live production mutation, no infrastructure purchases. Recovery rehearsal, actual release, SEO activation and remaining real-browser/load/visual gates are not certified by this runbook.
