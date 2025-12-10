# BenchBot Troubleshooting Guide

This guide helps you diagnose and resolve common issues with the BenchBot testing and CI/CD pipeline.

## Table of Contents

1. [Quick Diagnostic Commands](#quick-diagnostic-commands)
2. [Environment Issues](#environment-issues)
3. [Test Failures](#test-failures)
4. [CI/CD Pipeline Issues](#cicd-pipeline-issues)
5. [Production Monitoring Issues](#production-monitoring-issues)
6. [Performance Problems](#performance-problems)
7. [Security and Authentication Issues](#security-and-authentication-issues)
8. [Emergency Procedures](#emergency-procedures)

## Quick Diagnostic Commands

Run these commands to quickly identify common issues:

```bash
# 1. Validate your environment
./scripts/validate-environment.sh

# 2. Check test health
cd frontend && npm run test:health

# 3. Verify dependencies
cd frontend && npm ls

# 4. Check for common issues
cd frontend && npm audit

# 5. Test production connectivity
curl -f https://www.benchbotreporting.ai/api/health || echo "Production issue detected"

# 6. Check GitHub Actions status
gh run list --limit 5  # Requires GitHub CLI
```

## Environment Issues

### Node.js Version Problems

**Symptoms:**
- `Error: The engine "node" is incompatible with this module`
- `TypeError: Cannot read property 'startsWith' of undefined`
- Build failures with version mismatch errors

**Diagnosis:**
```bash
# Check current Node.js version
node --version

# Check required version in package.json
cd frontend && grep -A 5 '"engines"' package.json

# Check if multiple Node versions are installed
which -a node
```

**Solutions:**

**Using nvm (Node Version Manager):**
```bash
# Install required Node version
nvm install 18
nvm use 18
nvm alias default 18

# Verify version
node --version
```

**Using system package manager:**
```bash
# Ubuntu/Debian
sudo apt update
sudo apt install nodejs npm

# macOS with Homebrew
brew install node@18
brew link --overwrite node@18
```

### npm/yarn Issues

**Symptoms:**
- `npm ERR! peer dep missing`
- `Module not found` errors
- Lock file conflicts

**Solutions:**

**Clean installation:**
```bash
cd frontend

# Remove existing installations
rm -rf node_modules
rm package-lock.json  # or yarn.lock

# Clean npm cache
npm cache clean --force

# Reinstall dependencies
npm ci  # or npm install for new package-lock.json
```

**Fix peer dependency issues:**
```bash
# Install missing peer dependencies
npm install --save-dev @types/node

# Force resolution (use carefully)
npm install --legacy-peer-deps
```

### Environment Variables

**Symptoms:**
- `Error: OPENAI_API_KEY is not defined`
- Tests failing with authentication errors
- Production tests not running

**Diagnosis:**
```bash
# Check environment variables
echo $OPENAI_API_KEY
printenv | grep -E "OPENAI|RESEND|PRODUCTION"

# Check .env files
ls -la frontend/.env*
cat frontend/.env.local  # Check if exists and has values
```

**Solutions:**

**Local development:**
```bash
cd frontend

# Create environment file
cp ../.env.test .env.test.local

# Edit with your values
nano .env.test.local

# Source the file (for current session)
source .env.test.local

# Or export individual variables
export OPENAI_API_KEY="your_key_here"
```

**GitHub Actions:**
1. Go to repository **Settings > Secrets and variables > Actions**
2. Add required secrets:
   - `OPENAI_API_KEY`
   - `RESEND_API_KEY` (optional)
   - `PRODUCTION_BASE_URL` (optional)
3. Verify secret names match workflow files exactly

## Test Failures

### Playwright E2E Test Failures

**Symptoms:**
- `Error: Playwright Test failed: ...`
- Browser fails to launch
- Tests are flaky (sometimes pass, sometimes fail)

**Diagnosis:**
```bash
cd frontend

# Run Playwright tests in debug mode
npx playwright test --debug

# Run with UI for visual inspection
npx playwright test --ui

# Check for outdated browsers
npx playwright install
```

**Solutions:**

**Fix flaky tests:**
- Increase timeouts in `playwright.config.ts`.
- Use `page.waitForSelector()` or `page.waitForNavigation()` to wait for elements to be ready.
- Avoid `page.waitForTimeout()`.

**Fix browser launch issues:**
- Ensure all dependencies are installed: `npx playwright install --with-deps`
- Check for conflicting processes using the same ports.

### Jest Configuration Issues

**Symptoms:**
- `Cannot find module 'jest'`
- `TypeError: expect(...).toBeInTheDocument is not a function`
- Transform errors with TypeScript/JSX

**Diagnosis:**
```bash
cd frontend

# Check Jest configuration
npx jest --showConfig

# Verify Jest setup file
cat jest.setup.js

# Check if testing dependencies are installed
npm ls jest @testing-library/react @testing-library/jest-dom
```

**Solutions:**

**Fix missing testing dependencies:**
```bash
cd frontend

# Install missing packages
npm install --save-dev jest @testing-library/react @testing-library/jest-dom @testing-library/user-event

# Install Jest reporters
npm install --save-dev jest-html-reporters jest-junit
```

**Fix Jest configuration:**
```javascript
// jest.config.js
const nextJest = require('next/jest')

const createJestConfig = nextJest({
  dir: './',
})

const customJestConfig = {
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  testEnvironment: 'jest-environment-jsdom',
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/$1',
  },
}

module.exports = createJestConfig(customJestConfig)
```

### API Integration Test Failures

**Symptoms:**
- `Error: connect ECONNREFUSED 127.0.0.1:3000`
- `Request failed with status code 401`
- Timeout errors in integration tests

**Diagnosis:**
```bash
cd frontend

# Check if development server is running
curl -f http://localhost:3000/api/health

# Test API endpoint directly
curl -f https://www.benchbotreporting.ai/api/health

# Check API key validity
curl -H "Authorization: Bearer $OPENAI_API_KEY" https://api.openai.com/v1/models
```

**Solutions:**

**Mock API calls for testing:**
```typescript
// __tests__/helpers/test-data.ts
import nock from 'nock';

export const mockOpenAIResponse = () => {
  nock('https://api.openai.com')
    .post('/v1/chat/completions')
    .reply(200, {
      choices: [{
        message: {
          content: JSON.stringify({
            insights: ['Test insight'],
            recommendations: ['Test recommendation']
          })
        }
      }]
    });
};
```

**Fix authentication issues:**
```typescript
// In test files
beforeEach(() => {
  process.env.OPENAI_API_KEY = 'test-key';
  process.env.RESEND_API_KEY = 'test-key';
});
```

### Email Formatting Test Failures

**Symptoms:**
- Duplicate headers in email content
- HTML structure validation failures
- Array/string format handling errors

**Specific Diagnosis:**
```bash
cd frontend

# Run email-specific tests
npx jest __tests__/unit/email-formatting.test.ts --verbose

# Test email formatting functions directly
node -e "
const { formatInsights, formatRecommendations } = require('./pages/api/send-email.ts');
console.log(formatInsights(['Test insight']));
"
```

**Solutions:**

**Fix duplicate header issue:**
```typescript
// pages/api/send-email.ts
export const formatInsights = (insights: string[] | string): string => {
  if (Array.isArray(insights)) {
    return `<h2>Key Insights</h2><ul>${insights.map(i => `<li>${i}</li>`).join('')}</ul>`;
  } else if (typeof insights === 'string') {
    // Don't add header if string already contains it
    if (insights.includes('<h2>Key Insights</h2>')) {
      return insights;
    }
    return `<h2>Key Insights</h2><p>${insights}</p>`;
  }
  return '<h2>Key Insights</h2><p>No insights available</p>';
};
```

## CI/CD Pipeline Issues

The main CI/CD workflow is defined in `.github/workflows/verify.yml`. This file consolidates linting, unit tests, and integration tests.

### GitHub Actions Workflow Failures

**Symptoms:**
- `Error: Resource not accessible by integration`
- `Error: Input required and not supplied`
- Jobs skipped or not triggered

**Diagnosis:**

**Check workflow status:**
```bash
# Using GitHub CLI
gh run list --limit 10
gh run view [RUN_ID]

# Check specific job logs
gh run view [RUN_ID] --log
```

**Check repository settings:**
1. Go to **Settings > Actions > General**
2. Verify permissions:
   - Actions permissions: "Allow all actions"
   - Workflow permissions: "Read and write permissions"
   - Allow GitHub Actions to create PR: ✅ Enabled

**Solutions:**

**Fix permission issues:**
```yaml
# In workflow file
permissions:
  contents: read
  issues: write
  pull-requests: write
  checks: write
```

**Fix missing secrets:**
1. Check secret names match exactly (case-sensitive)
2. Verify secrets have values (not empty)
3. Test secrets in a simple workflow:

```yaml
- name: Test Secrets
  run: |
    echo "API key length: ${#OPENAI_API_KEY}"
    if [ -z "$OPENAI_API_KEY" ]; then
      echo "OPENAI_API_KEY is empty or not set"
      exit 1
    fi
  env:
    OPENAI_API_KEY: ${{ secrets.OPENAI_API_KEY }}
```

### Build Failures

**Symptoms:**
- `Error: Command failed with exit code 1`
- TypeScript compilation errors
- Missing dependencies in CI

**Solutions:**

**Fix dependency issues:**
```yaml
# In workflow file
- name: Install dependencies
  run: |
    cd frontend
    npm ci  # Use ci for consistent installs
    
# Cache dependencies
- name: Cache node modules
  uses: actions/cache@v3
  with:
    path: frontend/node_modules
    key: ${{ runner.os }}-node-${{ hashFiles('**/package-lock.json') }}
```

**Fix build configuration:**
```bash
# Test build locally
cd frontend
npm run build

# Check for TypeScript errors
npx tsc --noEmit

# Check Next.js configuration
npx next info
```

### Test Execution Issues in CI

**Symptoms:**
- Tests pass locally but fail in CI
- Timeout errors in CI
- Memory issues in CI environment

**Solutions:**

**Fix timeout issues:**
```javascript
// jest.config.js
module.exports = {
  testTimeout: 60000,  // Increase for CI
  // Separate timeouts for different test types
  projects: [
    {
      displayName: 'unit',
      testMatch: ['<rootDir>/__tests__/unit/**/*.test.[jt]s?(x)'],
      testTimeout: 30000,
    },
    {
      displayName: 'integration',
      testMatch: ['<rootDir>/__tests__/integration/**/*.test.[jt]s?(x)'],
      testTimeout: 60000,
    }
  ]
}
```

**Fix memory issues:**
```yaml
# In workflow file
- name: Run tests with memory limit
  run: |
    cd frontend
    NODE_OPTIONS="--max-old-space-size=4096" npm run test:ci
```

## Production Monitoring Issues

### Health Check Failures

**Symptoms:**
- Production health checks failing
- SSL certificate warnings
- Response time alerts

**Diagnosis:**
```bash
# Manual health check
./scripts/health-monitor.sh --once

# Check specific endpoints
curl -f https://www.benchbotreporting.ai/api/health
curl -I https://www.benchbotreporting.ai  # Check headers

# Check SSL certificate
openssl s_client -servername benchbot.vercel.app -connect benchbot.vercel.app:443 -showcerts </dev/null 2>/dev/null | openssl x509 -noout -enddate
```

**Solutions:**

**Fix health endpoint:**
```typescript
// pages/api/health.ts
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    // Add comprehensive health checks
    const healthCheck = {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      version: process.env.npm_package_version || 'unknown',
      environment: process.env.NODE_ENV,
      uptime: process.uptime(),
    };
    
    res.status(200).json(healthCheck);
  } catch (error) {
    res.status(500).json({
      status: 'unhealthy',
      error: error.message,
      timestamp: new Date().toISOString(),
    });
  }
}
```

### Alert System Issues

**Symptoms:**
- Not receiving alerts
- False positive alerts
- Alert spam

**Solutions:**

**Configure alert thresholds:**
```bash
# Adjust monitoring parameters
./scripts/health-monitor.sh --max-failures 5 --interval 300

# Test alert system
./scripts/health-monitor.sh --once --url https://httpstat.us/500  # Should trigger alert
```

**Fix webhook configurations:**
```bash
# Test Slack webhook
curl -X POST -H 'Content-type: application/json' \
  --data '{"text":"Test alert from BenchBot"}' \
  $SLACK_WEBHOOK_URL

# Test Discord webhook
curl -X POST -H 'Content-type: application/json' \
  --data '{"content":"Test alert from BenchBot"}' \
  $DISCORD_WEBHOOK_URL
```

## Performance Problems

### Slow Test Execution

**Symptoms:**
- Tests take too long to complete
- CI/CD pipeline timeouts
- Local development sluggishness

**Diagnosis:**
```bash
cd frontend

# Identify slow tests
npm run test:unit -- --verbose

# Profile test execution
npm run test:unit -- --detectSlowTestFiles

# Check test file sizes and complexity
find __tests__ -name "*.test.*" -exec wc -l {} + | sort -n
```

**Solutions:**

**Optimize test performance:**
```typescript
// Use beforeAll instead of beforeEach for expensive setup
describe('API Integration', () => {
  let server: any;
  
  beforeAll(async () => {
    server = await startTestServer();
  });
  
  afterAll(async () => {
    await server.close();
  });
});

// Mock heavy dependencies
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

**Parallelize tests:**
```javascript
// jest.config.js
module.exports = {
  maxWorkers: '50%',  // Use half of available CPUs
  testPathIgnorePatterns: ['<rootDir>/.next/', '<rootDir>/node_modules/'],
  
  // Run tests in parallel
  projects: [
    {
      displayName: 'unit',
      testMatch: ['<rootDir>/__tests__/unit/**/*.test.[jt]s?(x)'],
      maxWorkers: 4,
    },
    {
      displayName: 'integration', 
      testMatch: ['<rootDir>/__tests__/integration/**/*.test.[jt]s?(x)'],
      maxWorkers: 2,
    }
  ]
}
```

### Build Performance Issues

**Solutions:**

**Optimize Next.js build:**
```javascript
// next.config.js
module.exports = {
  experimental: {
    turbo: {
      // Enable Turbopack for faster builds (Next.js 13+)
    }
  },
  
  compiler: {
    // Remove console logs in production
    removeConsole: process.env.NODE_ENV === 'production',
  },
  
  // Optimize webpack
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.resolve.fallback = {
        fs: false,
        net: false,
        tls: false,
      };
    }
    return config;
  },
}
```

## Security and Authentication Issues

### API Key Problems

**Symptoms:**
- `401 Unauthorized` errors
- `Invalid API key` messages
- Rate limiting errors

**Solutions:**

**Verify API keys:**
```bash
# Test OpenAI API key
curl -H "Authorization: Bearer $OPENAI_API_KEY" https://api.openai.com/v1/models

# Test Resend API key
curl -H "Authorization: Bearer $RESEND_API_KEY" https://api.resend.com/emails

# Check key format
echo $OPENAI_API_KEY | wc -c  # Should be around 51 characters
```

**Rotate compromised keys:**
1. Generate new API keys from service providers
2. Update GitHub secrets immediately
3. Update local environment files
4. Test all environments
5. Monitor for unauthorized usage

### CORS and Security Headers

**Symptoms:**
- Cross-origin request errors
- CSP violations
- Missing security headers

**Solutions:**

**Configure CORS:**
```typescript
// pages/api/[...].ts
import { NextApiRequest, NextApiResponse } from 'next';

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  // Set CORS headers
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', process.env.ALLOWED_ORIGIN || '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader('Access-Control-Allow-Headers', 'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version');
  
  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }
  
  // Your API logic here
}
```

## Emergency Procedures

### Production Outage Response

**Immediate Actions:**
1. **Assess Impact**
   ```bash
   # Check production status
   curl -f https://www.benchbotreporting.ai/api/health
   
   # Check external services
   curl -f https://api.openai.com/v1/models
   ```

2. **Enable Monitoring**
   ```bash
   # Start continuous monitoring
   ./scripts/health-monitor.sh --interval 60 --daemon
   ```

3. **Check Recent Changes**
   ```bash
   # Review recent commits
   git log --oneline -10
   
   # Check recent deployments
   gh run list --limit 5
   ```

### Rollback Procedures

**Quick Rollback:**
```bash
# Revert last commit
git revert HEAD
git push origin main

# Or rollback multiple commits
git reset --hard HEAD~3  # DANGER: Loses commits
git push --force-with-lease origin main  # Only if safe
```

**Vercel Rollback:**
1. Go to Vercel dashboard
2. Select the project
3. Go to "Deployments"
4. Find last known good deployment
5. Click "Promote to Production"

### Communication Templates

**Incident Report Template:**
```
🚨 PRODUCTION INCIDENT - [Timestamp]

STATUS: [Investigating/Identified/Monitoring/Resolved]
IMPACT: [Description of user impact]
DURATION: [Start time - End time or ongoing]

TIMELINE:
- [Time]: Issue detected
- [Time]: Investigation began
- [Time]: Root cause identified
- [Time]: Fix implemented
- [Time]: Services restored

ROOT CAUSE: [Technical explanation]
RESOLUTION: [What was done to fix it]
PREVENTION: [Steps to prevent recurrence]

NEXT STEPS:
- [ ] Post-incident review
- [ ] Update monitoring
- [ ] Documentation updates
```

### Recovery Checklist

After resolving an incident:

- [ ] Verify all services are operational
- [ ] Check monitoring systems are working
- [ ] Update incident documentation
- [ ] Review and improve alerting
- [ ] Schedule post-incident review
- [ ] Update runbooks based on learnings

## Getting Help

### Internal Resources

1. **Documentation**
   - [TESTING_GUIDE.md](./TESTING_GUIDE.md)
   - [CI_CD_SETUP_GUIDE.md](./CI_CD_SETUP_GUIDE.md)
   - README files in each directory

2. **Logs and Reports**
   - `frontend/test-results/` - Test execution results
   - `logs/` - Health monitoring logs
   - GitHub Actions logs

3. **Diagnostic Tools**
   - `./scripts/validate-environment.sh` - Environment validation
   - `./scripts/health-monitor.sh --once` - Production health check
   - `./scripts/test-runner.sh` - Comprehensive testing

### External Resources

- [Jest Documentation](https://jestjs.io/docs/troubleshooting)
- [GitHub Actions Troubleshooting](https://docs.github.com/en/actions/monitoring-and-troubleshooting-workflows/troubleshooting-workflows)
- [Next.js Debugging Guide](https://nextjs.org/docs/advanced-features/debugging)
- [Node.js Troubleshooting Guide](https://nodejs.org/en/docs/guides/debugging-getting-started/)

### Creating Support Tickets

When creating support tickets, include:

1. **Environment Information**
   ```bash
   # Run and include output
   node --version
   npm --version
   git --version
   ```

2. **Error Details**
   - Full error messages
   - Stack traces
   - Relevant log excerpts

3. **Reproduction Steps**
   - Exact commands run
   - Expected vs actual results
   - Environment differences

4. **Context**
   - What you were trying to accomplish
   - Recent changes made
   - Working configurations (if any)

Remember: Good troubleshooting documentation helps everyone resolve issues faster!