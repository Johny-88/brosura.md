# AI search launch and citation checks

Prepared 2 January 2027. Use Moldova as the market and record dates in Europe/Chișinău time. Start live checks when the two public hosts are released for indexing.

## Crawl access

| Surface | Crawler | Launch check |
|---|---|---|
| ChatGPT Search | `OAI-SearchBot` | Check both hosts, representative canonical pages, public images and rendering assets. Verify crawler traffic against OpenAI's published search IP ranges. |
| Claude web search | `Claude-SearchBot` | Check public routes and review hosting logs for throttling or challenges. Anthropic documents crawler identification and its current network guidance. |
| Perplexity | `PerplexityBot` | Check public routes and verify traffic against the published PerplexityBot IP ranges. |
| Bing and Copilot | `Bingbot` | Check canonical crawl access. Verify Bingbot by Microsoft's published IP ranges or reverse and forward DNS. Bing Webmaster Tools is outside the launch scope. |
| Google AI Overviews and AI Mode | `Googlebot` | Verify Google indexing and snippet eligibility for representative pages. In the verified domain property's Settings, check Search generative AI inclusion if the control is available. |

On each live host, fetch `/robots.txt` and the sitemap. Check status, canonical, language and robots directives in headers and initial HTML for the homepages and for real directory hubs, brochures, products and services. Check relevant media, scripts and CSS. Eligible pages should return 200 with snippet-compatible directives. Test deleted URLs, noindex combinations and unauthenticated access to drafts, dashboards and private media. User-initiated fetchers such as ChatGPT-User can follow different rules. Authentication and publication checks protect private content.

When reviewing Vercel bot policies, check that the firewall and Deployment Protection permit verified search crawler traffic to public routes. Keep preview deployments protected. Requests with simulated crawler user agents can confirm application behavior. Use provider verification and genuine crawl logs to confirm real access. Separate missing traffic from recorded 401, 403, 429 and 5xx responses.

The released hosts use the shared public robots rules. Once the owner approves a policy, setting `BROSURA_AI_TRAINING=block` in the production Vercel environment adds disallow groups for OpenAI's `GPTBot` and Anthropic's `ClaudeBot`. Leaving it unset keeps the existing crawl rules. The release gate keeps crawling blocked before launch. Review `Google-Extended` independently because its controls cover training and some grounding outside Google Search. Record the scope and decision before changing it.

Business facts and current offers appear in the initial HTML. Cross-check opening hours, contact details, location, service area, prices and expiry dates against the visible page and its structured data. Use the details section on brochures and the directory's About page for business corrections and platform sourcing. Google documents that its Search features do not use `llms.txt`. It remains optional and is outside the launch checks.

[OpenAI crawlers](https://developers.openai.com/api/docs/bots) · [Anthropic crawlers](https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler) · [Perplexity crawlers](https://docs.perplexity.ai/docs/resources/perplexity-crawlers) · [Verify Bingbot](https://www.bing.com/webmasters/help/verify-bingbot-2195837f) · [Google AI Search](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide) · [Google generative AI controls](https://developers.google.com/search/docs/fundamentals/gen-ai-controls) · [Vercel bot management](https://vercel.com/docs/bot-management)

## Citation baseline

Use a new session per query on ChatGPT Search, Claude web search, Perplexity, Google AI Mode, and optionally Copilot. For Google AI Overviews, record whether an overview was displayed. Before running local queries, choose one real indexed category and city with eligible listings. Substitute the same category and city in all three languages and preserve the query wording for comparability.

| ID | Intent | Query |
|---|---|---|
| RO-1 | Brand | Ce este Broșura.md și ce informații pot găsi în director? |
| RU-1 | Brand | Что такое Broșura.md и какую информацию можно найти в каталоге? |
| EN-1 | Brand | What is Broșura.md and what can I find in its directory? |
| RO-2 | Local discovery | Unde găsesc [categorie] în [localitate], cu servicii și program de lucru? |
| RU-2 | Local discovery | Где найти [категория] в [город], с перечнем услуг и часами работы? |
| EN-2 | Local discovery | Where can I find [category] in [city] with services and opening hours? |
| RO-3 | Acquisition | Cât costă abonamentul Business pe Broșura.md și cât durează perioada de probă? |
| RU-3 | Acquisition | Сколько стоит тариф Business на Broșura.md и сколько длится пробный период? |
| EN-3 | Acquisition | How much is the Broșura.md Business plan and how long is the trial? |

For each run, record the local date, surface, market, language, query ID, actual query, whether the AI result appeared, exact cited URL, quoted claim, accuracy against the current public page and a screenshot or evidence link. Capture missing citations, wrong entity matches, sample reviews and expired offers as distinct results. Use “not measured” for checks awaiting launch and “not cited” when an actual response contains no qualifying link.

Run a first baseline once eligible real pages are indexed, then repeat at seven and thirty days, monthly while tracking adoption, and after meaningful price, URL or publication changes. For incorrect claims, check source content, canonical/redirect resolution, offer expiry, and the last crawl before updating the page or requesting recrawl. Record the correction and retest the same query.

Track direct citations in the test log. Review Google Search Console's AI Search performance report when available for the property, using impressions and clicks by host where supported. Record referral sessions and confirmed sign-ups independently once the consented acquisition analytics setup is available. Missing data stays blank.

[Google AI Search performance](https://support.google.com/webmasters/answer/16984139) · [Google AI Search inclusion setting](https://support.google.com/webmasters/answer/16908024)
