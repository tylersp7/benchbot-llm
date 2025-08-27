# BenchBot Test Suite

## Overview

This comprehensive test suite ensures the reliability and quality of the BenchBot application. It consists of multiple layers of testing to catch issues before they reach production users.

## Test Structure

```
__tests__/
├── unit/                    # Unit tests for individual functions
│   ├── email-formatting.test.ts    # Email formatting functions
│   └── data-processing.test.ts     # Data processing and KPI calculations
├── integration/             # Integration tests for API endpoints
│   ├── api-endpoints.test.ts       # API request/response testing
│   └── email-flow.test.ts         # Complete email generation flow
├── e2e/                    # End-to-end user flow tests
│   └── user-flow.test.ts          # Complete user journeys
├── production/             # Production environment tests
│   ├── smoke.test.ts              # Production smoke tests
│   └── health.test.ts             # Health check monitoring
└── helpers/                # Test utilities and fixtures
    └── test-data.ts              # Centralized test data
```

## Test Categories

### 🔧 Unit Tests
- **Purpose**: Test individual functions in isolation
- **Focus**: Email formatting, data processing, calculations
- **Environment**: Jest with jsdom
- **Run time**: Fast (< 30 seconds)

#### Key Test Cases:
- Email formatting functions (formatInsights, formatRecommendations)
- HTML sanitization and XSS prevention
- KPI calculations and derived metrics
- Data validation and error handling
- Edge cases and boundary conditions

### 🔗 Integration Tests
- **Purpose**: Test API endpoints and service integration
- **Focus**: Request/response flow, external service mocking
- **Environment**: Jest with Node.js
- **Run time**: Medium (1-2 minutes)

#### Key Test Cases:
- API endpoint functionality
- Authentication and authorization
- External service integration (OpenAI, Resend)
- Error handling and fallback behavior
- Concurrent request handling

### 🌐 End-to-End Tests
- **Purpose**: Test complete user workflows
- **Focus**: Multi-step user journeys
- **Environment**: Jest with Node.js
- **Run time**: Longer (2-5 minutes)

#### Key Test Cases:
- Complete report generation and email flow
- User input validation and error feedback
- Performance under realistic conditions
- Error recovery scenarios
- Cross-feature integration

### 🚀 Production Tests
- **Purpose**: Validate production environment
- **Focus**: Real-world functionality and performance
- **Environment**: Production URLs
- **Run time**: Variable (30 seconds - 5 minutes)

#### Key Test Cases:
- Smoke tests for core functionality
- Health checks and monitoring
- Performance benchmarks
- Security validation
- Service availability

## Running Tests

### Local Development
```bash
# Run all tests
npm test

# Run specific test suites
npm run test:unit          # Unit tests only
npm run test:integration   # Integration tests only
npm run test:e2e          # End-to-end tests only
npm run test:production   # Production tests only

# Run with coverage
npm run test:ci

# Run specific test files
npx jest __tests__/unit/email-formatting.test.ts
```

### CI/CD Pipeline
Tests are automatically run in GitHub Actions on:
- Push to main/develop branches
- Pull request creation/updates
- Scheduled production health checks (every 4 hours)

### Production Testing
```bash
# Set production environment
export NODE_ENV=production
export TEST_ENVIRONMENT=production
export PRODUCTION_BASE_URL=https://benchbot.vercel.app
export PRODUCTION_API_KEY=your_api_key

# Run production tests
npm run test:production
```

## Test Data and Fixtures

The test suite uses centralized test data in `helpers/test-data.ts`:

- **Standard CSV Data**: Typical marketing metrics
- **Edge Cases**: Zero values, extreme values, malformed data
- **Security Tests**: XSS attempts, injection attacks
- **Performance Tests**: Large datasets, concurrent requests

## Critical Test Scenarios

### Email Formatting (Prevents Production Email Issues)
- Tests both array and string input formats
- Validates HTML structure and sanitization
- Prevents duplicate headers (the exact issue you experienced)
- Ensures proper markdown conversion

### Data Processing
- Validates KPI calculations (CTR, CVR, CPL, CPA, CPC, CPM)
- Handles division by zero safely
- Processes various data formats correctly
- Manages missing or invalid data gracefully

### API Integration
- Tests complete request/response flow
- Validates authentication and authorization
- Mocks external services (OpenAI, Resend)
- Tests error handling and fallback behavior

