# BenchBot CI/CD Setup Guide

This guide provides step-by-step instructions for setting up the complete CI/CD pipeline for the BenchBot application.

## Table of Contents

1. [Overview](#overview)
2. [GitHub Repository Setup](#github-repository-setup)
3. [Environment Variables and Secrets](#environment-variables-and-secrets)
4. [Workflow Configuration](#workflow-configuration)
5. [Branch Protection Rules](#branch-protection-rules)
6. [Monitoring and Alerting](#monitoring-and-alerting)
7. [Deployment Integration](#deployment-integration)
8. [Troubleshooting](#troubleshooting)

## Overview

The BenchBot CI/CD pipeline provides:

- **Automated Testing**: Unit, integration, E2E, and production tests
- **Security Scanning**: Vulnerability detection and reporting
- **Build Verification**: Ensures deployable builds
- **Production Monitoring**: Continuous health checks
- **Alert System**: Automatic issue creation for failures
- **Coverage Reporting**: Code coverage tracking
- **Multi-environment Support**: Development, staging, and production

## GitHub Repository Setup

### 1. Repository Permissions

Ensure your GitHub repository has the following settings:

**Settings > Actions > General:**
- Actions permissions: "Allow all actions and reusable workflows"
- Workflow permissions: "Read and write permissions"
- Allow GitHub Actions to create and approve pull requests: ✅ Enabled

### 2. Required Repository Structure

Verify your repository contains:

```
.github/
├── workflows/
│   ├── ci.yml                    # Main CI/CD pipeline
│   ├── frontend.yml              # Frontend-specific testing
│   ├── test-email-formatting.yml # Email functionality testing
│   ├── backend.yml               # Backend testing (if applicable)
│   └── lighthouse.yml            # Performance testing (if applicable)
scripts/
├── test-runner.sh                # Comprehensive test runner
├── validate-environment.sh       # Environment validation
└── health-monitor.sh             # Production monitoring
frontend/
├── __tests__/                    # Test suites
├── jest.config.js               # Test configuration
├── package.json                 # Dependencies and scripts
└── ...
```

### 3. Branch Configuration

Create and configure these branches:

- `main` - Production branch
- `develop` - Development branch (optional)

## Environment Variables and Secrets

### 1. GitHub Repository Secrets

Navigate to **Settings > Secrets and variables > Actions** and add:

#### Required Secrets

```
OPENAI_API_KEY
Description: OpenAI API key for AI report generation
Value: sk-...your_openai_key_here
```

#### Optional Secrets (Recommended)

```
RESEND_API_KEY
Description: Email service API key
Value: re_...your_resend_key_here

PRODUCTION_BASE_URL
Description: Production application URL
Value: https://your-app.vercel.app

PRODUCTION_API_KEY
Description: Production API access key
Value: your_production_api_key

CODECOV_TOKEN
Description: Code coverage reporting token
Value: your_codecov_token

SLACK_WEBHOOK_URL
Description: Slack webhook for alerts
Value: https://hooks.slack.com/services/...

DISCORD_WEBHOOK_URL
Description: Discord webhook for alerts
Value: https://discord.com/api/webhooks/...
```

### 2. Environment Variables

Set these as **Variables** (not secrets) if needed:

```
NODE_VERSION
Description: Node.js version to use
Value: 18

COVERAGE_THRESHOLD
Description: Minimum code coverage percentage
Value: 70

MAX_TEST_TIMEOUT
Description: Maximum test timeout in milliseconds
Value: 60000
```

### 3. Local Development Environment

Create `.env.test.local` for local testing:

```bash
# Copy the template
cp .env.test .env.test.local

# Edit with your values
OPENAI_API_KEY=your_key_here
RESEND_API_KEY=your_key_here
PRODUCTION_BASE_URL=https://your-app.com
```

## Workflow Configuration

### 1. Main CI/CD Pipeline (`ci.yml`)

The main pipeline includes:

**Triggers:**
- Push to `main` and `develop` branches
- Pull requests to `main` and `develop`
- Scheduled runs every 4 hours for production health checks
- Manual workflow dispatch

**Jobs:**
- **Frontend Tests**: Unit, integration, and E2E testing
- **Backend Tests**: API and service testing (if applicable)
- **Build Verification**: Ensures successful builds
- **Security Scan**: Vulnerability detection
- **Production Health**: Live system monitoring
- **Integration Tests**: Cross-service testing
- **Deployment Check**: Readiness verification
- **Notifications**: Success/failure reporting

### 2. Email Testing Workflow

Critical email functionality validation:

```yaml
# Triggered by changes to email-related files
paths:
  - 'frontend/pages/api/send-email.ts'
  - 'frontend/pages/api/generate-report-json.ts'
  - 'frontend/__tests__/unit/email-formatting.test.ts'
  - 'frontend/__tests__/integration/email-flow.test.ts'
```

### 3. Frontend-Specific Workflow

Dedicated frontend testing with:
- Multiple Node.js versions (18.x, 20.x)
- TypeScript compilation checks
- Security audits
- Dependency updates

## Branch Protection Rules

### 1. Main Branch Protection

Navigate to **Settings > Branches** and configure protection for `main`:

**Branch Protection Settings:**
- ✅ Require a pull request before merging
  - ✅ Require approvals: 1
  - ✅ Dismiss stale PR approvals when new commits are pushed
- ✅ Require status checks to pass before merging
  - ✅ Require branches to be up to date before merging
  - **Required status checks:**
    - `Frontend Tests`
    - `Build Verification` 
    - `Security Scan`
    - `Integration Tests`
- ✅ Require conversation resolution before merging
- ✅ Restrict pushes that create files

### 2. Develop Branch Protection (Optional)

If using a develop branch:
- ✅ Require status checks to pass before merging
- **Required status checks:**
  - `Frontend Tests`
  - `Build Verification`

### 3. Status Check Configuration

The workflows automatically report status checks:

- ✅ `ci / Frontend Tests` - All frontend test suites
- ✅ `ci / Build Verification` - Build success
- ✅ `ci / Security Scan` - Vulnerability scanning
- ✅ `ci / Integration Tests` - Service integration
- ✅ `ci / Backend Tests` - Backend testing (if applicable)

## Monitoring and Alerting

### 1. Production Health Monitoring

The CI/CD pipeline includes automated production monitoring:

**Schedule**: Every 4 hours
**Checks:**
- API endpoint availability
- Response time monitoring
- SSL certificate validation
- External service dependencies

### 2. Alert Configuration

**Automatic Issue Creation:**
When production health checks fail, the system automatically creates GitHub issues with:
- Timestamp and details
- Links to workflow runs
- Troubleshooting steps
- Automatic labeling (`bug`, `production`, `urgent`, `automated`)

### 3. Notification Channels

Configure webhook URLs for real-time alerts:

```bash
# Slack Integration
SLACK_WEBHOOK_URL=https://hooks.slack.com/services/T00000000/B00000000/XXXXXXXXXXXXXXXXXXXXXXXX

# Discord Integration  
DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/123456789/abcdefghijklmnop
```

### 4. Custom Monitoring

For enhanced monitoring, set up the health monitor script:

```bash
# Run continuous monitoring
./scripts/health-monitor.sh --daemon

# Generate health reports
./scripts/health-monitor.sh --report

# Custom intervals and thresholds
./scripts/health-monitor.sh --interval 300 --max-failures 3
```

## Deployment Integration

### 1. Vercel Integration (Frontend)

The pipeline automatically detects deployment readiness and comments on commits:

**Automatic Comments Include:**
- ✅ Test results summary
- 🚀 Deployment readiness status
- 📊 Build artifacts information
- 🔗 Links to test reports

### 2. Deployment Triggers

**Successful Pipeline = Deployment Ready:**
- All tests pass
- Build verification successful
- Security scan clean
- Branch protection satisfied

### 3. Deployment Verification

Post-deployment verification:
- Production health checks run automatically
- Performance monitoring activated
- Alert systems monitoring for issues

## Troubleshooting

### Common Setup Issues

#### 1. Workflow Permissions

**Error:** `Error: Resource not accessible by integration`

**Solution:**
1. Go to **Settings > Actions > General**
2. Set "Workflow permissions" to "Read and write permissions"
3. Enable "Allow GitHub Actions to create and approve pull requests"

#### 2. Missing Secrets

**Error:** `Error: Input required and not supplied: openai-api-key`

**Solution:**
1. Verify secret names match exactly (case-sensitive)
2. Check that secrets are set at repository level, not organization
3. Ensure the secret has a value (not empty)

#### 3. Node Version Conflicts

**Error:** `Error: The engine "node" is incompatible with this module`

**Solution:**
1. Update `NODE_VERSION` environment variable
2. Check `engines` field in `package.json`
3. Ensure workflow uses correct Node.js version

#### 4. Test Timeouts

**Error:** `Error: Timeout - Async callback was not invoked within the 30000ms timeout`

**Solution:**
1. Increase timeout in Jest configuration
2. Check for infinite loops or hanging promises
3. Verify external service mocks are working

### Workflow Debugging

#### 1. Enable Debug Logging

Add to workflow environment:
```yaml
env:
  ACTIONS_STEP_DEBUG: true
  ACTIONS_RUNNER_DEBUG: true
```

#### 2. Artifact Analysis

Download workflow artifacts:
1. Go to failed workflow run
2. Scroll to "Artifacts" section
3. Download test results and logs
4. Analyze `test-results/` directory

#### 3. Local Reproduction

Reproduce workflow issues locally:

```bash
# Validate environment
./scripts/validate-environment.sh

# Run same test sequence as CI
./scripts/test-runner.sh all

# Check specific test results
cd frontend && npm run test:ci
```

### Performance Optimization

#### 1. Test Execution Time

Monitor and optimize slow tests:

```bash
# Identify slow tests
npm run test:unit -- --verbose

# Optimize specific test files
jest --detectSlowTestFiles
```

#### 2. Workflow Optimization

Strategies for faster pipelines:
- Use matrix builds for parallel execution
- Cache dependencies between runs
- Skip unnecessary jobs on specific changes
- Optimize Docker images if using containers

#### 3. Resource Usage

Monitor workflow resource consumption:
- Check workflow run times
- Monitor artifact sizes
- Optimize test data and fixtures

### Emergency Procedures

#### 1. Bypass Branch Protection (Emergency)

**Only for critical hotfixes:**
1. Go to **Settings > Branches**
2. Temporarily disable protection rules
3. Merge critical fix
4. Re-enable protection rules immediately

#### 2. Manual Status Checks

Force status check passage:
```bash
# Create empty commit to retrigger checks
git commit --allow-empty -m "Retrigger CI checks"
git push
```

#### 3. Rollback Procedures

If deployment fails:
1. Check recent commit status
2. Revert problematic commits
3. Verify tests pass on reverted state
4. Re-deploy

### Maintenance Tasks

#### Weekly:
- Review workflow execution times
- Check for failed scheduled runs
- Update test data if needed
- Monitor resource usage

#### Monthly:
- Update workflow dependencies
- Review and clean up old artifacts
- Update security scanning rules
- Audit branch protection rules

#### Quarterly:
- Review overall pipeline performance
- Update Node.js and tool versions
- Evaluate new GitHub Actions features
- Security audit of secrets and permissions

## Next Steps

After completing the CI/CD setup:

1. **Test the Pipeline**
   - Create a test pull request
   - Verify all status checks pass
   - Confirm notifications work

2. **Monitor Performance**
   - Track workflow execution times
   - Monitor test coverage trends
   - Set up performance baselines

3. **Team Training**
   - Share workflow documentation
   - Train team on CI/CD processes
   - Establish maintenance procedures

4. **Continuous Improvement**
   - Gather feedback from team
   - Identify optimization opportunities
   - Plan regular reviews and updates

## Resources

- [GitHub Actions Documentation](https://docs.github.com/en/actions)
- [Jest Configuration Guide](https://jestjs.io/docs/configuration)
- [Vercel Deployment Guide](https://vercel.com/docs/concepts/deployments/overview)
- [Security Best Practices](https://docs.github.com/en/actions/security-guides/security-hardening-for-github-actions)

For additional support, refer to the main [TESTING_GUIDE.md](./TESTING_GUIDE.md) and project documentation.