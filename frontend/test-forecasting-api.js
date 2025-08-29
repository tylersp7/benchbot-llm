const FormData = require("form-data");
const fs = require("fs");
const fetch = require("node-fetch");

async function testForecastingAPI() {
  console.log("🔮 Testing BenchBot Forecasting API Integration...\n");

  try {
    // Create form data
    const formData = new FormData();
    formData.append("file", fs.createReadStream("./test_forecasting_data.csv"));
    formData.append("client_name", "Test Client");
    formData.append("analyst_notes", "Testing forecasting functionality");
    formData.append("enable_forecasting", "true");
    formData.append("industry", "b2b_saas");

    console.log("📤 Sending request to API with forecasting enabled...");

    const response = await fetch("http://localhost:3000/api/generate-report", {
      method: "POST",
      body: formData,
      headers: {
        "X-API-Key": "bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH", // Test API key from previous session
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const result = await response.json();

    console.log("✅ API Response received successfully!");
    console.log(
      `📊 Report generated for: ${result.report?.client_name || "Unknown"}`
    );

    // Test forecasting data
    if (result.report?.forecasting_data) {
      const forecasting = result.report.forecasting_data;
      console.log("\n🔮 Forecasting Results:");
      console.log(
        `   📈 Trend Projections: ${forecasting.trend_projections?.length || 0}`
      );
      console.log(
        `   📊 Industry Benchmarks: ${forecasting.industry_benchmarks?.length || 0}`
      );
      console.log(
        `   💡 Strategic Insights: ${forecasting.forecast_insights?.length || 0}`
      );
      console.log(
        `   🚀 Growth Opportunities: ${forecasting.growth_opportunities?.length || 0}`
      );
      console.log(
        `   ⚠️ Danger Zones: ${forecasting.danger_zones?.length || 0}`
      );
      console.log(
        `   📊 Overall Trend: ${forecasting.overall_trend || "unknown"}`
      );

      // Sample projection details
      if (
        forecasting.trend_projections &&
        forecasting.trend_projections.length > 0
      ) {
        console.log("\n📈 Sample Trend Projection:");
        const sample = forecasting.trend_projections[0];
        console.log(`   • Metric: ${sample.metric_name}`);
        console.log(`   • Period: ${sample.period}`);
        console.log(`   • Trend: ${sample.trend_direction}`);
        console.log(
          `   • Confidence: ${(sample.confidence * 100).toFixed(1)}%`
        );
        console.log(
          `   • Growth Rate: ${sample.growth_rate?.toFixed(1) || "N/A"}%`
        );
      }

      // Sample benchmark details
      if (
        forecasting.industry_benchmarks &&
        forecasting.industry_benchmarks.length > 0
      ) {
        console.log("\n📊 Sample Industry Benchmark:");
        const sample = forecasting.industry_benchmarks[0];
        console.log(`   • Metric: ${sample.metric_name}`);
        console.log(`   • Industry: ${sample.industry}`);
        console.log(`   • Performance: ${sample.performance_assessment}`);
        console.log(
          `   • Percentile: ${sample.percentile?.toFixed(0) || "N/A"}th`
        );
        console.log(
          `   • Current Value: ${sample.current_value?.toFixed(4) || "N/A"}`
        );
      }

      console.log("\n✅ Forecasting integration test PASSED! 🎉");
    } else {
      console.log("\n❌ No forecasting data found in response");
      console.log("Response structure:", Object.keys(result.report || {}));
    }
  } catch (error) {
    console.error("\n❌ Forecasting API test FAILED:");
    console.error(error.message);
    if (error.response) {
      console.error("Response:", await error.response.text());
    }
  }
}

testForecastingAPI();
