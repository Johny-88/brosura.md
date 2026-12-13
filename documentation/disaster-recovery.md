# Disaster recovery — runbook and evidence (13 December 2026)

## Status: NOT refreshed / NOT fully certified

Production is authoritative; development is a synthetic test environment; Brosura-Recovery-Test is a restricted older restore reference. Do not synchronize live customer data into development. Do not overwrite, delete, or repurpose the last known recovery copy until a newer complete backup has been independently restored and verified.

Latest read-only audit:
- Production: 66 application tables, 66 RLS-enabled application tables, 82 migrations, 4 Auth users (one verified MFA factor), 3 businesses, 7 items, 42 Storage object metadata rows, 12,547,630 bytes, private brochure-images bucket. Two deployed Edge Functions: device-push v4, account-cleanup v1.
- Development: 66 application tables, 75 migrations, 3 synthetic users, 1 business, 1 item, 4 media metadata rows, private bucket. Not a backup.
- Existing recovery: 47 application tables (including its own recovery archive table), 50 migrations, 3 users, 2 businesses, 5 items, 40 media metadata rows, 12,460,917 bytes. No account lifecycle or Issue Centre schema. Recovery has no current affiliate accounts, receipts or commissions; production has 2 affiliates, 1 confirmed receipt, 1 commission. Three production billing records versus two in recovery.
- 40/42 production media paths matched recovery metadata (hashed path, size and ETag fingerprint). Two are absent. This is not a fresh download/byte integrity test. Previous recovery rehearsal covered the earlier 40 objects only.
- Production and recovery projects report healthy; development SQL responds. No project, customer record, or schedule changed during this audit.

## Layer 1: managed backup (existing Pro plan)

Supabase Pro documents daily database backups with seven-day retention. Confirm actual backup completion and newest timestamp in https://supabase.com/dashboard/project/eyzcrtrnpngixcpdvzlg/database/backups. Do not assume the documented schedule proves the last backup completed. Managed database snapshots include Auth data and database records but NOT physical Storage files, and project clones do not include Edge Functions or Auth configuration. Do not restore production just to test. Managed clone preserves the Vault encryption root key; logical restore requires the provider's supported encryption-key transfer procedure when Vault is used. No paid PITR or additional project without explicit cost approval.

## Layer 2: independent encrypted archive

Use the committed operator kit (scripts/recovery/backup.mjs) on an authorized, encrypted private machine/runner. The code repository is PUBLIC: never store live SQL dumps, Auth data, media, keys, credentials, plaintext manifests or backup artifacts in Git or public CI. No production credentials in conversation, browser code, or logs. This script is not a new website endpoint and does not write to production.

Prerequisites: Node 22+, Git, compatible PostgreSQL client (psql and pg_dump), official Supabase CLI and Docker, tar, age. On Windows use WSL on an encrypted drive. Run from a reviewed checkout of the matching deployed commit. The directory outside the checkout must be private, on encrypted disk. Prefer a separate protected destination with version history and independent credentials. Generate an age key pair with age-keygen offline and keep the private identity offline with a second safe copy. Only the public recipient is installed on the backup host.

Set these variables locally through an approved private secret store (not source code and not chat):
- BROSURA_BACKUP_DB_URL: production session pooler (port 5432) or direct connection, URL-escaped password and sslmode=require or verified TLS. Database export credentials are highly privileged; use a controlled host and revoke/rotate if compromised.
- BROSURA_STORAGE_KEY: production server secret key or legacy service-role key, for authenticated GETs only. Never use the publishable key. Do not share it.
- BROSURA_BACKUP_AGE_RECIPIENT: public age1 recipient.
- BROSURA_BACKUP_DEST: pre-created private directory outside Git checkout.

Run: node scripts/recovery/backup.mjs backup

The operator tool exports roles, schema, data (including Auth), migration history, managed auth/storage schema definitions for comparison, a source archive, and each private storage object with exact expected size and a SHA-256 manifest. Downloads are bounded to 512 MiB per run initially. The script fails on changed key record counts/storage inventory, download failure or checksum mismatch; incomplete output is not published. Plaintext temporary files are removed on normal/error exit; use encrypted disks and securely remove leftovers after an abrupt termination. A logical export uses multiple snapshots and the inventory check is not proof of a single transaction-consistent database+storage snapshot; run in a quiet window and rely on managed snapshots for database consistency. No backup is deemed complete until decryption and an isolated restoration pass. The kit does not automatically export Vercel or Supabase secrets, Auth provider settings, JWT keys or Vault root key. Maintain configuration and recoverable credentials separately in a private secret manager; never blindly copy production webhook/worker secrets into a recovery environment. Source must be checked against the actual deployed Edge versions.

