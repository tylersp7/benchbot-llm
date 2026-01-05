# BenchBot Testing Guide

This document provides comprehensive guidance for testing the BenchBot application, including setup instructions, test categories, and best practices.

## Table of Contents

- [Overview](#overview)
- [Quick Start](#quick-start)
- [Test Structure](#test-structure)
- [Test Categories](#test-categories)
- [Setup Instructions](#setup-instructions)
- [Running Tests](#running-tests)
- [CI/CD Integration](#cicd-integration)
- [Performance Testing](#performance-testing)
- [Production Monitoring](#production-monitoring)
- [Troubleshooting](#troubleshooting)
- [Best Practices](#best-practices)

## Overview

The BenchBot testing suite provides comprehensive coverage across multiple dimensions:

- **Unit Tests**: Individual functions and modules
- **Integration Tests**: API endpoints and service integration
- **End-to-End Tests**: Complete user workflows
- **Performance Tests**: Benchmarks and performance validation
- **Production Tests**: Health monitoring and smoke tests

## Quick Start

```bash
# Install dependencies
npm install

# Run all tests
npm run test:all

# Run specific test categories
npm run test:unit
npm run test:integration
npm run test:e2e
npm run test:production

# Run tests with coverage
npm run test:ci
```

## Test Structure

```
__tests__/
├── setup/                 # Test environment configurations
│   ├── unit.setup.js      # Unit test setup
│   ├── integration.setup.js # Integration test setup
│   ├── e2e.setup.js       # End-to-end test setup
│   ├── production.setup.js # Production test setup
│   └── components.setup.js # React component test setup
├── unit/                  # Unit tests
│   ├── logger.test.ts     # Logger system tests
│   ├── monitoring.test.ts # Monitoring system tests
│   └── email-utilities.test.ts # Email utility tests
├── integration/           # Integration tests
│   ├── send-email.test.ts # Email API integration
│   └── api-endpoints.test.ts # All API endpoint tests
├── e2e/                   # End-to-end tests
│   └── user-workflows.test.ts # Complete user journeys
├── production/            # Production tests
│   ├── smoke/             # Quick smoke tests
│   └── health/            # Health monitoring tests
├── performance/           # Performance benchmarks
│   └── benchmarks.test.ts # Performance validation
└── utils/                 # Test utilities
    └── test-helpers.ts    # Shared test utilities
```

## Test Categories

### Unit Tests

Test individual functions and modules in isolation.

**Scope:**

- Logger functionality and formatting
- Monitoring system components
- Email formatting functions
- PDF generation logic
- Data validation and NaN handling

**Configuration:** Uses `jest.config.comprehensive.js` with Node.js environment.

**Key Features:**

- Mocked external dependencies
- Fast execution
- High code coverage requirements
- Edge case testing

### Integration Tests

Test API endpoints and service integration with mocked external services.

**Scope:**

- Complete email sending flow
- PDF generation with various inputs
- Error handling and recovery
- External API integration (mocked)

**Configuration:** Uses integration test setup with nock for HTTP mocking. Certain database-backed
integration tests (e.g., performance pack coverage, job ledger, and org settings) require `TEST_DATABASE_URL` to point to a
Postgres instance with the project migrations applied. When the variable is not present those
tests are skipped.

**Key Features:**

- Realistic API responses
- Performance thresholds
- Error scenario testing
- Data integrity validation

### End-to-End Tests

Test complete user workflows from start to finish.

**Scope:**

- CSV upload to email delivery
- User interface interactions
- Full system integration
- Real-world scenarios

**Configuration:** Extended timeout (60 seconds) with comprehensive mocking.

**Key Features:**

- Complete workflow validation
- Performance monitoring
- User experience testing
- Cross-browser compatibility

### Production Tests

Monitor production system health and performance.

**Scope:**

- API availability and response times
- System health validation
- Service dependency checks
- Performance regression detection

**Configuration:** Optimized for speed with minimal overhead.

**Key Features:**

- Real production endpoints
- Automated health monitoring
- Performance benchmarks
- Alert generation

## Setup Instructions

### Local Development Setup

1. **Install Dependencies**

   ```bash
   npm install
   ```

2. **Environment Variables**

   ```bash
   # Create .env.test.local for test environment
   OPENAI_API_KEY=test-openai-key
   RESEND_API_KEY=re_test_resend_key
   AGENCY_EMAIL=test@agency.com
   DIAGNOSTICS_TOKEN=test-diagnostics-token
   LOG_LEVEL=ERROR
   ```

3. **Database/Services Setup**
   - Tests use mocked external services
   - No real API keys required for most tests
   - Production tests require actual endpoints

### Production Testing Setup

1. **Environment Configuration**

   ```bash
   # Production test environment
   TEST_BASE_URL=https://your-production-url.com
   DIAGNOSTICS_TOKEN=your-production-diagnostics-token
   NODE_ENV=production
   ```

2. **CI/CD Secrets**
   - `PRODUCTION_URL`: Production application URL
   - `DIAGNOSTICS_TOKEN`: Token for diagnostics endpoint access

## Running Tests

### Individual Test Categories

```bash
# Unit tests only
npm run test:unit

# Integration tests only
npm run test:integration

# End-to-end tests only
npm run test:e2e

# Performance tests only
npm run test:performance

# Production smoke tests
npm run test:smoke

# Production health checks
npm run test:health
```

### Coverage Reports

```bash
# Generate coverage report
npm run test:ci

# View coverage in browser
open coverage/lcov-report/index.html
```

### Watch Mode

```bash
# Watch mode for development
npm test

# Watch specific test files
npx jest __tests__/unit/logger.test.ts --watch
```

### Debugging Tests

```bash
# Run tests with debugging
node --inspect-brk node_modules/.bin/jest --runInBand

# Debug specific test
npx jest __tests__/unit/logger.test.ts --runInBand --no-cache
```

## CI/CD Integration

### GitHub Actions

The project includes a comprehensive GitHub Actions workflow (`.github/workflows/test.yml`) that:

- Runs tests on multiple Node.js versions
- Executes all test categories in parallel
- Generates coverage reports
- Performs security audits
- Monitors production health
- Creates alerts for failures

### Workflow Structure

1. **Unit Tests** → Run on Node.js 18.x and 20.x
2. **Integration Tests** → Require unit tests to pass
3. **E2E Tests** → Run after integration tests
4. **Performance Tests** → Run in parallel with E2E
5. **Production Health** → Run on main branch and scheduled
6. **Security Tests** → Run independently
7. **Code Quality** → Linting, formatting, TypeScript

### Artifacts

Test results are uploaded as artifacts:

- Test reports (JUnit XML)
- Coverage reports (lcov)
- Performance metrics
- Production health status

## Performance Testing

### Benchmarks

Performance tests validate:

- API response times
- Memory usage stability
- Concurrent request handling
- Resource cleanup efficiency
- PDF generation performance

### Thresholds

```javascript
performanceThresholds = {
  healthCheck: 2000, // 2 seconds max
  emailSending: 15000, // 15 seconds max
  pdfGeneration: 10000, // 10 seconds max
  memoryUsage: 200 * 1024 * 1024, // 200MB max
  concurrentRequests: 30000, // 30 seconds max
};
```

### Running Performance Tests

```bash
# Enable garbage collection for memory tests
NODE_OPTIONS=--expose-gc npm run test:performance

# Run with production URL
TEST_BASE_URL=https://production-url.com npm run test:performance
```

## Production Monitoring

### Health Checks

Production monitoring includes:

- API endpoint availability
- Response time validation
- Memory usage monitoring
- Service dependency status
- Error rate tracking

### Automated Monitoring

```bash
# Daily health checks (via cron)
npm run test:health

# Smoke tests for deployment validation
npm run test:smoke
```

### Alerting

The CI/CD pipeline automatically creates GitHub issues for:

- Production health check failures
- Performance regression detection
- Security vulnerability discoveries
- Critical test failures

## Troubleshooting

### Common Issues

1. **Test Timeouts**

   ```bash
   # Increase timeout for specific tests
   jest --testTimeout=30000

   # Check for async operations not properly awaited
   ```

2. **Memory Issues**

   ```bash
   # Enable garbage collection
   NODE_OPTIONS=--expose-gc npm test

   # Monitor memory usage
   npm run test:unit -- --logHeapUsage
   ```

3. **Mock Issues**

   ```bash
   # Clear mocks between tests
   jest.clearAllMocks()

   # Reset modules
   jest.resetModules()
   ```

4. **Network Issues**

   ```bash
   # Check nock interceptors
   console.log(nock.pendingMocks())

   # Verify mock setup
   nock.recorder.rec()
   ```

### Debug Commands

```bash
# Verbose test output
npm test -- --verbose

# Run single test file
npx jest __tests__/unit/logger.test.ts

# Debug with Node.js inspector
node --inspect-brk node_modules/.bin/jest --runInBand

# Generate test report
npm run test:ci -- --reporters=default --reporters=jest-html-reporters
```

### Environment Issues

1. **Check Node.js version**: `node --version` (requires 18.x or higher)
2. **Verify dependencies**: `npm ls` (check for missing packages)
3. **Clear cache**: `npm run test -- --clearCache`
4. **Check environment variables**: Ensure test environment variables are set

## Best Practices

### Writing Tests

1. **Test Structure**

   ```javascript
   describe("Feature Name", () => {
     beforeEach(() => {
       // Setup
     });

     test("should do specific thing", async () => {
       // Arrange
       // Act
       // Assert
     });
   });
   ```

2. **Async Testing**

   ```javascript
   // Always use async/await
   test("async operation", async () => {
     const result = await asyncOperation();
     expect(result).toBeDefined();
   });
   ```

3. **Mock Management**
   ```javascript
   // Clear mocks in afterEach
   afterEach(() => {
     jest.clearAllMocks();
   });
   ```

### Performance Considerations

1. **Parallel Execution**: Use Jest's parallel execution (default)
2. **Mock External Services**: Always mock HTTP calls and external APIs
3. **Resource Cleanup**: Properly clean up resources in test teardown
4. **Timeout Management**: Set appropriate timeouts for different test types

### Coverage Goals

- **Unit Tests**: 80%+ coverage
- **Integration Tests**: 75%+ coverage
- **Critical Components**: 90%+ coverage (logger, monitoring, email)
- **Overall Project**: 70%+ coverage

### Accessibility Testing (WCAG 2.1 AA)

The project includes comprehensive accessibility tests for WCAG 2.1 AA compliance:

**Test Files:**

- `__tests__/accessibility/messaging-a11y.test.tsx` - Sales/marketing component accessibility
- `__tests__/accessibility/simplified-components-a11y.test.tsx` - Simplified dashboard components
- `__tests__/accessibility/color-contrast-validation.test.tsx` - Color contrast compliance

**Running Accessibility Tests:**

```bash
npm test -- --testPathPattern="accessibility" --no-watch
```

**Coverage Areas:**

1. **ARIA Attributes**: `role`, `aria-expanded`, `aria-describedby`, `aria-hidden`, `aria-labelledby`
2. **Keyboard Navigation**: Focus management, Escape key handlers, Tab order
3. **Screen Reader Support**: sr-only text, text alternatives for visual indicators
4. **Color Contrast**: 4.5:1 for normal text, 3:1 for large text and UI components
5. **Semantic Structure**: Proper heading hierarchy, landmark regions

**Key Components Tested:**

- `GlossaryTooltip` - ARIA tooltip pattern with keyboard support
- `TrendArrow` - Screen reader descriptions for trend indicators
- `SimpleNarrative` - Decorative icons hidden from assistive tech
- `SalesFAQ` - Accordion pattern with proper semantics

### Security Testing

1. **Input Validation**: Test malformed and malicious inputs
2. **Authentication**: Verify access control
3. **Data Sanitization**: Check for XSS and injection vulnerabilities
4. **Dependency Security**: Regular audit scans

## Continuous Improvement

### Metrics to Monitor

1. **Test Performance**: Execution time trends
2. **Coverage**: Code coverage over time
3. **Flakiness**: Test stability and failure rates
4. **Production Health**: System performance metrics

### Regular Maintenance

1. **Update Dependencies**: Keep test dependencies current
2. **Review Test Performance**: Optimize slow tests
3. **Coverage Analysis**: Identify gaps in test coverage
4. **Mock Updates**: Keep mocks synchronized with real APIs

### Test Documentation

1. **Test Purpose**: Document what each test validates
2. **Setup Requirements**: Document any special setup needs
3. **Known Issues**: Document and track test limitations
4. **Performance Baselines**: Maintain performance expectation documentation

---

For additional help or questions about testing, please refer to the team documentation or create an issue in the project repository.
