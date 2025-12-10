# BenchBot Automation Workflow Documentation

**Created**: August 29, 2025  
**Purpose**: Document the automated quality assurance and CI/CD workflow implementation

## Overview

BenchBot uses GitHub Actions for continuous integration and deployment, ensuring code quality, test coverage, and production reliability through automated workflows.

## GitHub Actions Workflows

### 1. Quality Checks Workflow (`/.github/workflows/quality-checks.yml`)

**Trigger**: Every push to main/develop branches and all pull requests

**Purpose**: Ensure code quality and documentation standards

**Steps**:
1. **Type Checking**: TypeScript compilation validation
2. **Linting**: ESLint code quality checks
3. **Testing**: Jest test suite execution
4. **Code Review**: Automated review with specialized agent
5. **Documentation Check**: Validates documentation updates with code changes

**Key Features**:
- Node.js 18 environment
- Cached dependencies for faster builds
- Pull request-specific code review
- Documentation sync validation

### 2. Comprehensive Test Suite (`/.github/workflows/test.yml`)

**Trigger**: Push, pull requests, and daily scheduled runs

**Purpose**: Multi-layer testing strategy ensuring system reliability

#### Test Jobs:

##### Unit Tests
- **Matrix**: Node.js 18.x and 20.x
- **Coverage**: >95% code coverage requirement
- **Artifacts**: Test results and coverage reports
- **Integration**: Codecov for coverage tracking

##### Integration Tests
- **Dependencies**: Requires unit tests to pass
- **Environment**: Mock API keys for testing
- **Focus**: API endpoints, data flow, and workflow integration. Includes tests for ingest and forecast workflows.

##### End-to-End Tests
- **Setup**: Full application build and startup using Playwright.
- **Validation**: Complete user workflows, including admin retry flow, job status polling, and artifact links.
- **Health Check**: Waits for application readiness.

##### Performance Tests
- **Benchmarks**: Memory and response time metrics
- **Environment**: Garbage collection enabled for memory tests
- **Baseline**: Performance regression detection

##### Scheduled Production Health Checks
- **Schedule**: Daily at 6 AM UTC
- **Scope**: Live production endpoints
- **Alerts**: GitHub issues created on failure
- **Focus**: Smoke tests and system health

##### Security Tests
- **Audits**: npm audit for vulnerabilities
- **Headers**: Security header validation
- **Input**: Malformed request rejection testing
- **Dependencies**: Vulnerability scanning with audit-ci

##### Code Quality
- **Linting**: ESLint validation
- **TypeScript**: Compilation checks
- **Formatting**: Prettier consistency
- **Coverage**: Comprehensive test coverage

### 3. Post-Deployment Health Checks (`/.github/workflows/post-deploy-health-checks.yml`)

**Trigger**: Vercel deployment webhook, manual trigger, and scheduled every 6 hours.

**Purpose**: Ensure critical endpoints are functional after a deployment.

**Checks**:
- `/api/health`: Basic health (memory, pool stats, services)
- `/api/health/db`: Database connectivity and latency
- `/api/admin/jobs`: Auth endpoint validation
- `/api/cron/health`: Cron system health

**Failure Handling**:
- Slack notifications (optional)
- Automatic GitHub issue creation
- Detailed workflow summaries
- Artifact upload for debugging

##### Security Tests
- **Audits**: npm audit for vulnerabilities
- **Headers**: Security header validation
- **Input**: Malformed request rejection testing
- **Dependencies**: Vulnerability scanning with audit-ci

##### Code Quality
- **Linting**: ESLint validation
- **TypeScript**: Compilation checks
- **Formatting**: Prettier consistency
- **Coverage**: Comprehensive test coverage

#### Test Summary Job
- Aggregates all test results
- Generates GitHub Step Summary
- Fails if any test job fails

## Quality Gates

### Pre-Commit Level
While formal pre-commit hooks aren't configured locally, the CI/CD pipeline enforces:
- Type checking
- Linting
- Test execution

### Pull Request Level
- All unit tests must pass
- Integration tests required
- Code review from specialized agent
- Documentation check for code changes

### Main Branch Protection
- Full test suite execution
- Security audit required
- Performance benchmarks validated
- Coverage requirements met (>95%)

