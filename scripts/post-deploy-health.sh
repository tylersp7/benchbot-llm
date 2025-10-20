#!/usr/bin/env bash
set -euo pipefail

if [[ -z "${1:-}" ]]; then
  echo "Usage: $0 <deployment-url>"
  echo "Example: $0 https://benchbot-demo.vercel.app"
  exit 1
fi

BASE_URL="${1%/}"
CRON_TOKEN_HEADER=()

if [[ -n "${CRON_SECRET:-}" ]]; then
  CRON_TOKEN_HEADER=(-H "X-Cron-Token: ${CRON_SECRET}")
fi

echo "🔍 Checking ${BASE_URL}/api/health"
curl -fsS "${BASE_URL}/api/health" >/dev/null

echo "🔍 Checking ${BASE_URL}/api/health/db"
curl -fsS "${BASE_URL}/api/health/db" >/dev/null

if [[ -n "${CRON_SECRET:-}" ]]; then
  echo "🔍 Checking ${BASE_URL}/api/cron/health"
  curl -fsS "${BASE_URL}/api/cron/health" "${CRON_TOKEN_HEADER[@]}" >/dev/null
fi

echo "✅ Post-deploy health checks completed for ${BASE_URL}"
