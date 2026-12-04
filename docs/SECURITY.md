# Security Architecture & Threat Controls

## 1. Edge & Network
- Cloudflare proxy, TLS, Free Managed Ruleset, WAF, Rate Limiting, and Turnstile (`siteverify` checked server-side for hostname & action).
- Never trust `CF-Connecting-IP` unless the TCP peer is a verified proxy/Nginx address.
- Go API and Valkey bind only to internal Docker network / localhost; never exposed directly to the internet.

## 2. Authentication & Sessions
- Password hashing: Argon2id with unique per-user cryptographic salt.
- Server-side sessions stored cleanly (`HttpOnly`, `Secure`, `SameSite=Lax`, CSRF protection, session rotation on privilege/login changes).
- Single-use hashed tokens for email verification and password reset.
- TOTP required for Admin accounts.
- Public registration stays gated until SMTP delivery is verified.

## 3. SSRF Prevention
- No generic URL proxy endpoint.
- All outbound HTTP calls run through typed provider adapters with HTTPS enforcement, redirect validation, private/reserved IPv4 & IPv6 blocking (DNS-rebinding safe dialer), strict timeouts (3-5s), and body size caps.

## 4. Upload Security Pipeline
1. Stream upload with max body size (20 MB).
2. Write to isolated `data/media/quarantine/` using system-generated UUID paths (never user filenames).
3. Validate magic bytes, actual MIME, image decodability, and max pixel count (40 MP) to block decompression bombs.
4. Compute SHA-256, apply EXIF orientation, re-encode safe raster master (JPEG/PNG/WebP), strip private metadata/GPS.
5. Enforce user quota (250 MB) and global media quota (2 GB) before committing variants.
6. Block public access until moderation approval; protected drafts/quarantine never served without authorization.

## 5. Secrets Management
- Secrets reside solely in host `.env` / secret mounts outside Git.
- Admin-editable provider credentials encrypted at rest with AEAD using a master key stored separately from SQLite.
