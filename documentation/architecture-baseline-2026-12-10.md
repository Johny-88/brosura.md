# Architecture upgrade baseline — 2026-12-10

## Verified production baseline
- Git main: 59e474732cd97061e0fa0c6ad9217d81a38d752a; source backup branch created.
- Production deployment dpl_3HGT6JogHezJVAm8hgSdWmXAfmQt; READY. No production deployment or migration during preparation.
- index.html: 1,116,505 repository bytes (uncompressed); 4,697 source lines. Public catalogue loads two unpaginated collections. Public HTTP responses returned noindex, nofollow.
- Database: 2 visible businesses and 5 visible items in the anonymous read-only query plans, not a load-test dataset.
- Anonymous business discovery query (selected public card/design fields): sequential scan, 4.276 ms planning, 2.694 ms execution. Anonymous item discovery query (current selected item fields): index scan with parent visibility subplan, 8.703 ms planning, 2.024 ms execution. Single measured samples, not network timings, not p95/p99, not future capacity estimates.
- Vercel team billing summary for the provider-reported period Dec 3–10: $20.516 billed, $23.525 effective; includes Pro $14.323 billed and Speed Insights Plus $6.194 billed. Build CPU effective cost $2.912, billed $0 for this window. Team-level data, not a project-only estimate; bounded raw sample cannot establish exact project-specific cost. Branch compute price confirmed $0.01344/hour, $9.68 for 30 days. Additional usage possible.

## Staging isolation
- 45 production migration names match. 36 application tables match with RLS enabled. Compared 446 production and 445 preview column, policy, index, function and trigger definitions: all common definitions matched; only the platform-managed public.rls_auto_enable and associated ensure_rls event trigger were absent in the branch. Explicitly enable RLS in new migrations.
- Test DB initially had no users, businesses, items, media or queued notifications. Five role-based visibility/edit assertions ran with synthetic fixtures and transaction rollback; confirmed users, businesses and items remained empty. SQL regression fixture is under tests/database/.
- Staging push Edge Function intentionally replaced with a no-delivery stub; production device-push remained version 3. This is a test-only deviation, do not promote the stub. No real SMS or push deliveries permitted in testing.
- Staging preview HTTP / and /index.html now use the server gate (private, no-store). With the staging pause enabled, both returned the holding page without the app shell. Business routes stayed available. Staging pause was restored to false. Production DB pause remains true. The production root response inspected through the Vercel connector returned the static shell while the direct server handler returned the holding page: root shadowing is a pre-existing deployment issue, corrected in preview only. Verify production with a normal unauthenticated browser before any release.
- The current preview app shell uses only staging API URLs; production domain links are rewritten to the preview deployment origin. Older previews are not isolated; do not use for writes.

## Remaining preparation gates
- Pro backup policy is not proof of an available restore point. Confirm actual completed backup timestamp and retention in Supabase dashboard. Restoration must be tested to a distinct, restricted target, not production; do not copy production data to the shared development branch. Storage objects and Edge Functions require separate verification/backup. Use https://supabase.com/docs/guides/platform/backups and https://supabase.com/docs/guides/platform/clone-project.
- GitHub main remains unprotected until repository owner enables PR-only changes, blocks force pushes/deletion, and requires passing browser-smoke and relevant deployment checks. Existing Vercel builds run 18 checks automatically. Do not merge until gate is verified.
- Browser smoke CI is mocked and cannot certify real account flows; live Auth redirect allowlist, actual browser interactions, templates, notification delivery in a controlled test configuration, and responsive visual regression remain to be verified.
- Full mobile Core Web Vitals / network performance baseline not measured. Record in an authenticated test browser using representative devices and network, not solely holding page or mocked fixture. Keep laboratory and field measurements distinct.
