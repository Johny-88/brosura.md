# Broșura.md content translations

Write brochure content in Romanian, Russian or English and publish through the existing workspace. Open **My brochure → Profile & contacts → Translations** to review public copy, select the source language for ambiguous text, edit individual translations, regenerate automatic copies or choose automatic copy for a language with a manual override. A changed original retires its automatic copies. Manual copies remain available for review. Review and save a manual copy again to publish it against the edited original. Existing language fields written through the catalogue and design editors remain owner-authored. The original is shown whenever a translation is unavailable.

## Field inventory

| Source | Covered fields | Shared render paths |
| --- | --- | --- |
| `businesses` | Description and cover subtitle | Directory cards, brochure, profile, metadata and structured data |
| `contact_details` | Motto | Profile and interior templates |
| `brochure_content` | About, custom category names and stored announcement or media descriptions where supported | Section renderer, catalogue groups, directory search, owner preview |
| `design` | Cover text and stamps, announcement and heading, title and body of each custom text block | Shared cover renderer and interior section renderer |
| `items` | Product/service name and description, legacy category labels, note labels and text, allergen text | Templates, item and category routes, cards, promotion details and directory search |

Business names, addresses, opening hours, contacts, media URLs, payment links, stored prices, package counts, route keys and identifiers keep their original storage and rendering. The provider receives eligible copy with placeholders for link and contact patterns, numbers, currency, units, line breaks and detected or configured brand spellings. Add third-party brands with ordinary capitalization to the protected terms list. It is possible for a short phrase to need manual source-language selection or an owner correction. Allergen text is displayed with the same original fallback and manual review controls.

The inventory function in the migration and the shared projection in `lib/content-translations.mjs` are the integration points for future editable text. Any template using the common catalogue, profile, cover and section renderers inherits stored translations. Demo copy and interface labels keep their existing authored translations. Notification campaigns have their own content and delivery flow. BodyLab is a read-only template check. Use synthetic businesses for all write checks.

## Supabase and hosting

- Apply `sql/20261230090000_content_translation.sql` through `sql/20261230090200_content_translation_source_slot.sql` in order through the repo’s isolated release process before deploying the matching Vercel application. The migration starts with zero provider allowance and a disabled worker.
- Deploy `supabase/functions/content-translation` with JWT verification disabled for the scheduler endpoint. The endpoint consumes a short-lived, single-use ticket issued by the project scheduler and uses the Edge Function’s built-in service-role credential only for translation queue RPCs. Keep the application’s public/anonymously callable reads limited to currently visible published entities.
- Set `CONTENT_TRANSLATION_ENABLED=false` as an Edge Function secret for the initial deployment. Business-owned fields, protected terms and daily usage cascade with the business. Platform monthly totals retain units and estimated cost for 13 months without business identifiers. Provider delivery receives published text and placeholders, with no account IDs. Configure provider data handling independently before activation.
- Set the `worker_url` in `private.brosura_translation_control` to the exact same-project Edge Function URL. The scheduler creates and submits its own single-use tickets. The application and provider credentials remain separate.
- Apply `sql/content_translation_schedule.sql` after the disabled function has been verified. The schedule uses the existing Supabase Cron and HTTP extensions. No outbound scheduler request occurs while the queue is disabled or idle.
- The application uses the current public snapshot revision for translation invalidation and its existing short CDN TTL. Canonicals, hreflang and structured data use persisted content through the shared render path. Keep the indexing and route policy from the ongoing SEO work in PR #206. When that PR is rebased, retain the translation projection at the public snapshot and use translated records for the SEO profile and metadata inputs.

## Provider activation

Azure AI Translator Text API v3 supports the three target languages. Supply the Translator resource key in the Supabase Edge Function secret `AZURE_TRANSLATOR_KEY`. For a regional or multi-service resource, also set `AZURE_TRANSLATOR_REGION` to its Azure region identifier. The implementation uses the public Azure Translator endpoint. For the initial production run, approve the selected tier and the monthly maximum in USD. Keep the resource dedicated to Broșura.md for meaningful usage accounting.

Set both the application caps and the Azure account’s applicable quota. The queue reserves an upper-bound character count including HTML protection markup, multiplied by the number of target languages. It stores monthly units, a conservative estimate of spending and per-business daily units. Set `unit_price_micros_per_million` to the approved upper-bound USD price per 1 million characters, in microdollars. Set `monthly_spend_micros` to the approved monthly USD cap in microdollars. A zero price is suitable only for a dedicated free resource with an agreed unit allowance. The accounting month and per-business day use UTC. Attempts reserve units before request, including retries and request timeouts. Provider totals can be lower. Use the Azure bill as the authoritative invoice.

Once the provider and caps are approved, set `CONTENT_TRANSLATION_ENABLED=true` in the Edge Function and set `enabled=true` on `private.brosura_translation_control` with positive `monthly_units` and `business_daily_units`. Confirm a small synthetic canary before starting a backfill. The worker uses leases and retries at bounded intervals. The Issue Centre receives anonymous `translation_error` counters for provider configuration errors, transient failures and invalid provider responses. A bad provider credential pauses new attempts temporarily. Owners can continue publishing and making manual corrections.

Provider API reference and limits are in the official Microsoft documentation. [Translate API](https://learn.microsoft.com/en-us/azure/ai-services/translator/text-translation/reference/v3/translate) · [Service limits](https://learn.microsoft.com/en-us/azure/ai-services/translator/service-limits)

## Existing publications and rollback

Set `BROSURA_TRANSLATION_PROJECT_REF` and `SUPABASE_SERVICE_ROLE_KEY` in a trusted terminal or deployment runner. Use the isolated reference first. The default scan is read-only. Each batch covers up to ten published records. Re-running the same page is safe because the job key and current original are checked inside PostgreSQL.

```sh
node scripts/backfill-content-translations.mjs --kind=business
node scripts/backfill-content-translations.mjs --kind=item
node scripts/backfill-content-translations.mjs --kind=business --apply --max-batches=2
node scripts/backfill-content-translations.mjs --kind=item --apply --max-batches=2
```

Use the returned `next` value with `--after` to resume each pass. Seeding uses published data only. It adds translation rows without rewriting content or sending to Azure. The worker processes the queue subject to both activation gates and the current budgets. Keep real-business backfills separate from test writes.

To pause, set the database control to `enabled=false` and the Edge Function secret to `CONTENT_TRANSLATION_ENABLED=false`. For a code rollback, restore the known-good Vercel deployment. Preserve the additive rows and manual overrides. Restore the database, Auth and media into an isolated destination before a production recovery. Keep translation schedules and the provider disabled in restored environments until their data and account restrictions have been reconciled.

## Verification commands

```sh
node tests/baseline-contracts.cjs
node --test tests/*.test.mjs
npm ci --prefix tests/lifecycle --ignore-scripts --no-audit --no-fund
npm test --prefix tests/lifecycle
npx playwright test tests/browser-smoke.spec.mjs tests/pwa.spec.mjs
VERCEL_ENV=production VERCEL_GIT_COMMIT_REF=main node scripts/build-static.mjs
```
