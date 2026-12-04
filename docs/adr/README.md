# Architecture Decision Records (ADRs)

| ID | Decision | Rationale & Verified Notes |
|---|---|---|
| ADR-001 | Modular Monolith | Single Go backend + Next.js web app avoids microservice overhead on a 4-vCPU / 7.8 GiB VPS. |
| ADR-002 | SQLite instead of PostgreSQL | Zero external DB daemon overhead; WAL + `busy_timeout` + `modernc.org/sqlite` provides clean embedded ACID storage. |
| ADR-003 | Valkey for ephemeral state | Handles search cache, cursors, rate limiting, and isolated session keys with bounded memory (256-384 MB). |
| ADR-004 | Universal Provider Adapter interface | Isolates upstream quirks (e.g., Met `v1.1/search` + `v1/objects`, NASA `http://` assets, Wikimedia `origin=*`). |
| ADR-005 | No mirroring of external stock banks | Complies with upstream licenses and avoids storing external media at scale; only permitted metadata is cached. |
| ADR-006 | Local file storage + Storage Adapter interface | Stores native media on VPS Docker volumes (26 GB currently free), ready for future S3 migration. |
| ADR-007 | SQLite FTS5 for native catalog | Native full-text indexing without deploying Elasticsearch/Meilisearch. |
| ADR-008 | Cursor-based pagination | Maintains per-provider offset/cursor state without fabricating total hit counts. |
| ADR-009 | Infinite Scroll + Progressive Loading | IntersectionObserver prefetch (`800-1200px` rootMargin) with manual fallback and scroll restoration. |
| ADR-010 | Independent License Engine & Capabilities | Prevents inferring permissive licenses; enforces per-asset display, download, and modification rights. |
| ADR-011 | On-demand Browser AI (WebGPU/WASM) | Keeps server free of GPU/LLM processes; loads models only on user opt-in with cancellation and memory guards. |
| ADR-012 | Server-side Sessions + Argon2id | Eliminates JWT revocation gaps and localStorage token exposure; Admin accounts support TOTP. |
| ADR-013 | OpenAPI 3.1 Single Contract | `contracts/openapi.yaml` drives Go handlers and TypeScript types/clients. |
| ADR-014 | Separation of Native vs External Authors | Prevents impersonation and keeps Framebase metrics separate from upstream platform stats. |
| ADR-015 | Pre-moderation for Native Uploads | Protects gallery legality and disk quota before public indexing. |
| ADR-016 | Separate Likes and Favorites entities | Favorites act as a private personal library (tags, notes, exports), distinct from public Likes. |
| ADR-017 | Conditional Unsplash Activation Lock | Enforced off (`UNSPLASH_APPROVED=false`) until explicit Unsplash approval; fixture-only tests until then. |
| ADR-018 | Free Infrastructure with Explicit Quotas | Enforces 20 MB/file, 40 MP, 250 MB/user, 2 GB global media limits to fit existing VPS capacity safely. |
| ADR-019 | Material Design 3 + Cosmos Visual System | Custom tokens (`#F8F7F5` / `#101110`, `#A94400` / `#FFB77C`), local Google Sans, 16px/24px geometry. |
