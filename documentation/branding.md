# Broșura.md platform branding
The approved original is `app/branding/approved-master.webp`, SHA-256
`9b13172c004754298da83df86b2eac96d013d192b1bf68a2a7f1faf9d50bc610`.
Platform icon derivatives are cropped, resampled or padded from this artwork; the Android badge uses its monochrome silhouette. The email-only PNG is a transparent cutout version of the approved emblem, prepared separately from the notification icons. Do not redraw the original lowercase letter or change its rectangular gold frame. The motto is “broșura ta digitală”.
The compact text headers keep their existing typeface and warm charcoal wordmark, using antique gold (#8b6a34, or #d6b778 on dark backgrounds) for the .md suffix. Every business's personalised logo remains unchanged.

| Surface | Published asset |
|---|---|
| Business and visitor footer (symbol beside centred wordmark and single-line motto) | `/assets/brand-footer-symbol-v3.webp`, `/assets/brand-footer-wordmark-v3.webp` |
| Affiliate footer | `/assets/brand-lockup-v1.webp` |
| Browser favicon | `/assets/brand-favicon-{16,32,48}-v1.png`, `/favicon.ico` fallback |
| Apple touch icon | `/assets/brand-icon-180-v1.png` |
| PWA standard icons (both applications) | `/assets/brand-icon-192-v1.png`, `/assets/brand-icon-512-v1.png` |
| PWA maskable icon (purpose maskable) | `/assets/brand-maskable-512-v1.png` |
| Push notification icon / on-site fallback | `/assets/brand-icon-192-v1.png` |
| Android monochrome status badge | `/assets/brand-badge-96-v1.png` |
| Email template-only transparent symbol | `/assets/brand-email-transparent-v1.png` |
| Social profile image | `/assets/brand-icon-512-v1.png` |
| Platform share thumbnail | `/assets/brand-share-v2.jpg` |

The PWA images are ready for the future separate owner and visitor manifests. This branding release does not activate installation prompts or alter the service worker's existing push delivery/click routing. Android and other platforms may choose how to render notification identity. Existing item/business photos are preserved in visitor notifications and business-specific share metadata.
Assets are served from immutable versioned paths; a redesign must use new filenames rather than overwrite these bytes.
