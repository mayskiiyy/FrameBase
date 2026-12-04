#!/usr/bin/env sh
set -eu
docker compose -f compose.dev.yaml up -d
(cd apps/api && go run ./cmd/server) &
API_PID=$!
trap 'kill "$API_PID" 2>/dev/null || true' EXIT INT TERM
cd apps/web && npm run dev
