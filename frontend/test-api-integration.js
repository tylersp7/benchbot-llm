/**
 * Test the API integration locally
 * This simulates uploading the CSV and getting a report
 */
const FormData = require('form-data');
const fs = require('fs');
const fetch = require('node-fetch');
const path = require('path');

async function testAPIIntegration() {
    try {
        console.log("🧪 [API TEST] Testing local API integration...");
        
        // Check if test CSV file exists
        const csvPath = path.join(__dirname, '..', 'test_forecasting_data_fixed.csv');
        
        if (!fs.existsSync(csvPath)) {
            console.error("❌ Test CSV file not found at:", csvPath);
            return;
        }
        
        console.log("✅ Found test CSV file at:", csvPath);
        
        // Read CSV content to verify
        const csvContent = fs.readFileSync(csvPath, 'utf8');
        console.log("📄 CSV content preview:", csvContent.split('\n').slice(0, 3).join('\n'));
        
        // Create form data
        const formData = new FormData();
        formData.append('file', fs.createReadStream(csvPath));
        formData.append('client_name', 'Test Client Local');
        formData.append('enable_forecasting', 'true');
        formData.append('industry', 'b2b_saas');
        formData.append('analyst_notes', 'Testing download button logging');
        
        console.log("📡 Making API request to localhost:3000...");
        
        // Make API request
        const response = await fetch('http://localhost:3000/api/generate-report', {
            method: 'POST',
            body: formData,
            headers: {
                'x-api-key': 'bb_cSzqQNWwmxbIA1X1EhFxpkNqRagRsiqH'
            }
        });
        
        const result = await response.text();
        
        console.log("📊 API Response Status:", response.status);
        console.log("📊 API Response Headers:", Object.fromEntries(response.headers.entries()));
        
        if (response.ok) {
            try {
                const data = JSON.parse(result);
                console.log("✅ API Success! Report generated:");
                console.log("- Client:", data.report?.client_name);
                console.log("- Has High Level:", !!data.report?.high_level);
                console.log("- Has Forecasting:", !!data.report?.forecasting_data);
                console.log("- Raw Data Length:", data.rawData?.length);
                
                // This would be the data that our download components receive
                console.log("📋 [DOWNLOAD TEST] This is the data our components would receive:");
                console.log("🔴 [PDFGenerator] Would receive report:", {
                    hasClientName: !!data.report?.client_name,
                    hasHighLevel: !!data.report?.high_level,
                    hasForecastingData: !!data.report?.forecasting_data
                });
                console.log("🔴 [CSVExporter] Would receive rawData:", {
                    hasRawData: !!data.rawData,
                    length: data.rawData?.length
                });
                
            } catch (parseError) {
                console.log("⚠️ Response not JSON, raw content:", result.substring(0, 200));
            }
        } else {
            console.log("❌ API Error Response:", result.substring(0, 500));
        }
        
    } catch (error) {
        console.error("❌ [API TEST] Error:", error.message);
    }
}

// Run the test
testAPIIntegration();