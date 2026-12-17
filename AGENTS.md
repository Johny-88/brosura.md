# Broșura.md development requirements

## Mandatory business-account lifecycle integration (2026-12-13)

All existing and future business-owned features must integrate with the central business-account deletion architecture. This is a permanent development requirement, including advertising, boosting, SMS, push campaigns, subscriptions, affiliates, media and any future integrations. The central deletion architecture must be implemented and verified if not already present; this document does not assert that it exists today.

- Use the canonical business ID and explicit ownership relationships for all business-owned data. Use foreign keys with ON DELETE CASCADE where ownership is exclusive and retention is not required; explicitly document exceptions and shared records.
- Keep business-owned storage objects in identifiable business-scoped paths or a reliable ownership registry. Delete objects through the storage API, not by deleting storage metadata directly.
- Route permanent deletion through one authorised server-side lifecycle service, not ad hoc UI or SQL deletion. New features must use existing cascade relationships or register modular cleanup handlers for external services, queues, scheduled jobs, caches, media and other non-cascading resources. Do not rebuild the admin button for each feature.
- Disable access and stop new work during deletion; cancel active campaigns, scheduled sends and external subscriptions as applicable. Make cleanup idempotent, retryable and auditable, and verify completion before reporting success.
- Preserve unrelated businesses, shared users and legally required financial/audit records; minimise or anonymise retained personal data as appropriate. Remove authentication identities only when no other legitimate role or account needs them. Account for backup retention and restoration procedures.
- Every feature PR must identify ownership, deletion behaviour and retention exceptions, update the central cleanup integration where needed, and include tests proving deletion removes its business-owned resources without harming other accounts. Review existing features against the same standard before launch.

A feature is not complete until its account lifecycle and deletion behaviour are implemented and verified. Documentation alone is not implementation.

## All account types and ongoing release checks

Apply the preceding rules to personal logins, businesses, affiliates, and every new account type. The administrator panel and visitor self-service must use the same server-side ownership checks. Never delete an authentication identity as a side effect of removing one role. Protect administrators, other owners, independent roles, shared resources and unresolved money.

For every new feature, identify the canonical owner for every table, non-FK reference, JSON payload, storage key, queued job, cache and provider record. Register new tables in documentation/account-ownership.json. Prefer scoped foreign keys, explicit cleanup for exceptions, and an idempotent outbox for remote work. Update the review summary, suspension, restoration, erasure, verification and retention behavior. Treat an unknown owner or unresolved external subscription as a blocker. Never implement a second destructive UI route.

Add a synthetic test with a second, unrelated account and a shared login. Compare what is preserved before and after, include partial failure and retries, and verify prior status on restoration. Run the lifecycle PostgreSQL suite, worker tests, source checks and mocked browser suite. The SQL source inventory check cannot infer ownership for dynamic SQL, JSON, third-party services or future business semantics. Review those explicitly in the pull request. Follow documentation/account-lifecycle.md for isolated deployment and activation.

## Mandatory operational Issue Centre integration (2026-12-13)

Every new integration must define how significant operational failures surface in the central admin Issue Centre. Reuse authoritative queue/counter states for live issues. Use service-role-only public.ops_report_issue for caught operational exceptions with an approved fixed category, never user data, free text, credentials or raw provider responses. Do not report every request, expected validation rejection or ordinary failed login. Group and bound reports, preserve existing retry semantics, and never let failure to record a diagnostic break the primary operation. Add tests for authorization, failure reporting, account deletion, retention and bounded cost. Do not imply unconnected providers or external traffic/security telemetry are monitored. External health monitoring remains separate. Do not increase hosting plans or shared delivery budgets for this feature.

## Administrator multi-factor protection

Administrator MFA uses native Supabase Auth TOTP, signed AAL2 claims, a current elevated session and a verified authenticator. Once a factor is verified or the persistent administrator requirement is activated, password-only administrative Data API access is denied (except membership and MFA status probes). Preserve the account lifecycle pre-request hook. Never log authenticator keys, QR payloads, challenges, tokens or codes in the Issue Centre. Do not automatically remove verified factors or reset MFA. All future administrative endpoints, including billing and affiliate mutations, must enforce MFA server-side, not solely through UI hiding. Use the existing separate staging environment and recovery procedure before enabling or changing enforcement. See documentation/admin-mfa.md.

## Customer-facing copy and launch readiness

Write public and customer-facing product explanations for the intended finished launch experience, including features being prepared behind pre-launch gates. Describe what the feature is, how customers use it, and the benefit it delivers. Do not expose internal implementation details, temporary development status, TODOs, planned deployment dates, or phrases such as “when the directory is available” in public-facing descriptions. Keep internal progress, technical explanations, and readiness notes in administrator-only tools, private project documentation, or development conversations. Preserve honest action-state feedback wherever an action is unavailable or gated; never claim a transaction succeeded when it did not. Keep all supported translations consistent.
