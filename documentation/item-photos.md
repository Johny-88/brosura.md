# Product and service photos

Each item keeps its existing image_url as its cover. The optional extra_images JSON array contains one to four additional URLs in display order. No conversion is required for existing brochures. Saving uses the normal workspace draft. Publication updates the cover and additional images together. Only published, visible items in active, published brochures grant visitors media access. Existing media owner access covers private previews.

The business owns the references via items.business_id and brosura_workspace_drafts.business_id. Files use the existing owner UUID / business UUID / object UUID path in brochure-images. Existing suspension, restoration, business deletion, scoped storage cleanup, verification, retries and backup retention apply. No new tables, identities or retention exceptions. The lifecycle tests exercise the same-owner case with photos and scoped cleanup retries. Removing a photo from the editor removes its reference upon publication. It does not immediately erase the underlying object, which may still be referenced elsewhere.

Uploads use existing optimization, limits and media session checks. No new external service, background process, billing or Issue Centre event source is introduced. Apply the SQL migration before releasing the application.
