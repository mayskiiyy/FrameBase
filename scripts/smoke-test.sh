#!/usr/bin/env sh
set -eu
curl -fsS "http://127.0.0.1:8080/api/v1/health/live" >/dev/null
curl -fsS "http://127.0.0.1:8080/api/v1/health/ready" >/dev/null
curl -fsS "http://127.0.0.1:3000/api/health" >/dev/null
echo "Smoke checks passed"
