// Quick test to verify forecasting features work locally
const { ForecastingService } = require('./lib/forecasting.ts');

// Test data similar to what would be uploaded
const testData = [
  {
    Channel: "Google Ads",
    Spend: 1000,
    Impressions: 50000,
    Clicks: 2500,
    Leads: 125,
    Conversions: 25,
    Date: "2024-08-01"
  },
  {
    Channel: "Google Ads", 
    Spend: 1200,
    Impressions: 55000,
    Clicks: 2750,
    Leads: 140,
    Conversions: 30,
    Date: "2024-08-15"
  },
  {
    Channel: "Facebook Ads",
    Spend: 800,
    Impressions: 40000,
    Clicks: 2000,
    Leads: 100,
    Conversions: 20,
    Date: "2024-08-01"
  },
  {
    Channel: "Facebook Ads",
    Spend: 900,
    Impressions: 45000,
    Clicks: 2250,
    Leads: 115,
    Conversions: 23,
    Date: "2024-08-15"
  }
];

try {
  console.log('Testing ForecastingService...');
  const service = new ForecastingService();
  const result = service.generateForecast(testData, 'b2b_saas');
  
  console.log('✅ Forecasting service working!');
  console.log('Trend projections:', result.trend_projections.length);
  console.log('Industry benchmarks:', result.industry_benchmarks.length);
  console.log('Insights:', result.insights.length);
  console.log('Strategic recommendations:', result.strategic_recommendations.length);
  
} catch (error) {
  console.error('❌ Forecasting service error:', error.message);
}