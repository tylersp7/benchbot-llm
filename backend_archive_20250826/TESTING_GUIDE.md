# BenchBot Comprehensive Testing Guide

This guide provides complete documentation for the BenchBot testing suite, including setup, execution, and maintenance of all test types.

## Table of Contents

1. [Test Architecture Overview](#test-architecture-overview)
2. [Quick Start](#quick-start)
3. [Test Categories](#test-categories)
4. [Running Tests](#running-tests)
5. [Writing Tests](#writing-tests)
6. [CI/CD Integration](#cicd-integration)
7. [Performance Testing](#performance-testing)
8. [Production Validation](#production-validation)
9. [Troubleshooting](#troubleshooting)

## Test Architecture Overview

The BenchBot testing suite follows a comprehensive pyramid approach:

```
           E2E Tests (Few)
         /               \
    Integration Tests (Some)
   /                        \
Unit Tests (Many)    Performance Tests
```

### Test Categories

- **Unit Tests**: Test individual functions and components in isolation
- **Integration Tests**: Test component interactions and API endpoints  
- **End-to-End Tests**: Test complete user workflows
- **Performance Tests**: Test system performance and load handling
- **Production Tests**: Validate production environment health

### Technology Stack

- **Backend**: pytest, pytest-asyncio, pytest-cov, pytest-benchmark
- **Frontend**: Jest, React Testing Library, @testing-library/jest-dom
- **Performance**: Locust, memory-profiler, pytest-benchmark
- **CI/CD**: GitHub Actions with parallel execution

## Quick Start

### Backend Testing Setup

```bash
# Navigate to backend directory
cd backend_archive_20250826

# Install test dependencies
pip install -r requirements-test.txt

# Run all tests
pytest

# Run specific test categories
pytest tests/unit/          # Unit tests only
pytest tests/integration/   # Integration tests only
pytest tests/e2e/          # End-to-end tests only
pytest tests/performance/   # Performance tests only
pytest tests/production/    # Production tests only
```

### Frontend Testing Setup

```bash
# Navigate to frontend directory
cd frontend

# Install dependencies
npm install

# Run all frontend tests
npm test

# Run tests with coverage
npm test -- --coverage

# Run specific test suites
npm test -- __tests__/unit/
npm test -- __tests__/integration/
```

### Environment Setup

```bash
# Set required environment variables for testing
export BENCHBOT_DRY_RUN=true
export ENVIRONMENT=test
export LOG_LEVEL=WARNING
export OPENAI_API_KEY=sk-test-key  # For production tests only
```

## Test Categories

### 1. Unit Tests (`tests/unit/`)

Test individual functions and components in isolation with mocked dependencies.

#### Key Test Files:
- `test_forecasting.py` - Forecasting algorithm tests
- `test_schema.py` - Pydantic schema validation tests  
- `test_pdf_generation.py` - PDF generation and formatting tests
- `test_monitoring.py` - Monitoring and logging tests
- `test_format_validation.py` - Data formatting and validation tests

#### Running Unit Tests:
```bash
# Run all unit tests with coverage
pytest tests/unit/ --cov=. --cov-report=html

# Run specific unit test file
pytest tests/unit/test_forecasting.py -v

# Run unit tests with specific markers
pytest -m "unit and forecasting"
pytest -m "unit and not slow"
```

### 2. Integration Tests (`tests/integration/`)

Test component interactions, API endpoints, and data flow between services.

#### Key Features:
- FastAPI TestClient for endpoint testing
- Real CSV processing workflows
- Cache and service integration
- Error handling validation

#### Running Integration Tests:
```bash
# Run all integration tests
pytest tests/integration/ -v

# Run API endpoint tests only
pytest tests/integration/test_api_endpoints.py
```

### 3. End-to-End Tests (`tests/e2e/`)

Test complete user workflows from CSV upload to report generation.

#### Test Scenarios:
- Complete CSV → JSON workflow
- Complete CSV → PDF workflow
- Forecasting report generation
- Multi-channel campaign analysis
- Error recovery workflows

#### Running E2E Tests:
```bash
# Run all E2E tests
pytest tests/e2e/ -v

# Run with longer timeout for complex workflows
pytest tests/e2e/ --timeout=300
```

### 4. Performance Tests (`tests/performance/`)

Test system performance, load handling, and resource usage.

#### Key Metrics:
- Response time percentiles (P50, P95, P99)
- Memory usage and leak detection
- Concurrent request handling
- Throughput (requests per second)

#### Running Performance Tests:
```bash
# Run performance tests
pytest tests/performance/ -m performance

# Run with benchmarks
pytest tests/performance/ --benchmark-only

# Run load tests (slower)
pytest tests/performance/ -m "performance and not slow"
```

### 5. Production Tests (`tests/production/`)

Validate production environment health and compliance.

#### Running Production Tests:
```bash
# Production tests (requires production environment)
ENVIRONMENT=production pytest tests/production/ -m production

# Production smoke tests only
pytest tests/production/ -m "production and not slow"
```

## Running Tests

### Test Execution Commands

#### All Tests
```bash
# Run complete test suite
pytest

# Run with coverage and HTML report
pytest --cov=. --cov-report=html --cov-report=term

# Run with performance profiling
pytest --profile
```

#### Filtered Test Execution
```bash
# By markers
pytest -m unit                    # Unit tests only
pytest -m "integration or e2e"    # Integration and E2E tests
pytest -m "not slow"              # Exclude slow tests
pytest -m "forecasting"           # Forecasting-related tests only

# By test patterns
pytest -k "test_forecast"         # Tests with 'forecast' in name
pytest -k "test_api and not slow" # API tests excluding slow ones

# By directory
pytest tests/unit/test_forecasting.py::TestForecastingService::test_generate_trend_projections
```

#### Parallel Execution
```bash
# Run tests in parallel (faster execution)
pytest -n auto                   # Auto-detect CPU cores
pytest -n 4                      # Use 4 workers
pytest tests/unit/ -n auto       # Parallel unit tests only
```

#### Output Formatting
```bash
# Verbose output with test details
pytest -v

# Quiet output (failures only)
pytest -q

# Show test durations
pytest --durations=10

# Generate HTML report
pytest --html=test-report.html --self-contained-html
```

### Test Configuration

#### pytest.ini Configuration
Located at `/backend_archive_20250826/pytest.ini`:

```ini
[tool:pytest]
minversion = 6.0
addopts = -ra --strict-markers --cov=. --cov-report=term-missing
testpaths = tests
markers =
    unit: Unit tests
    integration: Integration tests
    e2e: End-to-end tests
    performance: Performance tests
    production: Production tests
    slow: Slow running tests
```

#### Coverage Configuration
```bash
# Set coverage thresholds
pytest --cov=. --cov-fail-under=80

# Generate coverage reports
pytest --cov=. --cov-report=html    # HTML report in htmlcov/
pytest --cov=. --cov-report=xml     # XML for CI systems
pytest --cov=. --cov-report=term    # Terminal output
```

## Writing Tests

### Test Structure Guidelines

#### 1. Test Organization
```python
class TestComponentName:
    """Test specific component functionality."""
    
    def test_basic_functionality(self):
        """Test basic component behavior."""
        # Arrange
        input_data = create_test_data()
        
        # Act
        result = component_function(input_data)
        
        # Assert
        assert result is not None
        assert result.property == expected_value
    
    def test_edge_cases(self):
        """Test component edge cases."""
        pass
    
    def test_error_handling(self):
        """Test error conditions."""
        with pytest.raises(ExpectedException):
            component_function(invalid_input)
```

#### 2. Fixtures and Test Data
```python
@pytest.fixture
def sample_data():
    """Provide consistent test data."""
    return {
        'client_name': 'Test Client',
        'metrics': [1000, 1500, 2000]
    }

@pytest.fixture(scope="session")
def expensive_setup():
    """Session-scoped fixture for expensive setup."""
    return setup_complex_test_environment()
```

#### 3. Mocking External Dependencies
```python
@patch('module.external_service')
def test_with_mocked_service(mock_service):
    """Test with mocked external service.""" 
    mock_service.return_value = "mocked_response"
    
    result = function_using_service()
    
    assert result == "mocked_response"
    mock_service.assert_called_once()
```

### Test Naming Conventions

#### Test Method Names
- `test_[function]_[scenario]` - Clear description of what's being tested
- `test_[function]_success` - Happy path tests
- `test_[function]_failure` - Error condition tests
- `test_[function]_edge_case` - Boundary condition tests

#### Test File Names
- `test_[module].py` - Unit tests for specific module
- `test_[feature]_integration.py` - Integration tests for feature
- `test_[workflow]_e2e.py` - End-to-end workflow tests

### Performance Test Guidelines

#### Benchmarking
```python
@pytest.mark.benchmark
def test_function_performance(benchmark):
    """Benchmark function performance."""
    result = benchmark(expensive_function, test_data)
    assert result is not None

@pytest.mark.performance
def test_response_time():
    """Test response time requirements.""" 
    start_time = time.time()
    
    result = function_under_test()
    
    duration = time.time() - start_time
    assert duration < 2.0  # Must complete within 2 seconds
```

#### Memory Testing
```python
def test_memory_usage():
    """Test memory usage stays within limits."""
    import psutil
    import os
    
    process = psutil.Process(os.getpid())
    initial_memory = process.memory_info().rss / 1024 / 1024  # MB
    
    # Execute operation
    result = memory_intensive_operation()
    
    final_memory = process.memory_info().rss / 1024 / 1024
    memory_increase = final_memory - initial_memory
    
    assert memory_increase < 100  # Less than 100MB increase
```

## CI/CD Integration

### GitHub Actions Workflow

The test suite runs automatically on:
- **Push to main/develop**: Full test suite
- **Pull requests**: Full test suite 
- **Daily schedule**: Complete validation including slow tests
- **Manual dispatch**: On-demand comprehensive testing

### Workflow Jobs

1. **Unit Tests** (Python 3.9, 3.10, 3.11)
   - Fast execution (< 15 minutes)
   - Coverage reporting
   - Multiple Python version validation

2. **Integration Tests**
   - API endpoint validation
   - Service integration testing
   - Dependency interaction testing

3. **End-to-End Tests** 
   - Complete workflow validation
   - User journey testing
   - Cross-component integration

4. **Performance Tests**
   - Response time validation
   - Load testing
   - Memory usage validation

5. **Security and Quality**
   - Static analysis (mypy, black, flake8)
   - Security vulnerability scanning
   - Code coverage validation

6. **Production Smoke Tests** (main branch only)
   - Production environment validation
   - Real OpenAI API connectivity
   - Production configuration checks

### Local CI Simulation

```bash
# Simulate CI environment locally
export BENCHBOT_DRY_RUN=true
export ENVIRONMENT=test
export LOG_LEVEL=WARNING

# Run full CI test suite
pytest --cov=. --cov-report=xml --cov-report=html -v --tb=short --durations=10

# Run quality checks
black --check .
isort --check-only .
flake8 . --max-line-length=120
mypy . --ignore-missing-imports
```

## Performance Testing

### Locust Load Testing

Generate Locust configuration:
```bash
pytest tests/performance/test_load_testing.py::test_generate_locust_config
```

Run Locust load testing:
```bash
# Install Locust
pip install locust

# Run load test (generated locustfile.py)
locust -f test_outputs/locustfile.py --host=http://localhost:8000

# Web interface: http://localhost:8089
# Configure: 100 users, 10 spawn rate, 5 minute duration
```

### Performance Benchmarks

Current performance baselines:
- **Health check P95**: < 100ms
- **Report generation P95**: < 10 seconds
- **PDF generation P95**: < 15 seconds
- **Forecasting P95**: < 20 seconds
- **Memory limit**: < 512MB per request

### Memory Profiling

```bash
# Install memory profiler
pip install memory-profiler

# Profile memory usage
python -m memory_profiler test_script.py

# Line-by-line memory profiling
@pytest.mark.performance
def test_memory_profile():
    """Profile memory usage line by line."""
    # Use @profile decorator for detailed analysis
```

## Production Validation

### Production Test Environment

```bash
# Set production environment
export ENVIRONMENT=production
export BENCHBOT_DRY_RUN=false
export OPENAI_API_KEY=your_production_key

# Run production validation
pytest tests/production/ -m production
```

### Health Check Validation

```bash
# Test production health endpoint
curl -X GET "https://your-api-domain.com/health"

# Validate response time
curl -w "@curl-format.txt" -o /dev/null -s "https://your-api-domain.com/health"
```

### Production Monitoring

Monitor key production metrics:
- Response times (P50, P95, P99)
- Error rates (< 5%)
- Memory usage (< 1GB)
- CPU usage (< 80%)
- Cache hit rates (> 70%)

## Troubleshooting

### Common Issues

#### 1. Test Environment Setup
```bash
# Problem: ImportError for test modules
# Solution: Ensure PYTHONPATH includes project root
export PYTHONPATH="${PYTHONPATH}:$(pwd)"

# Problem: Missing test dependencies  
# Solution: Install test requirements
pip install -r requirements-test.txt
```

#### 2. Font Issues in PDF Tests
```bash
# Problem: PDF tests fail due to missing fonts
# Solution: Ensure font files exist
ls fonts/DejaVuSans*.ttf

# Alternative: Skip font-dependent tests
pytest -m "not pdf"
```

#### 3. OpenAI API Tests
```bash
# Problem: OpenAI API tests fail
# Solution: Use dry run mode for testing
export BENCHBOT_DRY_RUN=true

# For production tests: Set valid API key
export OPENAI_API_KEY=your_api_key
```

#### 4. Performance Test Failures
```bash
# Problem: Performance tests fail on slower systems
# Solution: Adjust performance baselines in conftest.py

@pytest.fixture
def performance_baseline():
    return {
        "api_response_time_p95": 5.0,  # Increase from 2.0
        "pdf_generation_time_p95": 10.0,  # Increase from 5.0
    }
```

#### 5. Frontend Test Issues
```bash
# Problem: Jest tests fail with module resolution
# Solution: Check jest.config.js moduleNameMapper

# Problem: React component tests fail
# Solution: Ensure proper test environment setup
npm install --save-dev @testing-library/react @testing-library/jest-dom
```

### Debug Mode

```bash
# Run tests with debug output
pytest -v -s tests/unit/test_forecasting.py

# Run single test with full output
pytest tests/unit/test_forecasting.py::TestForecastingService::test_generate_trend_projections -v -s

# Debug with pdb
pytest --pdb tests/unit/test_forecasting.py

# Debug on first failure
pytest --pdb-trace tests/integration/
```

### Log Analysis

```bash
# View test logs
pytest tests/ --log-cli-level=DEBUG

# Capture logs in files
pytest tests/ --log-file=test-logs.txt

# Filter logs by component
pytest tests/ --log-cli-format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
```

## Test Data Management

### Sample Data Generation

Test data is generated using factories in `conftest.py`:

```python
# Use sample CSV data
def test_with_sample_data(sample_csv_data):
    """Test using generated sample data."""
    assert len(sample_csv_data) > 0
    assert 'Spend' in sample_csv_data.columns

# Use sample KPIs
def test_with_sample_kpis(sample_kpis):
    """Test using sample KPI data."""
    k_cur, k_prev = sample_kpis
    assert k_cur['Spend'] > 0
```

### Test Data Factories

```python
# Create anomaly data for edge case testing
def test_with_anomalies(test_data_factory):
    """Test with anomalous data."""
    anomaly_data = test_data_factory.create_csv_with_anomalies()
    # Process anomaly data
```

## Coverage Requirements

### Coverage Targets
- **Unit Tests**: > 90% line coverage
- **Integration Tests**: > 80% feature coverage
- **Critical Paths**: 100% coverage (payment, security)

### Coverage Commands
```bash
# Generate coverage report
pytest --cov=. --cov-report=html --cov-report=term

# Check coverage thresholds
pytest --cov=. --cov-fail-under=80

# Coverage by component
pytest --cov=benchbot_forecasting --cov-report=term
pytest --cov=benchbot_api --cov-report=term
```

### Exclude from Coverage
```python
# pragma: no cover for defensive code
def error_handler():
    try:
        risky_operation()
    except Exception:  # pragma: no cover
        # Defensive error handling
        pass
```

## Continuous Integration

### GitHub Actions Integration

Tests run automatically on:
- Push to main/develop branches
- Pull request creation/updates  
- Daily schedule (full test suite)
- Manual workflow dispatch

### CI Performance Optimization

- **Parallel execution**: Tests run across multiple jobs
- **Dependency caching**: pip and npm caches for faster builds
- **Test result caching**: Avoid re-running unchanged tests
- **Artifact storage**: Test results and coverage reports

### CI Failure Investigation

```bash
# Download CI artifacts locally
gh run download [run-id]

# View test results
open test-results-unit.xml
open htmlcov/index.html

# Check test timing
grep "duration" test-results-*.xml
```

## Advanced Testing

### Property-Based Testing with Hypothesis

```python
from hypothesis import given, strategies as st

@given(st.lists(st.floats(min_value=1, max_value=1000), min_size=10))
def test_forecasting_properties(data):
    """Test forecasting properties with random data.""" 
    predictor = MovingAveragePredictor()
    result = predictor.calculate_trend(data)
    
    # Properties that should always hold
    assert result["strength"] >= 0
    assert result["confidence"] in ["low", "medium", "high"]
```

### Mutation Testing

```bash
# Install mutation testing
pip install mutmut

# Run mutation tests
mutmut run --paths-to-mutate=benchbot_forecasting.py

# View results
mutmut results
mutmut show [mutation-id]
```

### Security Testing

```bash
# Install security testing tools
pip install bandit safety

# Run security scans
bandit -r . -f json -o security-report.json
safety check --json --output security-vulnerabilities.json

# Include in CI pipeline
pytest tests/ --security-scan
```

## Best Practices

### Test Design Principles

1. **Arrange-Act-Assert**: Clear test structure
2. **Single Responsibility**: One test per behavior
3. **Descriptive Names**: Clear test intent
4. **Isolation**: Tests don't depend on each other
5. **Deterministic**: Tests produce consistent results

### Performance Test Guidelines

1. **Establish Baselines**: Define acceptable performance limits
2. **Monitor Trends**: Track performance over time
3. **Test Under Load**: Validate concurrent usage scenarios
4. **Resource Monitoring**: Track memory and CPU usage
5. **Realistic Data**: Use production-like datasets

### Maintenance

```bash
# Update test dependencies annually
pip-compile requirements-test.in

# Clean up test artifacts
rm -rf htmlcov/ test-results/ __pycache__/

# Validate test health
pytest --collect-only  # Check test discovery
pytest --markers        # List available markers
```

### Test Documentation

- Document complex test scenarios
- Explain performance baseline reasoning
- Provide troubleshooting guides for common failures
- Maintain test data generation documentation

## Integration with Development Workflow

### Pre-commit Testing

```bash
# Run fast tests before commit
pytest tests/unit/ -x --tb=line

# Run linting and formatting
black .
isort .
flake8 .
```

### Development Test Cycle

1. **Write failing test** (TDD approach)
2. **Implement feature** to make test pass
3. **Run full test suite** to ensure no regressions
4. **Update documentation** and test coverage
5. **Commit changes** with test results

### Release Testing

```bash
# Pre-release validation
pytest tests/production/ -m "not slow"
pytest tests/performance/ --benchmark-only

# Performance regression check
pytest tests/performance/ --benchmark-compare=baseline.json
```

This comprehensive testing suite ensures BenchBot maintains high quality, performance, and reliability across all components and deployment environments.