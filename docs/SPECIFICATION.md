# Framebase — Technical Specification (v2.0)

**Slogan:** Find your next frame.  
**Model:** 100% free, zero paid runtime dependencies  
**Platforms:** Desktop Web, Mobile Web, PWA  
**Locales:** `en`, `ru`, `uk`, `pl`  
**Themes:** `light`, `dark`, `system`

## 1. Core Capabilities
1. Global multi-provider image search without mandatory registration.
2. Native photography bank with upload pipeline, drafts, quotas, and pre-moderation.
3. Author profiles distinguishing `Native Author` (`/@username`) and `External Author` (`/author/[provider]/[id]`).
4. Personal visual library: Favorites (separate from Likes), Collections, Moodboards, Search/View/Download history.
5. Client-side Designer Tools & on-demand Browser AI (Transformers.js / ONNX Runtime Web).
6. Full Admin & Moderation console backed by real telemetry and database state.

## 2. Image Providers (9 Total)
- **Active Core (8):** Framebase Native (SQLite FTS5), Openverse, Wikimedia Commons, NASA Images, Art Institute of Chicago, The Metropolitan Museum of Art, Smithsonian Open Access (requires backend `api.data.gov` key), Cleveland Museum of Art.
- **Conditional (1):** Unsplash (implemented with activation lock; disabled until API terms approval).

## 3. Universal `ImageAsset` Model
Fields: `id`, `provider`, `externalId`, `originalSource`, `ownerUserId`, `title`, `description`, `altText`, `descriptionLanguage`, `thumbnailUrl`, `previewUrl`, `originalUrl`, `sourcePageUrl`, `width`, `height`, `aspectRatio`, `format`, `mimeType`, `fileSize`, `authorId`, `tags`, `categoryIds`, `license`, `sourceHash`, `publishedAt`, `createdAt`, `updatedAt`, `maturity`, `publicationStatus`, `variants`, `capabilities`, `provenance`, `fetchedAt`.
Missing attributes must remain `null` rather than fabricated defaults.

## 4. Roles & Access Control
Server-side deny-by-default RBAC across `Guest`, `User`, `Moderator`, `Admin`. Resource ownership is verified independently of role.

## 5. Performance & Quality Targets
- LCP <= 2.5s, INP <= 200ms, CLS <= 0.1
- Cached backend search p95 <= 300ms; uncached search <= 8s with graceful partial results
- Initial client JS target <= 250 KB gzip (excluding on-demand AI chunks)
- WCAG 2.2 AA color contrast across light and dark palettes
