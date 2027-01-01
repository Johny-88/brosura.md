-- Publish-only lookups used by public snapshots, share cards and duplicate checks.
-- Indexes contain no extra data and lose rows as soon as publication is withdrawn.
create index if not exists businesses_public_custom_slug_idx
 on public.businesses (custom_slug)
 where published = true and access_status = 'active' and custom_slug is not null;
create index if not exists businesses_public_name_city_id_idx
 on public.businesses (name, city, id)
 where published = true and access_status = 'active';
