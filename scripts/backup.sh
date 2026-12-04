#!/usr/bin/env sh
set -eu
BACKUP_DIR="${BACKUP_DIR:-./data/backups}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
TARGET="${BACKUP_DIR}/${TIMESTAMP}"
mkdir -p "${TARGET}"
sqlite3 "${SQLITE_PATH:-./data/sqlite/framebase.db}" ".backup '${TARGET}/framebase.db'"
tar -czf "${TARGET}/media.tar.gz" -C "${MEDIA_ROOT:-./data/media}" originals variants avatars
echo "Backup written to ${TARGET}"
