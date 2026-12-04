# Moderation & Publication Lifecycle

## States
`draft` -> `uploading` -> `processing` -> `pending_review` -> `published` / `rejected` / `hidden` / `deleted` / `failed`.

## Policy
- Pre-moderation is enabled by default for all native user uploads.
- Only `published` native assets appear in public gallery, FTS5 search, public profiles, and sitemaps.
- Moderators can approve, reject, request revisions, hide, or restore assets with recorded reasons and user notifications.
- Deleting or hiding an asset invalidates Valkey search/asset caches and removes it from FTS5 index and public views immediately.
- Users can submit abuse or copyright takedown reports (`POST /api/v1/reports`).
