# Framebase — Implementation Roadmap & Tasks

## Phase 0 — Research (Completed)
- [x] Verify rules & live endpoints of all open providers (Openverse, Wikimedia, NASA, Art Institute, The Met v1.1/v1, Cleveland, Smithsonian key requirement).
- [x] Verify Unsplash activation lock policy (disabled until approval).
- [x] Audit target VPS (`vps-main`) RAM, disk, Docker, and host Nginx.
- [x] Create `Provider Capability Matrix`, `SPECIFICATION.md`, `ARCHITECTURE.md`, `SECURITY.md`, and ADRs.

## Phase 1 — Foundation (Completed)
- [x] Monorepo directory structure (`apps/web`, `apps/api`, `packages/`, `contracts/`, `infra/`, `scripts/`, `docs/`).
- [x] OpenAPI 3.1 contract baseline (`contracts/openapi.yaml`).
- [x] Go API skeleton (`net/http` + Chi, config, structured JSON logging, `/health/live`, `/health/ready`, SQLite WAL + Goose initial schema migration, Valkey connectivity).
- [x] Next.js App Router TypeScript strict skeleton (`next-intl`, Material 3 theme tokens, light/dark/system anti-flash, responsive shell).
- [x] Dockerfiles, `compose.yaml`, `compose.dev.yaml`, `Makefile`, `.env.example`, CI workflow.

## Phase 2 — Design System & Core UI Shell (Completed — pending local Google Sans font binary fetch)
- [ ] Local Google Sans font binary integration & license file (system fallback active).
- [x] Desktop sidebar (240px / 72px collapsed) & mobile bottom navigation + bottom-sheet filters.
- [x] Masonry, Justified, and Grid gallery components with Skeleton and Progressive Image Loading.
- [x] Image Viewer modal with zoom, keyboard navigation, and Plain/Markdown/HTML attribution copy.

## Phase 3 — Provider Engine (Completed)
- [x] `Provider` interface & registry with weights, SSRF-safe HTTP client, HTML sanitization, timeouts, circuit breaker, singleflight.
- [x] 7 external adapters + Native SQLite FTS5 provider + locked Unsplash adapter (fixture-tested).

## Phase 4 — Global Search & Infinite Scroll (Completed — pending live runtime smoke test)
- [x] Weighted merge, deduplication, cursor pagination, Valkey caching, IntersectionObserver feed.

## Phase 5 — Image Details (Completed)
- [x] Modal viewer with zoom, keyboard navigation, QR sharing, EXIF/metadata block, Plain/Markdown/HTML attribution, `/api/v1/assets/{id}/similar` strip, and SEO `/image/[id]` page.

## Phase 6 — Accounts and Authors (Completed)
- [x] Argon2id password hashing, server-side sessions (`fb_session` HttpOnly/SameSite cookie), CSRF HMAC validation, per-endpoint rate limiter, deny-by-default RBAC middleware.
- [x] Register, Login, Logout, Active Sessions management, Settings, Data Export, Account Deletion.
- [x] Native Author profiles (`/[locale]/@username` rewritten cleanly to `/u/[username]`) & External Author reference pages (`/author/[provider]/[id]`), plus Following & Feed.

## Phase 7 — Own Photo Platform (Completed)
- [x] Storage Adapter (`LocalStorage` with path traversal protection), `upload_sessions`, `media_objects`, `storage_usage`, `asset_license_history`.
- [x] Quarantine streaming (`20 MB` max), magic-byte + config pixel bomb validation (`40 MP`), EXIF orientation + full EXIF/GPS stripping, pure-Go variants (`320`, `640`, `1280`, `1920`, `Full`), dominant palette extraction, quotas (`250 MB/user`, `2 GB` global).
- [x] Upload UI (`/[locale]/upload`), Drafts, Author Studio (`/[locale]/studio`), Hide/Delete, and SQLite FTS5 sync.

## Phase 8 — Moderation and Publishing (Completed)
- [x] Moderation queue (`GET /admin/moderation/queue`), Approve/Reject/Hide/Restore, `publication_reviews`, `reports`, `notifications`, Valkey search cache version invalidation.
- [x] Protected media serving (`/api/v1/media/{bucket}/{file}`) blocking non-published files from public access.
- [x] Notifications UI (`/[locale]/notifications`) and Moderation UI (`/[locale]/admin`).

## Phase 9 — Favorites, Collections, Moodboards & History (Completed)
- [x] SQLite migration `00004_personal_library.sql` (`favorites`, `collections`, `collection_items`, `search_history`, `view_history`, `download_history`).
- [x] Backend `internal/library` handlers (`GET/PUT/DELETE /me/favorites`, `/me/favorites/sync`, `GET /me/likes`, full Collections & Moodboards CRUD + IDOR checks, `GET/POST/DELETE /me/history`) and expanded `/me/export`.
- [x] Updated `contracts/openapi.yaml`, `@framebase/shared-types`, and `@framebase/api-client`.
- [x] Personal library hook (`usePersonalLibrary`), `CollectionPickerModal`, interactive drag-and-drop `MoodboardCanvas`, and full UI for `/favorites`, `/collections`, `/collections/[id]`, `/history`, plus integration in `DiscoverWorkspace`, `FollowingPage`, and `ImageViewerModal`.

## Phase 10–13 — Subsequent Phases
- Phase 10: Author Studio & Admin Console
- Phase 11: Designer Tools (Convert, Compress, Palette, Moodboard)
- Phase 12: On-demand Browser AI (Translation, Smart/Visual Search, Background Removal)
- Phase 13: Production Hardening, Security/E2E/Load Verification, Backup/Restore & Release
