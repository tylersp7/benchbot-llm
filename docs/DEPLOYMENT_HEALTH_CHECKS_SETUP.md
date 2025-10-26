# Deployment Health Checks Setup Guide

## Overview

This guide explains how to set up automated health checks that run after every deployment to ensure the application is functioning correctly before traffic hits it.

## Architecture

**Workflow:** `.github/workflows/post-deploy-health-checks.yml`

**Health Check Endpoints:**
- `/api/health` - Basic health (memory, pool stats, services)
- `/api/health/db` - Database connectivity and latency
- `/api/admin/jobs` - Auth endpoint validation (should reject unauth)
- `/api/cron/health` - Cron system health

**Triggers:**
1. **Vercel Deployment Webhook** - Automatic after deploy
2. **Manual Trigger** - For testing specific URLs
3. **Scheduled** - Every 6 hours for ongoing monitoring

## Setup Instructions

### 1. GitHub Repository Setup

#### Required Secrets

Add these secrets in **Settings > Secrets and variables > Actions**:

```bash
X_CRON_TOKEN=<your-cron-token>          # For cron endpoint authentication
```

#### Optional Variables (for Slack notifications)

Add in **Settings > Secrets and variables > Actions > Variables**:

```bash
SLACK_WEBHOOK_URL=<your-slack-webhook>  # For failure notifications
```

### 2. Vercel Integration Setup

#### Option A: Using Vercel Deploy Hooks (Recommended)

1. **Create GitHub Personal Access Token**
   - Go to GitHub Settings > Developer settings > Personal access tokens
   - Create token with `repo` scope
   - Save the token securely

2. **Configure Vercel Deploy Hook**
   - Go to your Vercel project settings
   - Navigate to **Git** > **Deploy Hooks**
   - Click "Create Hook"
   - Name: `post-deploy-health-check`
   - Branch: `main` (or your production branch)
   - Copy the hook URL

3. **Set up GitHub Action Trigger**

   Add this to your repository dispatch:

   ```bash
   curl -X POST \
     -H "Authorization: Bearer $GITHUB_TOKEN" \
     -H "Accept: application/vnd.github.v3+json" \
     https://api.github.com/repos/<owner>/<repo>/dispatches \
     -d '{
       "event_type": "vercel-deployment-succeeded",
       "client_payload": {
         "deployment_url": "https://your-deployment.vercel.app",
         "environment": "production"
       }
     }'
   ```

#### Option B: Using Vercel Integration for GitHub Actions

1. **Install Vercel GitHub App** (if not already installed)
   - https://github.com/apps/vercel

2. **Enable Deployment Status Updates**
   - Vercel automatically creates deployment statuses
   - Add a workflow that listens to deployment status events

3. **Alternative: Use Vercel CLI in GitHub Actions**

   ```yaml
   # Add to your deployment workflow
   - name: Trigger health checks
     if: success()
     run: |
       curl -X POST \
         -H "Authorization: Bearer ${{ secrets.GH_TOKEN }}" \
         -H "Accept: application/vnd.github.v3+json" \
         https://api.github.com/repos/${{ github.repository }}/dispatches \
         -d '{
           "event_type": "vercel-deployment-succeeded",
           "client_payload": {
             "deployment_url": "${{ steps.deploy.outputs.url }}",
             "environment": "production"
           }
         }'
   ```

### 3. Slack Notifications Setup (Optional)

#### Create Slack Webhook

1. Go to https://api.slack.com/messaging/webhooks
2. Create a new webhook for your workspace
3. Select the channel (e.g., `#deployments` or `#alerts`)
4. Copy the webhook URL

#### Add to GitHub

1. Go to **Settings > Secrets and variables > Actions > Variables**
2. Add variable: `SLACK_WEBHOOK_URL` = `<your-webhook-url>`

**Test Slack Integration:**
```bash
curl -X POST $SLACK_WEBHOOK_URL \
  -H 'Content-Type: application/json' \
  -d '{
    "text": "🧪 Test notification from BenchBot health checks"
  }'
```

### 4. Manual Testing

#### Test the Workflow Manually

1. Go to **Actions** tab in GitHub
2. Select **Post-Deployment Health Checks**
3. Click **Run workflow**
4. Enter deployment URL (or leave empty for production)
5. Select environment
6. Click **Run workflow**

#### Test with cURL

```bash
# Test basic health
curl https://www.benchbotreporting.ai/api/health | jq '.'

# Test database health
curl https://www.benchbotreporting.ai/api/health/db | jq '.'

# Test admin endpoint (should return 401/403)
curl -I https://www.benchbotreporting.ai/api/admin/jobs

# Test cron health (requires token)
curl -H "Authorization: Bearer $X_CRON_TOKEN" \
  https://www.benchbotreporting.ai/api/cron/health | jq '.'
```

## Health Check Criteria

### ✅ Success Criteria

| Check | Expected Result |
|-------|----------------|
| Basic Health | HTTP 200, `ok: true`, `status: "healthy"` |
| Database Health | HTTP 200, latency < 200ms |
| Admin Jobs | HTTP 401 or 403 (auth required) |
| Cron Health | HTTP 200 or 401/403 (endpoint exists) |