### Production Monitoring
- Daily health checks at 6 AM UTC
- Performance monitoring
- Error tracking
- Automated issue creation on failures

## Test Coverage Requirements

| Test Type | Coverage Target | Execution Frequency |
|-----------|----------------|-------------------|
| Unit Tests | >95% | Every commit |
| Integration Tests | >80% | Every PR |
| E2E Tests | Critical paths | Every PR |
| Performance Tests | Baseline metrics | Daily |
| Security Audits | Full scan | Weekly |
| Production Health | 100% uptime | Daily |

## Deployment Pipeline

### Frontend (Vercel)
```
Git Push → Webhook → Vercel Build → Preview Deploy → Production
```

**Features**:
- Automatic preview deployments for PRs
- Instant rollback capability
- Global CDN distribution
- Environment variable management

### Backend (Fly.io)
```
Git Push → CI Tests → Docker Build → Fly Deploy → Health Check
```

**Features**:
- Rolling deployments
- Health check validation
- Automatic rollback on failure
- Multi-region deployment

## Environment Configuration

### CI/CD Environment Variables

#### GitHub Actions Secrets
```yaml
OPENAI_API_KEY         # Required for AI features
RESEND_API_KEY         # Email service
AGENCY_EMAIL           # Notification recipient
PRODUCTION_URL         # Live site URL
DIAGNOSTICS_TOKEN      # Health check auth
```

#### Test Environment
```yaml
NODE_ENV: test
LOG_LEVEL: ERROR
CI: true
```

## Monitoring and Alerting

### Automated Monitoring
1. **Health Checks**: Every 30 seconds in production
2. **Performance Metrics**: Response times, memory usage
3. **Error Tracking**: Logged and aggregated
4. **Uptime Monitoring**: 99.9% target SLA

### Alert Channels
1. **GitHub Issues**: Production failures create issues
2. **Build Notifications**: Failed builds notify contributors
3. **Performance Alerts**: Regression detection notifications

## Benefits of Automation

### Development Velocity
- **Fast Feedback**: Issues caught within minutes
- **Parallel Testing**: Multiple test types run concurrently
- **Cached Dependencies**: Faster build times

### Code Quality
- **Consistent Standards**: Automated linting and formatting
- **High Coverage**: >95% test coverage enforced
- **Security First**: Vulnerability scanning on every build

### Production Reliability
- **Daily Health Checks**: Proactive issue detection
- **Performance Baselines**: Regression prevention
- **Automated Rollback**: Quick recovery from failures

## Future Enhancements

### Planned Improvements
1. **Semantic Versioning**: Automated version bumping
2. **Changelog Generation**: Automated from commit messages
3. **Performance Budgets**: Automated bundle size limits
4. **Visual Regression**: Screenshot comparison testing
5. **Load Testing**: Automated stress testing in staging

### Advanced Automation
1. **Auto-merge**: Dependabot updates with passing tests
2. **Preview Comments**: Performance metrics in PR comments
3. **Cost Analysis**: Cloud spending alerts
4. **A/B Testing**: Automated feature flag deployment

## Maintenance Guidelines

### Workflow Updates
1. Test changes in feature branches first
2. Use workflow dispatch for manual testing
3. Keep workflows DRY with reusable actions
4. Document any custom actions or scripts

### Best Practices
1. **Keep Tests Fast**: Parallelize where possible
2. **Cache Aggressively**: Dependencies, build artifacts
3. **Fail Fast**: Quick feedback on failures
4. **Monitor Costs**: GitHub Actions usage limits
5. **Security**: Rotate secrets regularly

## Troubleshooting

### Common Issues

#### Test Failures
- Check test logs in GitHub Actions tab
- Download artifacts for detailed results
- Run tests locally to reproduce

#### Build Failures
- Verify environment variables
- Check dependency versions
- Review recent commits for breaking changes

#### Performance Degradation
- Review performance test results
- Check for memory leaks
- Analyze bundle size changes

## Conclusion

The automated workflow setup ensures BenchBot maintains high quality standards, catches issues early, and provides confidence in deployments. The multi-layered testing strategy combined with automated monitoring creates a robust development and deployment pipeline that scales with the project's growth.