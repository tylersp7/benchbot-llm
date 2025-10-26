#!/bin/bash
#
# Train Initial Global Model
# Usage: ./scripts/train-global-model.sh

set -e

# Configuration
API_URL="${VERCEL_URL:-http://localhost:3000}"
ADMIN_TOKEN="${ADMIN_TOKEN:-}"

# Colors for output
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo "🤖 BenchBot Global Model Training Script"
echo "========================================"
echo ""

# Check if ADMIN_TOKEN is set
if [ -z "$ADMIN_TOKEN" ]; then
  echo -e "${RED}❌ Error: ADMIN_TOKEN environment variable not set${NC}"
  echo ""
  echo "Please set your Clerk admin token:"
  echo "  export ADMIN_TOKEN='your_clerk_session_token'"
  echo ""
  echo "To get your token:"
  echo "  1. Sign in to your BenchBot instance as an admin"
  echo "  2. Open browser DevTools (F12)"
  echo "  3. Go to Application/Storage > Cookies"
  echo "  4. Copy the value of '__session' cookie"
  echo ""
  exit 1
fi

echo "📍 API URL: $API_URL"
echo "🔑 Using admin token: ${ADMIN_TOKEN:0:20}..."
echo ""

# Prepare request payload
PAYLOAD=$(cat <<EOF
{
  "modelType": "statistical_ensemble",
  "metrics": ["spend", "impressions", "clicks", "leads", "conversions"],
  "minCampaignsPerOrg": 5,
  "minDataPoints": 14,
  "industryAggregation": true,
  "channelAggregation": true
}
EOF
)

echo "📦 Training configuration:"
echo "$PAYLOAD" | jq '.'
echo ""

echo "🚀 Starting global model training..."
echo ""

# Make API request
RESPONSE=$(curl -s -w "\n%{http_code}" \
  -X POST \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d "$PAYLOAD" \
  "$API_URL/api/admin/models/global/train")

# Extract HTTP status code (last line)
HTTP_CODE=$(echo "$RESPONSE" | tail -n1)
BODY=$(echo "$RESPONSE" | head -n-1)

echo "📡 Response (HTTP $HTTP_CODE):"
echo "$BODY" | jq '.' || echo "$BODY"
echo ""

# Check if successful
if [ "$HTTP_CODE" -eq 200 ]; then
  MODEL_ID=$(echo "$BODY" | jq -r '.modelId')
  echo -e "${GREEN}✅ Success! Global model trained successfully${NC}"
  echo "   Model ID: $MODEL_ID"
  echo ""
  echo "Next steps:"
  echo "  1. List models: curl -H 'Authorization: Bearer \$ADMIN_TOKEN' $API_URL/api/admin/models/global/list"
  echo "  2. Enable transfer learning: Set FORECAST_TRANSFER_LEARNING=true in production env"
  echo "  3. Test forecasting with campaigns that have <30 data points"
else
  echo -e "${RED}❌ Failed to train model (HTTP $HTTP_CODE)${NC}"
  exit 1
fi
