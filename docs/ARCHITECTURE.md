# Framebase — System Architecture

## 1. Architectural Style
Modular monolith (ADR-001) optimized for single-VPS deployment with zero paid infrastructure.

```
Client (Desktop / Mobile / PWA)
  -> Cloudflare (Proxy, TLS, WAF, Turnstile)
    -> Host Nginx (Reverse Proxy, TLS termination, X-Accel-Redirect for protected media)
      -> framebase-web (Next.js App Router, SSR, next-intl)
      -> framebase-api (Go net/http + Chi, Provider Registry, Media Processor, Background Worker)
           ├── SQLite (WAL, FTS5, Goose migrations) on local SSD volume
           ├── Valkey (search cache, cursors, rate limits, sessions)
           ├── Local Media Storage (quarantine, originals, variants, avatars, temporary)
           └── External Provider APIs (strict timeout, circuit breaker, singleflight)
```

## 2. Verified Target VPS Profile (`vps-main`, checked 2026-12-04)
- **OS / CPU:** Ubuntu Linux 6.8.0-151-generic x86_64, 4 vCPU
- **RAM:** 7.8 GiB total, ~5.4 GiB available (+ 2.0 GiB swap)
- **Disk (`/`):** 72 GB total, 26 GB available (65% used)
- **Existing Services:** Host `/usr/sbin/nginx` active, Docker active alongside ~15 existing containers.

### Architectural Implications from VPS Check
1. **Host Nginx reuse:** Integrate Framebase via a dedicated server block on the existing host Nginx rather than binding competing ports 80/443.
2. **Memory discipline on `framebase-api` (768 MB limit):** Decoding 40 MP images in pure Go can allocate ~160 MB per uncompressed RGBA buffer. Limit concurrent upload jobs to `1-2`, enforce pixel-count checks before full decode, and prefer streaming/subsampled decoding where possible.
3. **Media storage quota:** Initial 2 GB global media limit comfortably fits within the 26 GB free disk while leaving headroom for existing services and SQLite backups.

## 3. Backend Module Boundaries (`apps/api/internal`)
`auth`, `users`, `authors`, `providers`, `search`, `assets`, `uploads`, `media`, `licensing`, `favorites`, `collections`, `following`, `recommendations`, `notifications`, `moderation`, `admin`, `analytics`, `jobs`, `security`, `platform`.

## 4. Database & Cache Strategy
- **SQLite (`modernc.org/sqlite`):** `journal_mode=WAL`, `foreign_keys=ON`, `busy_timeout=5000`, single writer pool / serialized write queue, FTS5 virtual table `native_assets_fts`.
- **Valkey:** Search response cache (5-15m), cursor state (30m), rate-limit counters, singleflight coordination, and session store (isolated from evictable cache keys via dedicated prefix/policy).
