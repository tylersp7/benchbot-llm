# BenchBot Testing Guide

This document provides comprehensive information about BenchBot's testing infrastructure, covering unit tests, integration tests, end-to-end tests, and performance benchmarks for both backend and frontend components.

## Overview

BenchBot uses a multi-layered testing approach to ensure reliability, performance, and maintainability:

- **Unit Tests**: Test individual functions and components in isolation
- **Integration Tests**: Test interactions between components and services
- **End-to-End Tests**: Test complete user workflows
- **Performance Tests**: Benchmark critical operations and identify bottlenecks
- **Production Tests**: Validate production environment health

## Test Structure

### Backend Testing (`/backend/tests/`)

```
tests/
├── unit/                    # Unit tests for individual components
│   ├── test_forecasting.py     # Forecasting algorithms
│   ├── test_benchmarks.py      # Industry benchmark calculations
│   ├── test_schema.py          # Pydantic model validation
│   ├── test_logging.py         # Logging system
│   ├── test_monitoring.py      # Monitoring system
│   └── test_diagnostics.py     # Diagnostics system
├── integration/             # Integration tests
│   ├── test_api_endpoints.py   # API endpoint testing
│   ├── test_forecasting_integration.py  # Full forecasting pipeline
│   ├── test_pdf_generation.py  # PDF generation with forecasting
│   └── test_monitoring_integration.py   # Monitoring system integration
├── performance/             # Performance benchmarks
│   ├── test_forecasting_performance.py  # Forecasting speed tests
│   ├── test_api_performance.py         # API response time tests
│   └── test_memory_usage.py            # Memory usage benchmarks
├── production/              # Production environment tests
│   ├── test_health_checks.py          # Health endpoint validation
│   ├── test_monitoring_production.py   # Production monitoring tests
│   └── test_load_scenarios.py         # Load testing scenarios
└── fixtures/                # Test data and fixtures
    ├── sample_csv_data.py      # Sample CSV data for testing
    ├── expected_forecasts.py   # Expected forecast results
    └── test_config.py          # Test configuration
```

### Frontend Testing (`/frontend/__tests__/`)

```
__tests__/
├── unit/                    # React component unit tests
│   ├── components/             # Component tests
│   ├── pages/                  # Page tests
│   ├── lib/                    # Utility function tests
│   └── utils/                  # Helper function tests
├── integration/             # Integration tests
│   ├── api-routes.test.ts      # API route testing
│   ├── auth-flow.test.ts       # Authentication flow
│   └── report-generation.test.ts  # Report generation flow
├── e2e/                     # End-to-end tests
│   ├── upload-flow.test.ts     # Complete upload workflow
│   ├── report-viewing.test.ts  # Report viewing and interaction
│   └── payment-flow.test.ts    # Stripe payment integration
├── performance/             # Frontend performance tests
│   ├── page-load.test.ts       # Page load performance
│   ├── component-render.test.ts # Component rendering speed
│   └── bundle-size.test.ts     # Bundle size validation
├── production/              # Production validation tests
│   ├── deployment.test.ts      # Deployment validation
│   ├── seo.test.ts            # SEO and accessibility
│   └── security.test.ts       # Security header validation
└── setup/                   # Test configuration
    ├── jest.setup.js          # Jest configuration
    ├── test-utils.tsx         # Testing utilities
    └── mock-data.ts           # Mock data for tests
```

## Running Tests

### Backend Tests

#### Prerequisites
```bash
cd backend
pip install -r requirements.txt
```

#### Run All Tests
```bash
# Run entire test suite
pytest

# Run with coverage report
pytest --cov=. --cov-report=html --cov-report=term

# Run with verbose output
pytest -v
```

#### Run Specific Test Categories
```bash
# Unit tests only
pytest tests/unit/ -v

# Integration tests only
pytest tests/integration/ -v

# Performance benchmarks
pytest tests/performance/ --benchmark-only

# Production tests (requires production environment)
pytest tests/production/ -v
```

