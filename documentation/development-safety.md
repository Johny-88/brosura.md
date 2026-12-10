# Development safety and migration gates

## Source baseline
The pre-upgrade source is preserved by `backup/pre-architecture-2026-12-10`. The production baseline is commit `59e474732cd97061e0fa0c6ad9217d81a38d752a`. Work on `architecture/development`; never merge or promote without release approval. A branch is mutable; retain the exact SHA and do not update the backup branch.

## Offline checks
Run `node tests/baseline-contracts.cjs` from the repository root. The checks make no network calls and do not execute application scripts. They are temporary source-level contracts, not browser tests or proof of security. Replace implementation-specific assertions with equivalent behavior tests during the migration. Also run `node --check api/homepage-preview.mjs` and `node --check sw.js` locally.

## Isolation gate
Until the development app is configured to use only a separate test database or local mocks, do not execute application write flows in a preview deployment. Use synthetic users, businesses and content; never copy credentials, tokens, contact information or customer records into the repository. Configure test notification delivery to a stub; never send real SMS or push notifications. Verify the test database identity and outbound notification configuration before write tests. Do not share preview links. No production migrations, domain changes, indexing changes, or paid infrastructure changes without the agreed release and budget gates.

## Regression inventory
Cover consumer/business/admin authentication and role checks; publication, suspension, custom URL aliases and missing resources; product/service CRUD, categories, notes, filters, reorder and visibility; brochure/cover templates, galleries and before/after, contact and social links, announcements; favourites and follows; inbox/push/SMS infrastructure and campaign routing, permissions, tier enforcement and statistics; three languages and both themes; mobile layouts, browser back and scroll restoration; homepage pause, private preview, expiry and invalidation. Add representative screenshots and seeded end-to-end tests before changing template code.

## Rollback
Record the current production deployment and commit before each release. Revert code through a reviewed revert or restore the known good production deployment via Vercel, after checking database compatibility. Prefer additive migrations; do not assume a code rollback reverses database changes. Verify backup availability, retention, restoration to an isolated destination and recovery of database, auth, storage and edge-function dependencies before any production migration. Never test restoration against production.

## Release gate
No critical regressions; privacy/access checks pass; no missing records; expiry and invalidation verified; performance and cost measured; preview verified; rollback documented. Keep homepage pause and noindex until explicit launch approval.

## Isolated architecture preview (2026-12-10)
Supabase branch `architecture-development` is separate and uses synthetic data only. Vercel preview variables are scoped to the architecture/development Git branch. The build and server homepage use the same fail-closed preview configuration; public links are rewritten to the deployment origin, client connections are restricted by CSP, and actual push delivery is deliberately disabled. Production builds are accepted only on main, and the current production deployment is untouched. Do not merge until browser verification and release review. Older preview deployments predate isolation and MUST NOT be used for writes. Test email flows only with controlled test addresses; check Auth redirect allowlist before OAuth. Database migration parity has one platform-managed event-trigger difference: ensure_rls is not present on the branch; every migration must explicitly enable RLS. Backup restoration must be demonstrated on a separate restricted target before any production migration.

## Homepage routing and automated checks
Static output uses app-shell.html, not index.html, so the root path cannot be shadowed by a static index. Both / and /index.html are routed to the server-side homepage handler. The automated Vercel build runs source contracts and environment isolation tests; an additional GitHub Actions browser-smoke job uses exclusively mocked endpoints. Browser tests are not proof of live authenticated workflows; run those against the isolated database, with test-only identities. Confirm required status checks and PR-only changes in GitHub branch protection settings before production release.

## Modular source and static assets (Stage 4)
The application source is now index.html (template), app/styles.css, app/client.js and app/client/{auth-session,catalogue-data,business-editor,discovery-render}.js. Edit the relevant source rather than generated dist files; do not open the source template directly as an executable app. lib/application-assets.mjs assembles the ordered source parts and applies preview isolation before hashing assets. Keep the same build function for static shell and server homepage; do not deploy untransformed source. Run all architecture-regression tests, including application-assets.test.mjs. Content-addressed asset URLs may be cached, but HTML, private preview decisions and authenticated responses must stay private/no-store. No production promotion until recovery and release gates are satisfied. Static asset caching is not a substitute for explicit safe public-data freshness/invalidation or SSR; preserve current semantics.
