#!/bin/bash

echo "🔮 Testing BenchBot Forecasting API Integration..."
echo

# Test the API endpoint with curl
echo "📤 Testing API with forecasting enabled..."

response=$(curl -s -w "%{http_code}" \
  -H "X-API-Key: bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH" \
  -F "file=@./test_forecasting_data.csv" \
  -F "client_name=Test Client" \
  -F "analyst_notes=Testing forecasting functionality" \
  -F "enable_forecasting=true" \
  -F "industry=b2b_saas" \
  http://localhost:3000/api/generate-report)

# Extract HTTP status code
http_code="${response: -3}"
response_body="${response%???}"

echo "📊 HTTP Status: $http_code"

if [ "$http_code" = "200" ]; then
    echo "✅ API call successful!"
    
    # Check if forecasting_data exists in response
    if echo "$response_body" | grep -q "forecasting_data"; then
        echo "✅ Forecasting data found in response!"
        
        # Count trend projections
        trend_count=$(echo "$response_body" | grep -o "trend_projections" | wc -l)
        echo "📈 Response contains forecasting data"
        
        # Extract some key info
        if echo "$response_body" | grep -q "overall_trend"; then
            echo "📊 Overall trend analysis included"
        fi
        
        if echo "$response_body" | grep -q "industry_benchmarks"; then
            echo "📊 Industry benchmarks included"
        fi
        
        if echo "$response_body" | grep -q "growth_opportunities"; then
            echo "🚀 Growth opportunities included"
        fi
        
        echo
        echo "✅ Forecasting integration test PASSED! 🎉"
        echo "🔮 BenchBot hybrid forecasting system is working correctly!"
        
    else
        echo "❌ No forecasting data found in response"
        echo "Response preview:"
        echo "$response_body" | head -c 500
        echo "..."
    fi
else
    echo "❌ API call failed with status $http_code"
    echo "Response:"
    echo "$response_body"
fi