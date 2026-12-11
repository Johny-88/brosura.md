# Final architecture gate — 2026-12-11
This gate does not unpause the homepage or enable commercial campaigns.
- Recovery rehearsal: existing separate recovery project inspected read-only; 40 of 40 production media objects have matching paths, sizes and ETags. Earlier database restore is not a fresh restore of today's final migration set. Keep the recovery kit and final migration history, take a fresh backup at freeze.
- Production schema/RLS/role grants/publication/analytics cap and media isolation rollback checks passed. Existing regression suite retained.
- Production load test: bounded live mixed public-page/snapshot/discovery reads, stop on error or p95 >3s; mobile lab blocks all writes. Results must be read from the workflow, not assumed from the code. Current small catalogue, not proof of sustained high-traffic capacity.
- Production bucket private; anonymous media reader rejects unpublished media and uncached legacy direct path denies. Previously cached direct Supabase Storage URL still returned HTTP 200. Provider CDN purge is required and must be verified for previously private content. Do not expose new content through public bucket.
- Native password breach protection remains a Supabase Auth setting. The connected SQL tools cannot change it. Enable on the production project and verify the advisor warning clears.
- Native spend caps/alerts require provider dashboard verification. Independent read-only hourly monitoring created in ChatGPT, not a guaranteed real-time provider alarm or hard spending cap.
- Historical retention policy remains disabled; decide before activating commercial campaigns. Current Business plan launch does not require SMS/payment webhooks or commercial push dispatch. No destructive restore or public launch actions performed.