#### Run Specific Test Files
```bash
# Test forecasting functionality
pytest tests/unit/test_forecasting.py -v

# Test API endpoints
pytest tests/integration/test_api_endpoints.py -v

# Test with specific markers
pytest -m "forecasting" -v
pytest -m "slow" -v
pytest -m "integration" -v
```

### Frontend Tests

#### Prerequisites
```bash
cd frontend
npm install
```

#### Run All Tests
```bash
# Run all tests
npm test

# Run with coverage
npm run test:coverage

# Run in watch mode
npm run test:watch
```

#### Run Specific Test Categories
```bash
# Unit tests only
npm run test:unit

# Integration tests only
npm run test:integration

# End-to-end tests
npm run test:e2e

# Performance tests
npm run test:performance

# Production tests
npm run test:production
```

#### Test Configuration Files
- `jest.config.js` - Main Jest configuration
- `jest.config.comprehensive.js` - Comprehensive testing setup
- `jest.config.production.js` - Production testing configuration

## Test Examples

### Unit Test Example (Backend)

```python
# tests/unit/test_forecasting.py
import pytest
from unittest.mock import Mock, patch
import pandas as pd
from benchbot_forecasting import ForecastingService, MovingAveragePredictor

class TestForecastingService:
    @pytest.fixture
    def sample_data(self):
        return pd.DataFrame({
            'Date': pd.date_range('2024-01-01', periods=30),
            'CTR': [0.02 + 0.001 * i for i in range(30)],
            'Conversions': [100 + 5 * i for i in range(30)]
        })
    
    @pytest.fixture
    def forecasting_service(self):
        return ForecastingService()
    
    def test_moving_average_prediction(self, forecasting_service, sample_data):
        """Test moving average forecasting algorithm."""
        predictor = MovingAveragePredictor(window_size=7)
        forecast = predictor.predict(sample_data['CTR'].values, periods=7)
        
        assert len(forecast) == 7
        assert all(isinstance(x, float) for x in forecast)
        assert forecast[0] > 0  # Should predict positive values
    
    @pytest.mark.forecasting
    def test_trend_projections_generation(self, forecasting_service, sample_data):
        """Test generation of trend projections."""
        projections = forecasting_service.generate_trend_projections(
            sample_data, 
            periods=['7_day', '14_day', '30_day']
        )
        
        assert len(projections) == 3
        for projection in projections:
            assert projection.metric_name in ['CTR', 'Conversions']
            assert projection.confidence > 0
            assert len(projection.projected_values) > 0
    
    @pytest.mark.benchmark
    def test_forecasting_performance(self, benchmark, forecasting_service, sample_data):
        """Benchmark forecasting performance."""
        result = benchmark(
            forecasting_service.generate_trend_projections,
            sample_data,
            ['7_day', '14_day']
        )
        assert len(result) == 2
```

### Integration Test Example (Backend)

```python
# tests/integration/test_forecasting_integration.py
import pytest
from fastapi.testclient import TestClient
import pandas as pd
from benchbot_api import app
from benchbot_logging import logger

client = TestClient(app)

class TestForecastingIntegration:
    @pytest.fixture
    def sample_csv_data(self):
        return {
            'Channel': ['Google Ads', 'Facebook', 'Email'],
            'Spend': [1000, 800, 200],
            'Impressions': [50000, 40000, 10000],
            'Clicks': [1000, 800, 300],
            'Conversions': [50, 32, 15]
        }
    
    @pytest.mark.integration
    def test_full_forecasting_pipeline(self, sample_csv_data):
        """Test complete forecasting pipeline through API."""
        # Test health endpoint first
        response = client.get("/health")
        assert response.status_code == 200
        
        # Test forecasting endpoint
        response = client.post(
            "/api/generate-report",
            json={
                "csv_data": sample_csv_data,
                "enable_forecasting": True,
                "forecast_periods": ["7_day", "14_day"],
                "industry": "b2b_saas"
            }
        )
        
        assert response.status_code == 200
        result = response.json()
        
        # Validate response structure
        assert "forecasting_data" in result
        assert "trend_projections" in result["forecasting_data"]
        assert "industry_benchmarks" in result["forecasting_data"]
        
        # Validate forecasting data
        forecasts = result["forecasting_data"]["trend_projections"]
        assert len(forecasts) > 0
        
        for forecast in forecasts:
            assert "metric_name" in forecast
            assert "projected_values" in forecast
            assert "confidence" in forecast
            assert forecast["confidence"] > 0
    
    @pytest.mark.integration
    def test_monitoring_integration_with_forecasting(self, sample_csv_data):
        """Test monitoring system integration during forecasting."""
        # Enable monitoring
        response = client.post("/api/monitoring/start")
        assert response.status_code == 200
        
        # Generate report with forecasting
        response = client.post(
            "/api/generate-report",
            json={
                "csv_data": sample_csv_data,
                "enable_forecasting": True,
                "forecast_periods": ["7_day"]
            }
        )
        assert response.status_code == 200
        
        # Check monitoring data
        response = client.get("/api/monitoring/status")
        assert response.status_code == 200
        
        metrics = response.json()
        assert "forecasting_operations" in metrics["operation_counts"]
        assert metrics["operation_counts"]["forecasting_operations"] > 0
```

