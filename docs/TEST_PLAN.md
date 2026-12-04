# Test Plan

## Verification Layers
1. **Go Unit Tests (`apps/api`):** Normalization, licensing engine, search merge/weights, deduplication, cursor codec, RBAC, rate limits, upload validation, quota math, attribution generation. Target: >= 80% coverage on core business logic.
2. **Backend Integration Tests:** Real/fixture contract tests for all 7 external providers (handling 429, timeouts, malformed JSON, missing fields), Native FTS5 provider, SQLite WAL concurrency, Valkey outage fallback, upload pipeline, backup/restore. Unsplash tested strictly via synthetic fixtures.
3. **Frontend Unit Tests (`apps/web`):** Vitest + Testing Library for design tokens, theme switcher, infinite scroll state, optimistic favorites, filters, localization key parity across `en`, `ru`, `uk`, `pl`.
4. **E2E Tests (Playwright):** Desktop & mobile viewports (`360, 390, 768, 1024, 1440, 1920`), Chromium/Firefox/WebKit covering search, gallery modes, image modal, auth, upload -> moderation -> search lifecycle, favorites, collections, designer tools, admin console.
5. **Security & Performance Tests:** IDOR, CSRF, SSRF, path traversal, bomb uploads, quota bypass, 1000-card long gallery scroll stability, rapid query cancellation.
