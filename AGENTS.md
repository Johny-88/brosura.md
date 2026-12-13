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