### Unit Test Example (Frontend)

```typescript
// __tests__/unit/components/ReportCard.test.tsx
import React from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { ReportCard } from '@/components/ReportCard'
import { mockReportData, mockForecastingData } from '../setup/mock-data'

describe('ReportCard Component', () => {
  const defaultProps = {
    reportData: mockReportData,
    onDownload: jest.fn(),
    onShare: jest.fn()
  }

  beforeEach(() => {
    jest.clearAllMocks()
  })

  test('renders report summary correctly', () => {
    render(<ReportCard {...defaultProps} />)
    
    expect(screen.getByText('Business Summary')).toBeInTheDocument()
    expect(screen.getByText(/Total Spend:/)).toBeInTheDocument()
    expect(screen.getByText(/Total Conversions:/)).toBeInTheDocument()
  })

  test('displays forecasting data when available', () => {
    const propsWithForecasting = {
      ...defaultProps,
      reportData: {
        ...mockReportData,
        forecasting_data: mockForecastingData
      }
    }
    
    render(<ReportCard {...propsWithForecasting} />)
    
    expect(screen.getByText('Forecasting Insights')).toBeInTheDocument()
    expect(screen.getByText(/7-day projection/)).toBeInTheDocument()
  })

  test('handles download action correctly', async () => {
    render(<ReportCard {...defaultProps} />)
    
    const downloadButton = screen.getByText('Download PDF')
    fireEvent.click(downloadButton)
    
    await waitFor(() => {
      expect(defaultProps.onDownload).toHaveBeenCalledTimes(1)
    })
  })

  test('handles error states gracefully', () => {
    const propsWithError = {
      ...defaultProps,
      reportData: null,
      error: 'Failed to load report data'
    }
    
    render(<ReportCard {...propsWithError} />)
    
    expect(screen.getByText(/Failed to load report data/)).toBeInTheDocument()
    expect(screen.getByText('Retry')).toBeInTheDocument()
  })
})
```

### End-to-End Test Example (Frontend)

