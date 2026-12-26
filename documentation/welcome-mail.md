# Welcome mail operations

Supabase Auth owns sign-up confirmation, recovery and security notices. Resend SMTP delivers those independently. This worker never handles authentication links, OTPs or password changes.

The production-only scheduler checks once per minute. No network request is made while idle. Each registration must have a confirmed email. The consumer route uses a new email registration with the consumer signup marker. The business route requires an active newly created business. The affiliate email invites a new verified affiliate registration to apply. If an application already exists before dispatch, it is skipped. Language comes from saved signup metadata, with Romanian as fallback. The route selects content only and grants no permissions.

## Enable or pause

1. Publish the three Resend templates for an audience. Verify subject, CTA, destination domain and sender. Use static content or template variable defaults. Copy the published template IDs in Romanian, Russian, English order. A display name is insufficient.
2. Keep the sending-only key for brosura.md in production Vault as brosura_resend_send_key. Never put credentials into SQL text, code, logs or the browser. The worker uses the sender Broșura.md <no-reply@brosura.md>. The template supplies the subject.
3. From the production SQL editor as owner run one call per audience, replacing all placeholders with verified IDs. Use consumer, business or affiliate. Enabling starts a fresh window. Never backdate it.

```sql
select private.configure_welcome('consumer','<RO-ID>','<RU-ID>','<EN-ID>');
```

4. Check an authorised new test account in the expected language. Check provider delivery separately. Pausing prevents new claims. A message already handed to the worker may finish.

```sql
select audience,enabled_since from private.welcome_routes;
select audience,state,count(*) from private.welcome_jobs group by 1,2;
-- Pause one route
update private.welcome_routes set enabled_since=null where audience='consumer';
```

## Reliability and privacy

Each login can have one job per audience. Role deletion cascades for that role. Login deletion removes all its jobs. Ineligible users are excluded at claim. Jobs expire after 30 days. No recipient or body is saved in the queue. The five-attempt retry window ends within 20 hours of the event. A stable Resend idempotency key covers retries. An accepted response is not proof of delivery. Failures use the existing infrastructure_error category. Check scheduler history for failed runs. No webhook is configured for bounces or delivery. No campaigns or payment messages are enabled.

The Edge Function authenticates via single-use random scheduler tickets expiring after 50 seconds and an internal service-role-only RPC. Ordinary accounts cannot claim jobs. The optional inspection ticket reads template metadata only and requires template-read permission. A sending-only key returns restricted_api_key by design. Leave the restricted key in place.

Deploy only on the intended production project. Before restoring any backup, disable outbound jobs and remove live credentials. Apply the three welcome migrations in sequence on a fresh installation only. Do not replay on production. The cron URL and Edge origin are production-specific. Preview environments must not run this job.

For future events define a new authoritative event and deduplication key, eligibility and cancellation checks, registered ownership and deletion rules, template variables and tests. Scheduled renewals and billing depend on payment state. Do not infer payment from a checkout page visit.