### ⚠️ Warning Criteria (Non-Blocking)

- Database latency > 200ms (degraded but acceptable)
- Memory usage > 80% (monitor but don't fail)
- Cron endpoint 404 (optional endpoint, may not be deployed)

### ❌ Failure Criteria (Blocks Deployment)

- Basic Health returns 503 or unhealthy status
- Database Health returns error or times out
- Admin Jobs returns 200 (security issue - no auth)
- Any endpoint times out (> 30s)

## Monitoring & Alerts

### GitHub Actions Summary

After each run, the workflow creates a GitHub Step Summary with:
- ✅/❌ status for each check
- Environment and URL tested
- Timestamp
- Overall pass/fail status

### Automatic Issue Creation

On production failures, the workflow automatically:
1. Creates a GitHub Issue with `incident` label
2. Includes:
   - Failure details
   - Workflow run link
   - Commit SHA
   - Checklist for resolution

### Slack Notifications

On production failures, sends Slack message with:
- Alert status
- Environment and URL
- Link to workflow run
- Link to commit

## Troubleshooting

### Health Checks Fail Immediately

**Symptom:** Checks fail without retrying

**Solution:**
- Verify deployment URL is correct
- Check if deployment is actually complete
- Increase `MAX_WAIT` time in workflow

### Database Health Check Fails

**Symptom:** `/api/health/db` returns 503

**Solution:**
```bash
# Check database connection string
echo $BENCHBOT_PG_CONNECTION_STRING

# Verify database is accessible
psql $BENCHBOT_PG_CONNECTION_STRING -c "SELECT 1"

# Check Vercel environment variables
vercel env ls
```

### Admin Endpoint Returns 200

**Symptom:** `/api/admin/jobs` returns 200 without auth

**Solution:**
- This is a SECURITY ISSUE!
- Check `lib/auth.ts` implementation
- Verify `authenticateApiRequest` is called
- Review middleware configuration

### Slack Notifications Not Sending

**Symptom:** No Slack messages on failure

**Solution:**
```bash
# Verify webhook URL is set
gh variable list

# Test webhook manually
curl -X POST $SLACK_WEBHOOK_URL \
  -H 'Content-Type: application/json' \
  -d '{"text": "Test"}'

# Check workflow logs for Slack step
```

## Best Practices

### Production Deployments

1. **Always run health checks** after deployment
2. **Monitor scheduled runs** (every 6 hours)
3. **Act on failures immediately** (rollback or hotfix)
4. **Review health check history** weekly

### Development/Preview Deployments

1. **Optional:** Run health checks on preview deployments
2. **Focus on critical paths** (skip optional endpoints)
3. **Use for smoke testing** before production

### Continuous Monitoring

1. **Set up alerts** for repeated failures
2. **Track latency trends** over time
3. **Update thresholds** based on observed patterns
4. **Add new checks** as features are added

## Configuration

### Adjust Health Check Timeouts

Edit `.github/workflows/post-deploy-health-checks.yml`:

```yaml
env:
  HEALTH_CHECK_TIMEOUT: 30  # Increase for slow endpoints
  MAX_RETRIES: 3            # Number of retry attempts
  RETRY_DELAY: 10           # Seconds between retries
```

### Adjust Scheduled Frequency

```yaml
on:
  schedule:
    - cron: '0 */6 * * *'  # Every 6 hours
    # Change to:
    # - cron: '0 */12 * * *'  # Every 12 hours
    # - cron: '0 0 * * *'     # Daily at midnight
```

### Update Production URL

```yaml
env:
  PRODUCTION_URL: 'https://your-domain.com'
```

## Maintenance

### Adding New Health Checks

1. Create new health check endpoint in `/api/health/<name>.ts`
2. Add corresponding step in workflow:

```yaml
- name: Health Check - <Name>
  id: health-<name>
  run: |
    curl -fsS "$DEPLOYMENT_URL/api/health/<name>" | jq '.'
```

3. Add to summary generation step
4. Update documentation

### Removing Health Checks

1. Comment out or remove step in workflow
2. Update summary generation
3. Update documentation
4. Consider deprecation period before full removal

## Security Considerations

### Secrets Management

- **NEVER** commit secrets to repository
- Use GitHub Secrets for sensitive data
- Rotate tokens regularly
- Use environment-specific tokens

### Endpoint Security

- Health endpoints should **NOT** expose sensitive data
- Admin endpoints **MUST** require authentication
- Use HTTPS only
- Implement rate limiting

### Incident Response

1. **Immediate:** Disable failing deployment
2. **Short-term:** Rollback to last known good version
3. **Long-term:** Fix root cause and redeploy
4. **Post-mortem:** Document incident and prevention

## References

- [Vercel Deployment Hooks](https://vercel.com/docs/concepts/git/deploy-hooks)
- [GitHub Actions Workflows](https://docs.github.com/en/actions/using-workflows)
- [Slack Incoming Webhooks](https://api.slack.com/messaging/webhooks)
- [Health Check Best Practices](https://microservices.io/patterns/observability/health-check-api.html)

## Support

For issues or questions:
- Create GitHub Issue with `deployment` label
- Check Actions logs for detailed error messages
- Review Vercel deployment logs
- Contact DevOps team (#devops channel)
