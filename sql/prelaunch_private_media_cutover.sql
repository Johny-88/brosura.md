-- Publication-aware storage reader tested before switching. No objects deleted.
update storage.buckets set public=false where id='brochure-images' and public=true;
