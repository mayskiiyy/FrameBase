# Framebase

**Find your next frame.**

Framebase is a self-hosted visual discovery platform and open photography bank combining multi-provider image search with native user uploads, moderation, and licensing clarity.

## Current Scope (Phases 0–8)

- **Multi-provider global search (`apps/api`):**
  - Unified provider interface with SSRF-safe outbound HTTP client, circuit breaker, `singleflight` request coalescing, Valkey search caching, weighted round-robin merging, deduplication, and per-provider cursor pagination.
  - **Active external providers:** Openverse, Wikimedia Commons, NASA Images, The Metropolitan Museum of Art (`v1.1` search + `v1` objects), Cleveland Museum of Art.
  - **Config-gated / conditional providers:**
    - Smithsonian Open Access (active when `SMITHSONIAN_API_KEY` is configured).
    - Art Institute of Chicago (registered as disabled by default because `www.artic.edu/iiif/2` blocks direct browser embedding with HTTP 403).
    - Unsplash (locked off via `UNSPLASH_APPROVED=false` until explicit API approval).
  - **Native provider:** SQLite FTS5 (`native_assets_fts`) indexing only published user uploads.
- **Discovery UI & Viewer (`apps/web`):**
  - Next.js App Router (TypeScript strict), Material Design 3 tokens with Cosmos-inspired aesthetics, Light / Dark / System themes, and 4 locales (`en`, `ru`, `uk`, `pl`).
  - `Masonry`, `Justified`, and `Grid` gallery modes, `IntersectionObserver` infinite scroll with manual fallback, progressive image loading, filter bar, and mobile bottom-sheet filters.
  - Image Viewer Modal and SEO pages (`/image/[id]`) with zoom, keyboard navigation, QR sharing, Plain/Markdown/HTML attribution copy, similar images, and user reporting.
- **Accounts, Author Profiles & Following:**
  - Argon2id password hashing, server-side sessions (`HttpOnly`, `SameSite=Lax`), HMAC CSRF validation, per-endpoint rate limiting, and deny-by-default RBAC middleware.
  - Native author profiles (`/[locale]/@username`), external author reference pages (`/[locale]/author/[provider]/[id]`), follow/unfollow, and personalized `/following` feed.
- **Native Photo Platform & Moderation:**
  - Quarantine streaming upload (`20 MB` max, `40 MP` pixel cap), magic-byte validation, EXIF orientation normalization, full EXIF/GPS stripping via pure-Go JPEG/PNG re-encoding, multi-size variants (`320`, `640`, `1280`, `1920`, `full`), dominant color palette extraction, and storage quotas (`250 MB` per user, `2 GB` global).
  - Pre-moderation queue (`/admin`), approve/reject/hide/restore lifecycle, user notifications (`/notifications`), and instant Valkey search cache invalidation.

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 15 App Router, TypeScript strict, Tailwind CSS v4, TanStack Query, `next-intl`, Lucide |
| Backend | Go 1.26 (`net/http` + Chi), SQLite (`modernc.org/sqlite` + WAL + FTS5 + Goose), Valkey |
| Contract | OpenAPI 3.1 (`contracts/openapi.yaml`) |
| Infra | Docker Compose (non-root, `read_only`, `cap_drop: ALL`), Nginx reverse proxy, GitHub Actions |

## Repository Structure

```text
framebase/
├── apps/
│   ├── api/                Go modular monolith, migrations, providers, media processor
│   └── web/                Next.js App Router frontend & i18n messages (en, ru, uk, pl)
├── packages/
│   ├── api-client/         Typed API client
│   ├── design-tokens/      Material Design 3 + Cosmos CSS & TS tokens
│   └── shared-types/       Shared TypeScript contracts
├── contracts/openapi.yaml  Single-source API contract
├── infra/                  Dockerfiles and Nginx configuration
├── scripts/                Dev, deploy, i18n parity, backup, restore, smoke-test scripts
├── docs/                   Specifications, architecture, security, provider matrix, ADRs
├── compose.yaml            Hardened production Compose stack
└── compose.dev.yaml        Local Valkey development service
```

## Local Development

Requirements: Go `1.26+`, Node.js `22+`, and optional Docker (for Valkey).

```bash
cp .env.example .env
make dev-api
make dev-web
```

Useful verification commands:

```bash
node scripts/check-i18n.mjs
cd apps/api && go build ./cmd/server ./cmd/admin
cd apps/web && npm run typecheck && npm run lint && npm run build
```

## Production Deployment (`compose.yaml`)

1. Copy `.env.example` to `.env` on the server and set strong `SESSION_SECRET`, `MASTER_ENCRYPTION_KEY`, `APP_ENV=production`, `WEB_HOST_PORT`, `API_HOST_PORT`, and `PUBLIC_REGISTRATION_ENABLED`.
2. Prepare persistent directories owned by container UID/GID `10001`:
   ```bash
   mkdir -p data/sqlite data/media/quarantine data/media/originals data/media/variants data/media/avatars data/media/temporary
   sudo chown -R 10001:10001 data
   ```
3. Build and start the stack:
   ```bash
   docker compose up -d --build
   ```
4. Configure host Nginx using `infra/nginx/framebase.conf` and verify:
   ```bash
   curl -fsS http://127.0.0.1:18180/api/v1/health/live
   curl -fsS http://127.0.0.1:18100/api/health
   ```
5. Promote a registered account to admin/moderator via CLI:
   ```bash
   docker compose exec framebase-api /app/admin -cmd promote-user -username <username> -role admin
   ```

## Documentation

- [SPECIFICATION.md](docs/SPECIFICATION.md)
- [ARCHITECTURE.md](docs/ARCHITECTURE.md)
- [PROVIDERS.md](docs/PROVIDERS.md) & [PROVIDER_CAPABILITIES.md](docs/PROVIDER_CAPABILITIES.md)
- [SECURITY.md](docs/SECURITY.md) & [THREAT_MODEL.md](docs/THREAT_MODEL.md)
- [DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md)
- [DEPLOYMENT.md](docs/DEPLOYMENT.md)
- [TASKS.md](docs/TASKS.md) & [ADRs](docs/adr/README.md)
