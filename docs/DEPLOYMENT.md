# Deployment Guide (Target: `vps-main`)

## Architecture on VPS
- Existing host Nginx (`/etc/nginx/sites-available/framebase.conf`) proxies public traffic to local loopback ports bound by Docker Compose (`127.0.0.1:3000` for `framebase-web`, `127.0.0.1:8080` for `framebase-api`, internal-only `framebase-valkey`).
- Persistent volumes mounted under `/opt/framebase/data/` (`sqlite/`, `media/`, `backups/`).

## Container Hardening
- Multi-stage minimal runtime images, non-root UID/GID.
- `read_only: true`, `cap_drop: [ALL]`, `security_opt: [no-new-privileges:true]`.
- Memory limits: `framebase-web` 768M, `framebase-api` 768M, `framebase-valkey` 384M.
- Health checks: `/health/live`, `/health/ready`, and authenticated `/health/providers`.

## Backup & Recovery Targets
- **RPO:** <= 24 hours via SQLite `.backup` / online consistent snapshot + incremental media sync.
- **RTO:** <= 2 hours verified via periodic `scripts/restore.sh` drill.
