# Threat Model Summary

## Primary Attack Vectors & Mitigations
1. **Malicious Uploads / Decompression Bombs / EXIF Leaks:** Mitigated via quarantine, streaming body cap (20 MB), magic-byte + decode checks, pixel cap (40 MP), bounded worker pool (1-2), re-encoding, and EXIF/GPS stripping.
2. **SSRF via External Provider URLs / Redirects:** Mitigated by eliminating generic URL proxies, hardcoding provider base URLs, enforcing HTTPS, and blocking private/loopback/link-local IPs at dial time.
3. **XSS via External Metadata (Wikimedia HTML / Titles):** Mitigated by HTML sanitization on ingestion, strict React escaping, and CSP headers.
4. **CSRF / Session Fixation / Brute Force:** Mitigated by Argon2id, server-side sessions, `HttpOnly`/`Secure`/`SameSite` cookies, CSRF tokens, session rotation, Turnstile, and Valkey/backend rate limiting.
5. **Disk / Quota Exhaustion:** Mitigated by accounting originals + variants against user (250 MB) and global (2 GB) quotas, plus disk headroom checks before processing.
6. **Unauthorized Access to Drafts / Admin:** Mitigated by deny-by-default RBAC middleware and per-resource ownership checks.