```typescript
// __tests__/e2e/upload-flow.test.ts
import { test, expect, Page } from '@playwright/test'

test.describe('Report Upload and Generation Flow', () => {
  let page: Page

  test.beforeEach(async ({ page: testPage }) => {
    page = testPage
    await page.goto('/')
  })

  test('complete upload and report generation workflow', async () => {
    // Navigate to upload page
    await page.click('text=Upload Report')
    await expect(page).toHaveURL('/upload')

    // Upload CSV file
    const fileChooser = page.locator('input[type="file"]')
    await fileChooser.setInputFiles('./tests/fixtures/sample_report.csv')

    // Wait for file processing
    await expect(page.locator('text=File uploaded successfully')).toBeVisible()

    // Configure report settings
    await page.selectOption('select[name="industry"]', 'b2b_saas')
    await page.check('input[name="enableForecasting"]')
    await page.check('input[name="includeBenchmarks"]')

    // Generate report
    await page.click('button:text("Generate Report")')

    // Wait for processing
    await expect(page.locator('text=Generating report...')).toBeVisible()
    
    // Wait for completion (may take up to 30 seconds)
    await expect(page.locator('text=Report generated successfully')).toBeVisible({
      timeout: 30000
    })

    // Verify report content
    await expect(page.locator('text=Business Summary')).toBeVisible()
    await expect(page.locator('text=Forecasting Insights')).toBeVisible()
    await expect(page.locator('text=Industry Benchmarks')).toBeVisible()

    // Test PDF download
    const downloadPromise = page.waitForDownload()
    await page.click('button:text("Download PDF")')
    const download = await downloadPromise
    
    expect(download.suggestedFilename()).toMatch(/.*\.pdf$/)
  })

  test('handles invalid CSV files gracefully', async () => {
    await page.goto('/upload')

    // Upload invalid file
    const fileChooser = page.locator('input[type="file"]')
    await fileChooser.setInputFiles('./tests/fixtures/invalid_report.csv')

    // Verify error handling
    await expect(page.locator('text=Invalid CSV format')).toBeVisible()
    await expect(page.locator('text=Please check your file')).toBeVisible()

    // Verify generate button is disabled
    const generateButton = page.locator('button:text("Generate Report")')
    await expect(generateButton).toBeDisabled()
  })
})
```

## Performance Testing

### Backend Performance Tests

```python
# tests/performance/test_forecasting_performance.py
import pytest
import time
import pandas as pd
from memory_profiler import profile
from benchbot_forecasting import ForecastingService

class TestForecastingPerformance:
    @pytest.fixture
    def large_dataset(self):
        """Generate large dataset for performance testing."""
        return pd.DataFrame({
            'Date': pd.date_range('2020-01-01', periods=1000),
            'CTR': [0.02 + 0.001 * (i % 100) for i in range(1000)],
            'Conversions': [100 + 5 * (i % 50) for i in range(1000)],
            'Spend': [1000 + 100 * (i % 25) for i in range(1000)]
        })
    
    @pytest.mark.benchmark
    def test_forecasting_speed_benchmark(self, benchmark, large_dataset):
        """Benchmark forecasting algorithm speed."""
        service = ForecastingService()
        
        result = benchmark(
            service.generate_trend_projections,
            large_dataset,
            ['7_day', '14_day', '30_day']
        )
        
        # Verify results
        assert len(result) == 9  # 3 metrics × 3 periods
        
        # Performance assertions
        assert benchmark.stats['mean'] < 2.0  # Should complete in < 2 seconds
    
    @profile
    def test_memory_usage(self, large_dataset):
        """Test memory usage during forecasting."""
        service = ForecastingService()
        
        # This will be profiled by memory_profiler
        projections = service.generate_trend_projections(
            large_dataset,
            ['7_day', '14_day', '30_day']
        )
        
        assert len(projections) > 0
    
    @pytest.mark.slow
    def test_concurrent_forecasting(self, large_dataset):
        """Test performance under concurrent load."""
        import concurrent.futures
        
        service = ForecastingService()
        
        def generate_forecast():
            return service.generate_trend_projections(
                large_dataset.sample(100),  # Use smaller sample for concurrent test
                ['7_day']
            )
        
        start_time = time.time()
        
        # Run 10 concurrent forecasting operations
        with concurrent.futures.ThreadPoolExecutor(max_workers=10) as executor:
            futures = [executor.submit(generate_forecast) for _ in range(10)]
            results = [future.result() for future in futures]
        
        duration = time.time() - start_time
        
        # All operations should complete
        assert len(results) == 10
        assert all(len(result) > 0 for result in results)
        
        # Should complete within reasonable time
        assert duration < 10  # 10 seconds for 10 concurrent operations
```

### Frontend Performance Tests