### Production Health
- Verifies core functionality in production
- Monitors service availability and performance
- Validates security measures
- Checks external service integration

## Test Configuration

### Jest Configuration
- **Coverage threshold**: 70% (branches, functions, lines, statements)
- **Test timeout**: 30-60 seconds depending on test type
- **Multiple projects**: Separate configurations for different test types
- **Reporters**: Console, HTML, JUnit XML

### GitHub Actions
- **Triggers**: Push, PR, scheduled runs
- **Environment**: Ubuntu latest with Node.js 18
- **Secrets**: OpenAI API key, Resend API key, production credentials
- **Artifacts**: Test reports, coverage data

## Debugging Failed Tests

### Unit Test Failures
1. Check if functions are properly exported/imported
2. Verify test data matches expected formats
3. Look for changes in function signatures or behavior

### Integration Test Failures
1. Verify environment variables are set correctly
2. Check external service mocks are properly configured
3. Ensure API routes haven't changed

### Production Test Failures
1. Verify production environment is accessible
2. Check if external services are experiencing issues
3. Validate API keys and credentials
4. Check for deployment or configuration changes

### Common Issues
- **TimeoutError**: Increase test timeout or check for infinite loops
- **Network issues**: Verify mocks are properly configured
- **Environment variables**: Check `.env.local` and CI secrets
- **Import errors**: Verify file paths and module exports

## Adding New Tests

### 1. Unit Tests
```typescript
// __tests__/unit/new-feature.test.ts
import { newFunction } from '../../path/to/function';

describe('New Feature', () => {
  test('should handle normal case', () => {
    const result = newFunction('input');
    expect(result).toBe('expected');
  });
  
  test('should handle edge cases', () => {
    // Test edge cases, error conditions, etc.
  });
});
```

### 2. Integration Tests
```typescript
// __tests__/integration/new-endpoint.test.ts
import { createMocks } from 'node-mocks-http';
import handler from '../../pages/api/new-endpoint';

describe('/api/new-endpoint', () => {
  test('should handle valid requests', async () => {
    const { req, res } = createMocks({
      method: 'POST',
      body: { /* test data */ }
    });
    
    await handler(req, res);
    
    expect(res._getStatusCode()).toBe(200);
  });
});
```

### 3. Test Data
Add new test fixtures to `helpers/test-data.ts`:
```typescript
export const NEW_TEST_DATA = {
  // Add structured test data here
};
```

## Monitoring and Alerts

### GitHub Actions Integration
- **Success**: Commits receive success comments with test results
- **Failure**: Issues are automatically created for production failures
- **Coverage**: Coverage reports are uploaded to artifacts
- **Performance**: Response time monitoring and alerting

### Production Monitoring
- **Health checks**: Every 4 hours via GitHub Actions
- **Smoke tests**: After every production deployment
- **Performance**: Response time and error rate monitoring
- **Alerts**: Automatic issue creation for critical failures

## Best Practices

### Writing Tests
1. **Test behavior, not implementation**
2. **Use descriptive test names**
3. **Test both success and failure cases**
4. **Keep tests independent and isolated**
5. **Use realistic test data**

### Maintaining Tests
1. **Update tests when features change**
2. **Remove obsolete tests promptly**
3. **Keep test data current and relevant**
4. **Monitor test performance and reliability**
5. **Document complex test scenarios**

### Security Testing
1. **Test input sanitization**
2. **Validate authentication/authorization**
3. **Test for common vulnerabilities (XSS, injection)**
4. **Use realistic attack scenarios**
5. **Verify error messages don't leak sensitive data**

## Troubleshooting

### Environment Issues
- Verify all required environment variables are set
- Check Node.js and npm versions match requirements
- Ensure all dependencies are installed (`npm ci`)

### Network/Service Issues
- Check if external services (OpenAI, Resend) are accessible
- Verify API keys and credentials are valid
- Check for rate limiting or quota issues

### Test Data Issues
- Ensure test data matches current API expectations
- Verify date formats and ranges are realistic
- Check for changes in data validation rules

## Contributing

When adding new features:
1. **Write tests first** (TDD approach recommended)
2. **Include unit, integration, and E2E tests** as appropriate
3. **Update test data** if new formats are introduced
4. **Test edge cases and error conditions**
5. **Update this documentation** if test structure changes

For questions or issues with the test suite, check:
1. This README for common issues
2. GitHub Actions logs for CI/CD failures
3. Test output for specific error messages
4. Production monitoring for real-world issues