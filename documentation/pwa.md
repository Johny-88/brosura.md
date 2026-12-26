# Broșura web apps

The origin identifies the app. The visitor app launches at / and the business app at /business/cabinet. The public homepage gate and login checks still apply. Both manifests and their icon URLs are versioned by the existing build. Keep the manifest ID stable. The single worker at /sw.js handles push. There is no fetch interception, application cache, new permission request, new push subscription or offline account storage.

## Invitations

Set reminderDays in installPolicy in app/client/pwa.js and deploy. The default is seven days from dismissal. visitor and business independently control invitations. The idle interval is 30 minutes. A reload during a visit does not advance it. The visit trigger calls showInvitation only on eligible surfaces. Future action triggers should reuse the installation state and cooldown checks, supply their own copy and trigger name, and avoid recording a click as an install. No subscription trigger is active.

Preferences under brosura-pwa-v1 are browser and origin scoped. They contain timestamps and flags only. Resetting browser data, using another browser or using an isolated iOS Home Screen storage container can reset detection. Already installed is a manual opt-out. Uninstall cannot reliably be detected. The OS controls numeric badges and permission. A push can set a dot, and successful visitor inbox reads reconcile the actual number. Logout clears the badge. No business or user data is stored in the worker. No new account-owned resources, tables, queues, external providers or retention exceptions are introduced. Device preferences persist across logins.

## Measurement

After analytics consent integration, configure GTM custom event triggers for the following dataLayer events and forward to GA4 with pwa_app (visitor or business), pwa_platform, pwa_mode and pwa_trigger. No tracker, external script or transmission is enabled by this change. Events before connection are not recoverable. Do not forward page URLs containing credentials or link codes.

- pwa_invitation, pwa_dismissed, pwa_install_click
- pwa_guide, pwa_guide_closed, pwa_self_reported
- pwa_accepted, pwa_declined, pwa_prompt_error, pwa_installed
- pwa_first_open, pwa_open, pwa_resume, pwa_worker_error

Report browser appinstalled signals separately from first observed standalone opens. Never sum them. A first open is also an open. A self-report or native confirmation choice does not verify completion. A reload in standalone mode is an open. Use returning active users as a retention proxy, never label absence as uninstall. An installation from a browser menu may have no invitation. The trigger identifies the enabled invitation policy, not causal attribution.

Runtime browser failures stay local and cannot submit unauthenticated Issue Centre reports. There is no new server job to monitor. Continue using the existing campaign Issue Centre. Check manifest and worker delivery in release tests. Run node --test tests/pwa.test.mjs and npx playwright test tests/pwa.spec.mjs with the architecture suite's Playwright version. Verify phone delivery and icon behaviour on enrolled real devices separately.