```typescript
// __tests__/performance/component-render.test.ts
import React from 'react'
import { render, cleanup } from '@testing-library/react'
import { performance } from 'perf_hooks'
import { ReportCard } from '@/components/ReportCard'
import { largeMockReportData } from '../setup/mock-data'

describe('Component Rendering Performance', () => {
  afterEach(cleanup)

  test('ReportCard renders large dataset within performance budget', () => {
    const startTime = performance.now()
    
    render(<ReportCard reportData={largeMockReportData} />)
    
    const endTime = performance.now()
    const renderTime = endTime - startTime
    
    // Should render within 100ms
    expect(renderTime).toBeLessThan(100)
  })

  test('Multiple ReportCard instances render efficiently', () => {
    const startTime = performance.now()
    
    // Render 10 ReportCard instances
    for (let i = 0; i < 10; i++) {
      render(<ReportCard reportData={largeMockReportData} key={i} />)
      cleanup()
    }
    
    const endTime = performance.now()
    const totalTime = endTime - startTime
    
    // Should render all 10 within 500ms
    expect(totalTime).toBeLessThan(500)
  })
})
```

## Test Configuration

### Backend Test Configuration

```python
# tests/conftest.py
import pytest
import os
from fastapi.testclient import TestClient
from unittest.mock import Mock, patch
from benchbot_api import app
from benchbot_logging import logger

# Configure test environment
os.environ['LOG_LEVEL'] = 'WARNING'  # Reduce noise in tests
os.environ['OPENAI_API_KEY'] = 'test_key'

@pytest.fixture(scope='session')
def test_client():
    """Create test client for API testing."""
    return TestClient(app)

@pytest.fixture
def mock_openai():
    """Mock OpenAI API calls for testing."""
    with patch('openai.ChatCompletion.create') as mock:
        mock.return_value = Mock(
            choices=[Mock(message=Mock(content='Test AI response'))]
        )
        yield mock

@pytest.fixture(autouse=True)
def setup_test_logging():
    """Configure logging for tests."""
    logger.set_context({'test': True})
    yield
    logger.clear_context()

# Test markers
def pytest_configure(config):
    config.addinivalue_line("markers", "forecasting: mark test as forecasting-related")
    config.addinivalue_line("markers", "slow: mark test as slow running")
    config.addinivalue_line("markers", "integration: mark test as integration test")
    config.addinivalue_line("markers", "benchmark: mark test as performance benchmark")
```

### Frontend Test Configuration

```typescript
// __tests__/setup/jest.setup.ts
import '@testing-library/jest-dom'
import { TextEncoder, TextDecoder } from 'util'

// Mock global objects
global.TextEncoder = TextEncoder
global.TextDecoder = TextDecoder

// Mock Next.js router
jest.mock('next/router', () => ({
  useRouter() {
    return {
      route: '/',
      pathname: '/',
      query: {},
      asPath: '/',
      push: jest.fn(),
      replace: jest.fn(),
    }
  },
}))

// Mock Clerk authentication
jest.mock('@clerk/nextjs', () => ({
  useUser: () => ({
    isLoaded: true,
    user: {
      id: 'test-user-id',
      firstName: 'Test',
      lastName: 'User',
      emailAddresses: [{ emailAddress: 'test@example.com' }]
    }
  }),
  SignInButton: ({ children }: { children: React.ReactNode }) => children,
  SignUpButton: ({ children }: { children: React.ReactNode }) => children,
  UserButton: () => <div>User Button</div>
}))

// Mock file upload
Object.defineProperty(window, 'File', {
  value: class File {
    name: string
    size: number
    type: string
    
    constructor(fileBits: any[], fileName: string, options: any = {}) {
      this.name = fileName
      this.size = fileBits.reduce((acc, bit) => acc + bit.length, 0)
      this.type = options.type || ''
    }
  }
})
```

## Continuous Integration

### GitHub Actions Workflow

