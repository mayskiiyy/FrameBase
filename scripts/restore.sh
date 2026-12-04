#!/usr/bin/env sh
set -eu
SRC="${1:?Backup directory required}"
cp "${SRC}/framebase.db" "${SQLITE_PATH:-./data/sqlite/framebase.db}"
sqlite3 "${SQLITE_PATH:-./data/sqlite/framebase.db}" "PRAGMA integrity_check;"
tar -xzf "${SRC}/media.tar.gz" -C "${MEDIA_ROOT:-./data/media}"
echo "Restore completed from ${SRC}"
