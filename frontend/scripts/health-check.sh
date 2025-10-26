#!/bin/bash
# Standalone Health Check Script
# BenchBot_Fixes.md: Deployment Health Checks
#
# Usage:
#   ./scripts/health-check.sh [URL]
#
# Examples:
#   ./scripts/health-check.sh https://www.benchbotreporting.ai
#   ./scripts/health-check.sh https://benchbot.vercel.app (staging)
#   ./scripts/health-check.sh http://localhost:3000
#

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Configuration
URL="${1:-https://www.benchbotreporting.ai}"
TIMEOUT=30
MAX_RETRIES=3
RETRY_DELAY=5

# Track overall status
FAILED_CHECKS=0
TOTAL_CHECKS=0

echo "=================================================="
echo "BenchBot Health Check"
echo "=================================================="
echo "URL: $URL"
echo "Timeout: ${TIMEOUT}s"
echo "Retries: $MAX_RETRIES"
echo ""

# Helper function for checks
check_endpoint() {
  local name="$1"
  local endpoint="$2"
  local expected_codes="$3"
  local retries="${4:-1}"

  TOTAL_CHECKS=$((TOTAL_CHECKS + 1))
  echo "[$TOTAL_CHECKS] Checking: $name"
  echo "    Endpoint: $endpoint"

  for i in $(seq 1 $retries); do
    HTTP_CODE=$(curl -s -o /tmp/health-response.txt -w "%{http_code}" \
      --max-time $TIMEOUT \
      "$URL$endpoint" 2>&1 || echo "000")

    # Check if code matches expected
    if echo "$expected_codes" | grep -qw "$HTTP_CODE"; then
      echo -e "    ${GREEN}✅ PASSED${NC} (HTTP $HTTP_CODE)"

      # Show response if JSON
      if [[ -f /tmp/health-response.txt ]] && command -v jq &> /dev/null; then
        if jq -e '.' /tmp/health-response.txt &> /dev/null; then
          echo "    Response:"
          cat /tmp/health-response.txt | jq '.' | sed 's/^/    /'
        fi
      fi

      return 0
    fi

    if [[ $i -lt $retries ]]; then
      echo -e "    ${YELLOW}⚠️  Retry $i/$retries${NC} (HTTP $HTTP_CODE), waiting ${RETRY_DELAY}s..."
      sleep $RETRY_DELAY
    fi
  done

  echo -e "    ${RED}❌ FAILED${NC} (HTTP $HTTP_CODE after $retries attempts)"
  FAILED_CHECKS=$((FAILED_CHECKS + 1))
  return 1
}

# 1. Basic Health Check
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
check_endpoint \
  "Basic Health" \
  "/api/health" \
  "200" \
  $MAX_RETRIES

# 2. Database Health Check
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
check_endpoint \
  "Database Health" \
  "/api/health/db" \
  "200" \
  $MAX_RETRIES

# 3. Admin Jobs Endpoint (should require auth)
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
check_endpoint \
  "Admin Jobs Auth Check" \
  "/api/admin/jobs" \
  "401 403" \
  1

# 4. Jobs Endpoint (should require auth or 404)
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
check_endpoint \
  "Jobs Endpoint" \
  "/api/jobs/test-id" \
  "401 403 404" \
  1

# 5. Cron Health (optional - may be protected)
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" --max-time $TIMEOUT "$URL/api/cron/health" 2>&1 || echo "000")
TOTAL_CHECKS=$((TOTAL_CHECKS + 1))
echo "[$TOTAL_CHECKS] Checking: Cron Health"
echo "    Endpoint: /api/cron/health"

if [[ "$HTTP_CODE" == "200" || "$HTTP_CODE" == "401" || "$HTTP_CODE" == "403" ]]; then
  echo -e "    ${GREEN}✅ PASSED${NC} (HTTP $HTTP_CODE - endpoint exists)"
elif [[ "$HTTP_CODE" == "404" ]]; then
  echo -e "    ${YELLOW}⚠️  OPTIONAL${NC} (HTTP $HTTP_CODE - endpoint not found)"
else
  echo -e "    ${YELLOW}⚠️  WARNING${NC} (HTTP $HTTP_CODE)"
fi

# Summary
echo ""
echo "=================================================="
echo "Summary"
echo "=================================================="
echo "Total Checks: $TOTAL_CHECKS"
echo "Passed: $((TOTAL_CHECKS - FAILED_CHECKS))"
echo "Failed: $FAILED_CHECKS"
echo ""

if [[ $FAILED_CHECKS -eq 0 ]]; then
  echo -e "${GREEN}🎉 All health checks passed!${NC}"
  exit 0
else
  echo -e "${RED}❌ $FAILED_CHECKS health check(s) failed${NC}"
  exit 1
fi
