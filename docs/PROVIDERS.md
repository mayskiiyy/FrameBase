# Image Providers & Verified API Findings

All open endpoints below were probed on 2026-12-04 during Phase 0 research.

## 1. Framebase Native (`native`)
- **Backend:** SQLite FTS5 (`native_assets_fts`) + local media storage.
- **Scope:** Published user photos only (`publication_status = 'published'`). Drafts, pending, rejected, hidden, and deleted photos are excluded.

## 2. Openverse (`openverse`)
- **Base URL:** `https://api.openverse.org/v1/`
- **Verified Probe:** `GET /v1/images/?q=mountain&page_size=2` -> HTTP 200 (1698 ms), `Access-Control-Allow-Origin: *`.
- **Observed Headers:** `x-ratelimit-limit-anon_burst=100/min`, `x-ratelimit-limit-anon_sustained=1000/day`. Anonymous result count capped at 240 items.
- **Policy:** Support anonymous and OAuth2 client credentials with automatic token refresh; deduplicate against Wikimedia and museum collections; handle `mature` sensitivity flags.

## 3. Wikimedia Commons (`wikimedia`)
- **Endpoint:** `https://commons.wikimedia.org/w/api.php`
- **Verified Probe:** `action=query&generator=search&gsrnamespace=6&prop=imageinfo&iiprop=url|size|mime|sha1|extmetadata&format=json` -> HTTP 200 (954 ms).
- **Important Finding:** No `Access-Control-Allow-Origin` header unless `origin=*` is passed. All calls run through the Go backend with an identifying `User-Agent`, bounded concurrency, and `Retry-After` handling.
- **Policy:** Strip/sanitize HTML in `extmetadata`; support SVG and GIF; map exact license URLs without assuming CC0.

## 4. NASA Images (`nasa`)
- **Base URL:** `https://images-api.nasa.gov/`
- **Verified Probe:** `/search?q=nebula&media_type=image&page_size=2` -> HTTP 200 (314 ms), `ACAO: *`; `/asset/PIA14417` -> HTTP 200.
- **Important Finding:** `/asset/{nasa_id}` returns `http://images-assets.nasa.gov/...` hrefs. Adapter must upgrade/verify `https://` for `images-assets.nasa.gov` to avoid mixed-content issues.
- **Policy:** Never assign CC0 automatically to all NASA assets; display NASA Media Guidelines and per-asset credit/restrictions.

## 5. Art Institute of Chicago (`artic`)
- **Base URL:** `https://api.artic.edu/api/v1/`
- **Verified Probe:** `/artworks/search?q=landscape&query[term][is_public_domain]=true&fields=id,title,image_id,artist_title,is_public_domain&limit=2` with `AIC-User-Agent` -> HTTP 200 (572 ms), `ACAO: *`, `x-ratelimit-limit=60`.
- **IIIF Image Delivery Finding:** `https://www.artic.edu/iiif/2/{image_id}/full/.../default.jpg` currently returns **HTTP 403** (`ERR_BLOCKED_BY_ORB` in Chrome) on direct cross-origin image fetches. Accordingly, `artic` is registered with `enabled=false` by default until IIIF image delivery is permitted for direct browser embedding without anti-bot challenge.
- **Policy:** Require `is_public_domain == true` and non-empty `image_id`; construct IIIF image URLs; respect 60 req/min limit and `AIC-User-Agent` header.

## 6. The Metropolitan Museum of Art (`met`)
- **Base URL:** `https://collectionapi.metmuseum.org/`
- **Verified Probe Findings:**
  - `/public/collection/v1/search` returns **HTTP 410 Gone**.
  - `/public/collection/v1.1/search?hasImages=true&q=...&offset=0&limit=2` returns **HTTP 200** (228 ms), `ACAO: *`.
  - Object endpoint is `/public/collection/v1/objects/{id}` (`v1.1/objects/{id}` returns 404).
  - `hasImages=true` still returns objects where `isPublicDomain` is `false` and `primaryImage` is empty (`objectID=485308` verified).
- **Policy:** Filter strictly for `isPublicDomain == true` and non-empty `primaryImage`/`primaryImageSmall`; bound concurrent object detail fetches; never substitute physical dimensions (`dimensions`) for pixel dimensions.

## 7. Smithsonian Open Access (`smithsonian`)
- **Base URL:** `https://api.si.edu/openaccess/api/v1.0/`
- **Verified Probe:** Without key returns **HTTP 403 Forbidden**.
- **Policy:** Store free `api.data.gov` key in backend secrets (`SMITHSONIAN_API_KEY`); check per-media usage rights (`usage.access` / CC0 verification) and handle multi-media objects.

## 8. Cleveland Museum of Art (`cleveland`)
- **Base URL:** `https://openaccess-api.clevelandart.org/`
- **Verified Probe:** `/api/artworks/?q=landscape&has_image=1&cc0=1&limit=2` -> HTTP 200 (545 ms), `ACAO: *`.
- **Policy:** Require verified `share_license_status` (CC0) and valid image URLs; support multiple image resolutions; allow optional visual search only after explicit user consent before transmitting a user image.

## 9. Unsplash (`unsplash`) — LOCKED / DISABLED
- **Base URL:** `https://api.unsplash.com/`
- **Status:** Disabled at config, registry, and UI levels (`UNSPLASH_APPROVED=false`). Demo quota is 50 req/hr and product overlaps with Unsplash; requires explicit Unsplash API team approval before activation.
- **Contract:** Adapter implemented behind activation lock; tests run strictly on synthetic fixtures; post-approval must use direct URLs, UTM attribution, and `/download_location` tracking.
