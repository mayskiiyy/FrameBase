# AGENTS.md — Framebase Development Contract

## Purpose
Framebase is a self-hosted visual discovery platform and open photography bank combining multi-source image search with native user uploads.

## Mandatory Reading Before Changes
Read these documents before modifying code or infrastructure:
- `docs/SPECIFICATION.md`
- `docs/ARCHITECTURE.md`
- `docs/PROVIDERS.md`
- `docs/PROVIDER_CAPABILITIES.md`
- `docs/SECURITY.md`
- `docs/TASKS.md`

## Core Constraints
1. **Zero paid dependencies**: No paid APIs, paid SaaS, or mandatory external LLM services.
2. **Real functionality only**: Never replace working logic with mock data or fake statistics.
3. **Unsplash integration lock**: The Unsplash adapter must remain disabled and unexposed in public UI until explicit API approval is recorded. Contract tests may only use synthetic fixtures.
4. **No external mirroring**: Never mirror or bulk-cache external stock images; serve external images directly from permitted provider URLs and store only permitted metadata.
5. **Storage & quotas**: Native user uploads go through quarantine, validation, safe re-encoding, EXIF stripping, and moderation before public visibility. Enforce per-user and global disk quotas.
6. **Single-source API contract**: `contracts/openapi.yaml` is the source of truth between `apps/api` and `apps/web`.
7. **Secrets**: Never commit `.env`, API keys, session secrets, SMTP credentials, or master encryption keys.

## Division of Responsibilities
- **Frontend (`apps/web`)**: Next.js App Router, TypeScript strict, Material Design 3 tokens on Tailwind CSS + shadcn/ui, `next-intl` (en, ru, uk, pl), TanStack Query, Infinite Scroll, Progressive Image Loading, Designer Tools, Browser AI (WebGPU/WASM).
- **Backend (`apps/api`)**: Go modular monolith (`net/http` + Chi), SQLite (`modernc.org/sqlite` + WAL + FTS5 + Goose), Valkey, Provider Registry, Media processing, RBAC, Auth (Argon2id + server sessions), Moderation, Admin API.
- **Infrastructure (`infra/`, `compose*.yaml`)**: Docker Compose hardening, Nginx reverse proxy, Cloudflare WAF/Turnstile, backup/restore scripts.

## Reporting Format After Each Task
- Task ID & status
- Implemented scope & changed files
- Architectural decisions / deviations
- Commands executed & verified test outputs
- Known limitations & next dependencies
