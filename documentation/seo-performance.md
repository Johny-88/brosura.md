# Public SEO performance and crawl efficiency

This baseline covers the protected SEO preview and the isolated Supabase database. The release flag and deployment protection remain closed. Production rollout requires the migration in `sql/20270101190000_public_seo_read_indexes.sql` and the checks in the [release runbook](stage10-release-runbook.md).

## Mobile lab baseline

Three fresh Chromium contexts per route used a 390 px viewport, 4× CPU slowdown, the same server-rendered fixtures, and mocked backend and remote assets. The interaction sample is a language-selector tap. CLS is the largest shift session. Values are medians.

| Initial HTML route | LCP, before → after | Interaction, before → after | CLS, before → after |
| --- | ---: | ---: | ---: |
| Directory | 388 → 552 ms | 48 → 80 ms | 0 → 0 |
| Business landing | 9,076 → 1,800 ms | 112 → 104 ms | 0 → 0.010 |
| Brochure | 928 → 820 ms | 168 → 112 ms | 0 → 0 |
| Catalogue item | 940 → 588 ms | 72 → 80 ms | 0 → 0 |

Business landing LCP ranged from 1.62 to 12.64 s before the change and 0.67 to 2.04 s afterwards. One landing-page interaction reached 208 ms. Directory LCP was slower in this run. Repeat measurements with field traffic to assess those movements. Review mobile and desktop real-user p75 LCP, INP and CLS once data is available. Google describes good p75 as at most 2.5 s LCP, 200 ms INP and 0.1 CLS. [Core Web Vitals](https://web.dev/articles/vitals)

Run the repeatable lab with `npx playwright test tests/browser-smoke.spec.mjs --grep 'public SSR mobile performance' --workers=1`.

## Cache and database behavior

- The browser retains the server-rendered business landing content on same-language startup and initializes its interactive examples. Language changes still render the new translation and route changes still render the requested page.
- After release, anonymous GETs for the canonical business acquisition page and its Romanian, Russian and English variants can use Vercel's CDN for five minutes. Requests with tracking parameters, cookies or authorization bypass this shared cache, as do preview requests. [Vercel cache-control headers](https://vercel.com/docs/headers/cache-control-headers)
- The brochure and item handlers check public state and revision before using a bounded, instance-local HTML and metadata cache. The key accounts for locale, URL, indexing state, duplicate eligibility and related listings. The response stays private and expires locally at the next applicable promotion cutoff or after at most five minutes.
- The OG handler reads only the public business fields needed to choose artwork and render the card. It keeps the existing bounded JPEG cache and reuses current bytes after checking visibility and the artwork revision. A cold HEAD skips image rendering.
- Partial indexes cover published, active businesses by custom slug and by name/city/ID. On a rolled-back 20,000-row synthetic benchmark, PostgreSQL `EXPLAIN ANALYZE` execution was 4.287 → 0.103 ms for a slug match and 4.079 → 0.066 ms for the duplicate lookup. Small tables and production distributions can produce different plans.

## Usage and monitoring

- At an assumed 80% CDN hit rate across 100,000 or 1,000,000 eligible landing-page GETs, about 20,000 or 200,000 would reach the function. Actual hit rates depend on production traffic. Brochure cache hits still require an origin request and public-state validation. Track invocations, active CPU, provisioned memory and origin transfer. [Vercel Functions pricing](https://vercel.com/docs/functions/usage-and-pricing)
- An isolated preview fixture returned 3,155 bytes for a full cold business snapshot and 708 bytes for the artwork projection. For 100,000 comparable cold reads that is about 0.316 GB versus 0.071 GB of response payload before headers. Existing warm revision checks have a different payload. Review actual database egress and plan allowances before forecasting a bill. [Supabase egress](https://supabase.com/docs/guides/platform/manage-your-usage/egress)
- Verify released-mode robots allow JS, CSS, public image proxy requests and generated social cards. The protected preview should continue to return `noindex` and deny indexing. Check server-rendered headings and metadata for the directory, acquisition page, brochure and item, then request the referenced stylesheet, script and card.
- After launch, review Vercel Observability for route request counts, response times and failures. In Runtime Logs, use a scoped time window and group by request path or level to investigate spikes. These groups count application log events. Use available traffic data with crawler identification for actual crawler traffic and review crawl trends in Search Console. The protected preview cannot supply live crawler volumes or real-user Core Web Vitals. [Vercel Observability](https://vercel.com/docs/observability)