```yaml
# .github/workflows/test.yml
name: Test Suite

on:
  push:
    branches: [ main, develop ]
  pull_request:
    branches: [ main ]

jobs:
  backend-tests:
    runs-on: ubuntu-latest
    
    steps:
    - uses: actions/checkout@v3
    
    - name: Set up Python
      uses: actions/setup-python@v4
      with:
        python-version: '3.9'
    
    - name: Install dependencies
      run: |
        cd backend
        pip install -r requirements.txt
    
    - name: Run unit tests
      run: |
        cd backend
        pytest tests/unit/ --cov=. --cov-report=xml
    
    - name: Run integration tests
      run: |
        cd backend
        pytest tests/integration/ -v
    
    - name: Upload coverage
      uses: codecov/codecov-action@v3
      with:
        file: ./backend/coverage.xml

  frontend-tests:
    runs-on: ubuntu-latest
    
    steps:
    - uses: actions/checkout@v3
    
    - name: Set up Node.js
      uses: actions/setup-node@v3
      with:
        node-version: '18'
    
    - name: Install dependencies
      run: |
        cd frontend
        npm ci
    
    - name: Run tests
      run: |
        cd frontend
        npm run test:coverage
    
    - name: Run E2E tests
      run: |
        cd frontend
        npx playwright install
        npm run test:e2e

  performance-tests:
    runs-on: ubuntu-latest
    if: github.event_name == 'push' && github.ref == 'refs/heads/main'
    
    steps:
    - uses: actions/checkout@v3
    
    - name: Set up Python
      uses: actions/setup-python@v4
      with:
        python-version: '3.9'
    
    - name: Install dependencies
      run: |
        cd backend
        pip install -r requirements.txt
    
    - name: Run performance benchmarks
      run: |
        cd backend
        pytest tests/performance/ --benchmark-json=benchmark.json
    
    - name: Store benchmark results
      uses: benchmark-action/github-action-benchmark@v1
      with:
        tool: 'pytest'
        output-file-path: backend/benchmark.json
```

## Test Data Management

### Sample Data Generation

```python
# tests/fixtures/sample_csv_data.py
import pandas as pd
from datetime import datetime, timedelta
import random

def generate_sample_marketing_data(days=30, channels=3):
    """Generate realistic marketing data for testing."""
    channels = ['Google Ads', 'Facebook', 'Email Marketing', 'LinkedIn', 'Twitter'][:channels]
    
    data = []
    base_date = datetime.now() - timedelta(days=days)
    
    for day in range(days):
        current_date = base_date + timedelta(days=day)
        
        for channel in channels:
            # Generate realistic metrics with trends
            trend_factor = 1 + (day / days) * 0.2  # 20% growth over period
            noise = random.uniform(0.8, 1.2)  # Random variation
            
            spend = random.randint(500, 2000) * trend_factor * noise
            impressions = int(spend * random.uniform(20, 50))
            clicks = int(impressions * random.uniform(0.01, 0.05))
            conversions = int(clicks * random.uniform(0.02, 0.1))
            
            data.append({
                'Date': current_date.strftime('%Y-%m-%d'),
                'Channel': channel,
                'Spend': round(spend, 2),
                'Impressions': impressions,
                'Clicks': clicks,
                'Conversions': conversions,
                'CTR': round(clicks / impressions, 4) if impressions > 0 else 0,
                'CVR': round(conversions / clicks, 4) if clicks > 0 else 0,
                'CPA': round(spend / conversions, 2) if conversions > 0 else 0
            })
    
    return pd.DataFrame(data)

# Expected forecast results for validation
EXPECTED_FORECAST_PATTERNS = {
    'increasing_trend': {
        'direction': 'up',
        'confidence_min': 0.7,
        'growth_rate_min': 0.05
    },
    'decreasing_trend': {
        'direction': 'down',
        'confidence_min': 0.7,
        'decline_rate_min': -0.05
    },
    'stable_trend': {
        'direction': 'stable',
        'confidence_min': 0.6,
        'variation_max': 0.1
    }
}
```

## Debugging Tests

### Common Debugging Techniques

1. **Run Single Test with Verbose Output**:
```bash
pytest tests/unit/test_forecasting.py::test_moving_average_prediction -v -s
```

2. **Use Debugging Breakpoints**:
```python
import pdb; pdb.set_trace()  # Add to test for debugging
```

3. **Capture Logs During Tests**:
```bash
pytest --log-cli-level=DEBUG -v
```

4. **Profile Test Performance**:
```bash
pytest --benchmark-only --benchmark-verbose
```

5. **Generate Coverage Reports**:
```bash
pytest --cov=. --cov-report=html
open htmlcov/index.html
```

This comprehensive testing infrastructure ensures BenchBot maintains high quality, performance, and reliability across all components and environments.