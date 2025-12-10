# BenchBot Testing Guide

This comprehensive guide covers all aspects of testing the BenchBot application, from setup to execution to monitoring.

## Table of Contents

1. [Overview](#overview)
2. [Quick Start](#quick-start)
3. [Environment Setup](#environment-setup)
4. [Test Suites](#test-suites)
5. [Running Tests](#running-tests)
6. [CI/CD Integration](#cicd-integration)
7. [Production Monitoring](#production-monitoring)
8. [Troubleshooting](#troubleshooting)
9. [Best Practices](#best-practices)

## Overview

BenchBot uses a multi-layered testing strategy:

- **Unit Tests**: Individual component and function testing
- **Integration Tests**: API endpoint and service integration testing
- **End-to-End Tests**: Complete user workflow testing
- **Production Tests**: Live production system monitoring
- **Security Tests**: Vulnerability scanning and security validation

## Quick Start

### Prerequisites

- Node.js 18+
- npm or yarn
- Git

### Rapid Setup

```bash
# 1. Validate your environment
./scripts/validate-environment.sh

# 2. Run all tests
./scripts/test-runner.sh all

# 3. Check results
open frontend/test-results/test-report.html
```

## Environment Setup

### 1. Environment Validation

Before running any tests, validate your environment:

```bash
./scripts/validate-environment.sh
```

This script checks:
- Required tools (Node.js, npm, Git)
- Project structure integrity
- Dependencies installation
- Environment variables
- Configuration files

### 2. Environment Variables

Create a `.env.test.local` file based on `.env.test`:

```bash
cp .env.test .env.test.local
```

**Required Variables:**
```bash
OPENAI_API_KEY=your_openai_api_key_here
```

**Optional Variables:**
```bash
RESEND_API_KEY=your_resend_api_key_here
AGENCY_EMAIL=your_email@example.com
PRODUCTION_BASE_URL=https://your-production-url.com
PRODUCTION_API_KEY=your_production_api_key
```

### 3. Dependencies

Install all dependencies:

```bash
cd frontend
npm ci
```

## Test Suites

### Unit Tests (`__tests__/unit/`)

**Purpose**: Test individual components and functions in isolation.

**Key Areas:**
- Email formatting functions
- Data processing and calculations
- Component rendering
- Utility functions
- Error handling

**Example:**
```bash
npm run test:unit
```

### Integration Tests (`__tests__/integration/`)

**Purpose**: Test API endpoints and service integration.

**Key Areas:**
- API request/response cycles
- External service integration (OpenAI, Resend)
- Authentication flows
- Error handling and fallbacks
- Database operations (if applicable)

**Example:**
```bash
npm run test:integration
```

### End-to-End Tests (`__tests__/e2e/`)

**Purpose**: Test complete user workflows and multi-step processes.

**Key Areas:**
- Complete report generation flow
- User input validation
- File upload and processing
- Email generation and sending
- Error recovery scenarios

**Example:**
```bash
npm run test:e2e
```

### Production Tests (`__tests__/production/`)

**Purpose**: Validate production system functionality and performance.

**Key Areas:**
- Production health checks
- Performance benchmarks
- Security validation
- Service availability
- Response time monitoring

**Example:**
```bash
npm run test:production
```

## Running Tests

### Using the Test Runner Script

The comprehensive test runner provides multiple options:

```bash
# Run all test suites
./scripts/test-runner.sh all

# Run specific test types
./scripts/test-runner.sh frontend
./scripts/test-runner.sh backend
./scripts/test-runner.sh integration
./scripts/test-runner.sh production

# Run with specific options
./scripts/test-runner.sh frontend --unit
./scripts/test-runner.sh production --url https://staging.example.com

# Generate reports only
./scripts/test-runner.sh report

# Clean test artifacts
./scripts/test-runner.sh clean
```

### Using npm Scripts

Direct npm command execution:

```bash
cd frontend

# Run all tests in watch mode
npm test

# Run specific test suites
npm run test:unit
npm run test:integration
npm run test:e2e
npm run test:production

# Run tests with coverage
npm run test:ci

# Run specific test files
npx jest __tests__/unit/email-formatting.test.ts

# Run tests matching a pattern
npx jest --testNamePattern="email"
```

### Using GitHub Actions

Tests run automatically on:
- Push to `main` or `develop` branches
- Pull request creation/updates
- Scheduled production health checks (every 4 hours)
- Manual workflow dispatch

## CI/CD Integration

### GitHub Actions Workflows

The project includes several automated workflows:

#### Main CI/CD Pipeline (`.github/workflows/ci.yml`)

**Triggers:**
- Push to main/develop
- Pull requests
- Scheduled runs (production health checks)
- Manual dispatch

**Jobs:**
- Frontend tests (unit, integration, e2e)
- Backend tests (if applicable)
- Build verification
- Security scanning
- Production health checks
- Deployment readiness check

#### Email Testing Workflow (`.github/workflows/test-email-formatting.yml`)

**Purpose**: Critical email functionality validation
**Triggers**: Changes to email-related files

### Required GitHub Secrets

Configure these secrets in your GitHub repository:

```
OPENAI_API_KEY=your_openai_api_key
RESEND_API_KEY=your_resend_api_key
PRODUCTION_BASE_URL=https://your-production-url.com
PRODUCTION_API_KEY=your_production_api_key
CODECOV_TOKEN=your_codecov_token (optional)
```

### Workflow Features

- **Path-based triggering**: Only run relevant tests when specific files change
- **Matrix builds**: Test across different environments
- **Artifact storage**: Test reports and coverage data preserved
- **Failure notifications**: Automatic issue creation for production failures
- **Security scanning**: Vulnerability detection and reporting
- **Coverage reporting**: Integration with Codecov

## Production Monitoring

### Health Monitor Script

Continuous production monitoring:

```bash
# Run single health check
./scripts/health-monitor.sh --once

# Run continuous monitoring (default 5-minute intervals)
./scripts/health-monitor.sh

# Run as background daemon
./scripts/health-monitor.sh --daemon

# Custom configuration
./scripts/health-monitor.sh --url https://my-app.com --interval 60 --max-failures 5

# Generate health report
./scripts/health-monitor.sh --report
```

### Monitoring Features

- **Health endpoint checks**: API availability validation
- **Performance monitoring**: Response time tracking
- **SSL certificate monitoring**: Expiration warnings
- **External service checks**: Dependency availability
- **Alert system**: Slack, Discord, email notifications
- **Historical logging**: Health check history
- **Web dashboard**: HTML reports with auto-refresh

### Alert Configuration

Set environment variables for alert notifications:

```bash
SLACK_WEBHOOK_URL=https://hooks.slack.com/...
DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/...
ALERT_EMAIL=alerts@example.com
```

## Troubleshooting

### Common Issues

#### Test Failures

**Environment Variables Missing:**
```bash
Error: OPENAI_API_KEY is not defined
```
**Solution:** Set up environment variables properly in `.env.test.local`

**Dependencies Issues:**
```bash
Cannot find module '@testing-library/react'
```
**Solution:** Run `npm ci` to install dependencies

**Port Conflicts:**
```bash
Error: listen EADDRINUSE: address already in use :::3000
```
**Solution:** Kill existing processes or use different ports

#### CI/CD Issues

**GitHub Actions Failing:**
1. Check the Actions tab in your GitHub repository
2. Review workflow logs for specific errors
3. Verify all required secrets are set
4. Check if dependencies need updating

**Test Coverage Issues:**
- Review coverage reports in `frontend/coverage/`
- Identify untested code paths
- Add tests for uncovered areas

### Debug Mode

Enable debug output:

```bash
# Enable verbose test output
DEBUG_TESTS=true npm run test:unit

# Enable Jest verbose mode
npx jest --verbose

# Save test artifacts for debugging
SAVE_TEST_ARTIFACTS=true npm run test:integration
```

### Log Analysis

Test logs are stored in:
- `frontend/test-results/` - Test execution results
- `logs/` - Health monitoring logs
- `frontend/coverage/` - Coverage reports

## Best Practices

### Writing Tests

1. **Follow the Testing Pyramid**
   - More unit tests (fast, isolated)
   - Fewer integration tests (slower, realistic)
   - Minimal E2E tests (slowest, complete workflows)

2. **Test Naming Conventions**
   ```typescript
   describe('EmailFormatter', () => {
     test('should format array insights correctly', () => {
       // Test implementation
     });
   });
   ```

3. **Use Descriptive Test Names**
   - Clearly describe what is being tested
   - Include expected behavior
   - Mention specific scenarios

4. **Test Both Success and Failure Cases**
   ```typescript
   test('should handle API success response', () => {
     // Success case
   });
   
   test('should handle API error response', () => {
     // Error case
   });
   ```

### Test Data Management

1. **Use Centralized Test Data**
   - Keep test data in `__tests__/helpers/test-data.ts`
   - Use realistic but anonymized data
   - Include edge cases and boundary conditions

2. **Mock External Services**
   ```typescript
   jest.mock('openai', () => ({
     OpenAI: jest.fn().mockImplementation(() => ({
       chat: {
         completions: {
           create: jest.fn().mockResolvedValue(mockResponse)
         }
       }
     }))
   }));
   ```

### CI/CD Best Practices

1. **Fast Feedback Loops**
   - Run unit tests first (fastest)
   - Parallel execution where possible
   - Early failure detection

2. **Artifact Management**
   - Store test reports and coverage
   - Preserve logs for debugging
   - Clean up old artifacts regularly

3. **Security Considerations**
   - Never commit API keys or secrets
   - Use environment variables for configuration
   - Regularly update dependencies

### Monitoring Best Practices

1. **Proactive Monitoring**
   - Set up health checks before issues occur
   - Monitor key metrics continuously
   - Set appropriate alert thresholds

2. **Comprehensive Coverage**
   - Monitor all critical endpoints
   - Check external dependencies
   - Track performance metrics

3. **Alert Management**
   - Avoid alert fatigue with proper thresholds
   - Use escalation policies
   - Include actionable information in alerts

## Maintenance and Updates

### Regular Tasks

1. **Weekly:**
   - Review test failure trends
   - Update test data if needed
   - Check coverage metrics

2. **Monthly:**
   - Update testing dependencies
   - Review and clean test logs
   - Evaluate test execution times

3. **Quarterly:**
   - Security dependency updates
   - Performance optimization review
   - Testing strategy evaluation

### Updating Tests

When adding new features:

1. Write tests first (TDD approach)
2. Include unit, integration, and E2E tests as appropriate
3. Update test data and mocks
4. Verify CI/CD pipeline still passes
5. Update documentation

### Version Control

- Keep test files alongside source code
- Include test updates in the same commit as feature changes
- Use descriptive commit messages for test changes
- Review test changes in pull requests

## Resources

### Documentation

- [Jest Documentation](https://jestjs.io/docs/getting-started)
- [Testing Library Documentation](https://testing-library.com/docs/)
- [GitHub Actions Documentation](https://docs.github.com/en/actions)

### Tools

- **Jest**: Test framework
- **Testing Library**: React component testing
- **MSW**: API mocking
- **GitHub Actions**: CI/CD automation
- **Codecov**: Coverage reporting

### Support

For questions or issues:

1. Check this documentation first
2. Review existing test examples
3. Check GitHub Actions logs
4. Review the troubleshooting section

Remember: Good testing practices lead to more reliable software and easier maintenance!