Daily target: once a day, preferably after the managed backup, plus before major migrations; initially retain 7 daily, 4 weekly and 3 monthly encrypted copies subject to privacy/financial retention policy, storage budget and deletion obligations. Never delete the last known-good copy. An offline independent copy protects against deletion of the entire Supabase project or account compromise. Automatic scheduling on an authorized always-on private host is not yet configured; configure only after a successful manual export/decryption and review of cost/retention. GitHub public CI is not a suitable backup destination. No new billable plan has been enabled.

## Layer 3: fresh restore rehearsal / recovery environment refresh

A provider-managed restore can create a new project, but does not overwrite an existing project as a clone. Do not clone or replace the current recovery project without accounting for its cost and preserving the last known-good copy. Current connector cannot list/trigger provider backups or perform authenticated DB/storage export; owner must check backups and configure the private backup runner. The new script has no destructive restore command on purpose.

1. Record newest successful managed snapshot and a complete private export; decrypt archive on an isolated encrypted host using offline identity, check expected filename, and inspect archive members before safe extraction. Run node scripts/recovery/backup.mjs verify-directory /path/to/extracted/bundle. Reject missing, extra or altered files. File checksum success is not a database restore test.
2. Select an isolated restore destination (existing reserve only after preserving it and verifying replacement plan, or a new temporary project only with owner cost approval). No production domains, no real sign-in links, no production callbacks or shared secrets. For managed clone, plan egress isolation / provider safeguards before copy; copied cron/pg_net/webhooks must not execute against live systems. Keep notification, cleanup, billing/payment, SMS, advertising and affiliate payout side effects disabled. Never restore into production for rehearsal.
3. Restore database with the official Supabase workflow appropriate to physical or logical backup, including Vault root key and custom auth/storage triggers, policies, roles, migration history and extensions. Review managed-schema-reference.sql; do not replay Supabase internals blindly. Do not automatically run restored jobs or copy live session signing keys. Verify account MFA/recovery via an authorized synthetic test, never reset the real admin. Keep backup bytes encrypted at rest and restore data access restricted.
4. Restore storage through supported Storage/S3 APIs; do not insert fake storage.objects rows or merely restore metadata. Preserve bucket privacy, object paths, MIME/cache metadata and authorized ownership semantics. Service-key uploads may omit owner_id, so verify/reconcile owner via supported procedure before claiming lifecycle deletion safety. Compare all file byte hashes to the manifest and verify actual authorized media reads. Use original project-independent paths or explicitly remap URLs.
5. Deploy the matching reviewed application and Edge Functions with target-specific endpoints and credentials. Verify Auth redirect URLs, email settings, server/worker pins and private storage; do not reuse production credentials for test deliveries. Capture source and target release identity, function versions and schema/RLS/constraint parity.
6. Reconcile key record counts and financial invariants: businesses/items, user roles, subscriptions, receipts, commissions, payout/adjustment totals, balance and idempotency. Reconcile deletions and financial updates made after snapshot from authoritative separately retained logs before reopening. No resurrected deleted accounts, duplicate charges, repeated payouts or repeated campaigns.
7. Exercise real authenticated test journeys and deletion/media in the isolated environment. Measure recovery time and snapshot age, record evidence without secrets or PII. Mark recovery ready only after all checks pass. A refreshed reserve is NOT a substitute for retained off-site archives.

## Incident procedure

Restrict access/stop new side effects, preserve the damaged database and logs, determine last safe snapshot, recover to isolation, validate accounts/financials/media and reconcile deletions, then choose a reviewed production cutover. Revoke/rotate exposed credentials and invalidate affected sessions. No irreversible restore, project removal or production DNS change without explicit approval. The existing hourly health monitor cannot verify backup bytes or provider backup status without access to that evidence.

Official docs:
- https://supabase.com/docs/guides/platform/backups
- https://supabase.com/docs/guides/platform/clone-project
- https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore
- https://supabase.com/docs/guides/storage/management/download-objects

