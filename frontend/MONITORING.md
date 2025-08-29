# BenchBot Comprehensive Monitoring System

This document describes the comprehensive logging and monitoring system implemented for BenchBot to prevent issues like the recent email formatting problems from reaching production.

## Overview

The monitoring system provides:

- **Comprehensive logging** with structured data and correlation IDs
- **Request/response monitoring** for all API endpoints
- **Health checks** for all critical system components
- **Email flow debugging** with step-by-step tracing
- **Production monitoring** with real-time error tracking
- **Performance metrics** collection and analysis
- **Automated alerting** for critical issues

## Architecture

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   API Requests  │────│   Middleware    │────│   Monitoring    │
└─────────────────┘    └─────────────────┘    └─────────────────┘
                               │
                       ┌───────┼───────┐
                       │       │       │
                  ┌────▼─┐ ┌───▼──┐ ┌──▼───┐
                  │Logger│ │Health│ │Alerts│
                  └──────┘ └──────┘ └──────┘
```

## Components

### 1. Central Logging System (`lib/monitoring/logger.ts`)

**Features:**

- Structured logging with JSON format
- Correlation IDs for request tracing
- Error categorization and severity levels
- Performance tracking with timing data
- Context preservation across async operations
- Environment-based log levels

**Usage:**

```typescript
import { logger, createRequestLogger } from "lib/monitoring/logger";

// Basic logging
logger.info("Operation completed", { userId: 123 });
logger.error("Database error", error, { query: "SELECT * FROM users" });

// Request-scoped logging
const requestLogger = createRequestLogger(req);
requestLogger.info("Processing request");
```

**Log Levels:**

- `DEBUG`: Detailed debugging information
- `INFO`: General operational information
- `WARN`: Warning conditions that should be addressed
- `ERROR`: Error conditions that need attention
- `CRITICAL`: Critical issues requiring immediate action

### 2. Request/Response Monitoring (`lib/monitoring/middleware.ts`)

**Features:**

- Automatic request/response logging
- Performance tracking with thresholds
- Request validation with customizable rules
- Rate limiting protection
- Security headers validation
- Content validation for email APIs

**Usage:**

```typescript
import {
  withBenchBotMonitoring,
  withEmailMonitoring,
} from "lib/monitoring/middleware";

// Wrap API handlers with monitoring
export default withBenchBotMonitoring(handler, "/api/endpoint");

// Special email monitoring with content validation
export default withEmailMonitoring(emailHandler);
```

**Validation Rules:**

- Required fields validation
- Data type checking
- Size limits enforcement
- Email format validation
- Content integrity checks

### 3. Health Monitoring (`lib/monitoring/health.ts`)

**Features:**

- Comprehensive system health checks
- External service monitoring (OpenAI, Resend)
- Environment validation
- Performance benchmarks
- Automated issue detection
- Trend analysis and predictions

**Health Checks:**

- **Environment Variables**: Required config validation
- **System Resources**: Memory, CPU, disk usage
- **OpenAI API**: Connectivity, quota, response times
- **Resend API**: Email service health and delivery rates
- **File System**: Read/write access validation
- **API Endpoints**: Internal endpoint health

**Usage:**

```typescript
import { healthMonitor, checkSystemHealth } from "lib/monitoring/health";

// Get current health status
const health = await healthMonitor.getCurrentStatus();

// Force new health check
const freshHealth = await healthMonitor.performHealthCheck();

// Start continuous monitoring
healthMonitor.startMonitoring(5 * 60 * 1000); // 5 minutes
```

### 4. Email Flow Debugging (`lib/monitoring/debugger.ts`)

**Features:**

- Step-by-step email generation tracing
- Content validation at each transformation
- Duplicate header detection (fixes recent issues)
- Email template debugging
- Data structure validation
- Content comparison tools

**Email Flow Steps:**

1. `validate_request` - Input validation
2. `validate_report_data` - Report structure validation
3. `generate_email_html` - Template generation
4. `validate_email_size` - Size limit checking
5. `generate_pdf_attachment` - PDF creation
6. `send_primary_email` - Email delivery
7. `send_copy_email` - Agency copy (if requested)

**Usage:**

```typescript
import { startEmailTrace, emailDebugger } from "lib/monitoring/debugger";

// Start email flow tracing
const traceId = startEmailTrace(clientName, emailAddress);

// Add flow steps
emailDebugger.addFlowStep(traceId, "validate_data", "started");
emailDebugger.updateFlowStep(traceId, "validate_data", {
  status: "completed",
  issues: validationIssues,
});

// Complete trace
emailDebugger.completeEmailFlowTrace(traceId, "completed");
```

### 5. Production Monitoring (`lib/monitoring/production.ts`)

**Features:**

- Real-time error tracking
- Success rate monitoring
- API quota tracking
- Email delivery verification
- Automated alerting with escalation
- Performance trend analysis
- Business metrics tracking

**Metrics Tracked:**

- Request success/failure rates
- Average response times
- Error counts by category
- API service health
- Email delivery rates
- Memory/CPU usage
- Business KPIs

**Alert Rules:**

- High error rate (>5% over 5 minutes)
- API failures (>10% over 3 minutes)
- Slow responses (>5 seconds average)
- Email delivery issues (>15% failure rate)
- High memory usage (>80%)
- OpenAI quota warnings

**Usage:**

```typescript
import {
  recordRequest,
  recordError,
  recordEmailEvent,
} from "lib/monitoring/production";

// Record request metrics
recordRequest(true, 1250); // success, 1.25s response time

// Record errors
recordError(ErrorCategory.EMAIL_DELIVERY, "high", "SMTP timeout");

// Record email events
recordEmailEvent("sent");
recordEmailEvent("delivered");
```

### 6. Metrics Collection (`lib/monitoring/metrics.ts`)

**Features:**

- Time-series metrics storage
- Performance profiling per endpoint
- Business metrics tracking
- System resource monitoring
- Custom metrics with tagging
- Multiple export formats (JSON, Prometheus, CSV)

**Metric Types:**

- **Counter**: Incrementing values (requests, errors)
- **Gauge**: Current values (memory usage, connections)
- **Histogram**: Value distributions (response times)
- **Timer**: Duration measurements
- **Rate**: Events per time unit

**Usage:**

```typescript
import {
  recordMetric,
  recordHttpRequest,
  metricsCollector,
} from "lib/monitoring/metrics";

// Record custom metrics
recordMetric("custom_operations", 1, { type: "upload" });

// Record HTTP requests (automatic)
recordHttpRequest("POST", "/api/generate-report", 200, 1500);

// Get performance profiles
const profile = metricsCollector.getPerformanceProfile("/api/send-email");
```

## Monitoring Dashboard

### API Endpoints

#### Dashboard Data (`/api/monitoring/dashboard`)

```http
GET /api/monitoring/dashboard?view=overview&period=1h
X-API-Key: your-monitoring-api-key
```

**Views Available:**

- `overview`: Complete system overview
- `health`: Health check details
- `performance`: Performance metrics
- `business`: Business metrics
- `alerts`: Alert information
- `trends`: Historical trends
- `debug`: Debug information

#### Health Check (`/api/monitoring/health`)

```http
GET /api/monitoring/health?detailed=true&force=false
```

#### Metrics Export (`/api/monitoring/metrics`)

```http
GET /api/monitoring/metrics?format=json&period=1h
GET /api/monitoring/metrics?format=prometheus
GET /api/monitoring/metrics?format=business
```

#### Alerts Management (`/api/monitoring/alerts`)

```http
GET /api/monitoring/alerts?action=active
POST /api/monitoring/alerts?action=acknowledge&alertId=alert-123
```

## Configuration

### Environment Variables

```bash
# Monitoring System
MONITORING_ENABLED=true
LOG_LEVEL=INFO

# Health Monitoring
HEALTH_CHECK_ENABLED=true
HEALTH_CHECK_INTERVAL=300000

# Production Monitoring
PRODUCTION_MONITORING_ENABLED=true
PRODUCTION_MONITORING_INTERVAL=60000

# Metrics
METRICS_ENABLED=true
METRICS_RETENTION=7d

# Debugging
DEBUG_MONITORING_ENABLED=true
TRACE_RETENTION=24h

# Alerting
ALERTS_ENABLED=true
ALERT_WEBHOOK_URL=https://hooks.slack.com/services/...
SLACK_WEBHOOK_URL=https://hooks.slack.com/services/...
ALERT_EMAIL=ops@yourcompany.com

# API Keys
MONITORING_API_KEY=your-secure-monitoring-key
```

### Initialization

```typescript
import { initializeMonitoring } from "lib/monitoring";

// Initialize monitoring system
await initializeMonitoring();

// Or manual initialization
import { monitoringSystem } from "lib/monitoring";
await monitoringSystem.initialize();
```

## Usage Examples

### Basic API Monitoring

```typescript
import { withBenchBotMonitoring } from "lib/monitoring/middleware";

async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
  requestLogger: BenchBotLogger
) {
  try {
    requestLogger.info("Processing request", { userId: req.body.userId });

    const result = await someOperation();

    requestLogger.info("Request completed successfully");
    res.status(200).json({ success: true, result });
  } catch (error) {
    requestLogger.error("Request failed", error, { context: "operation" });
    res.status(500).json({ error: "Internal server error" });
  }
}

export default withBenchBotMonitoring(handler, "/api/my-endpoint");
```

### Email Flow Monitoring

```typescript
import { withEmailMonitoring, startEmailTrace } from "lib/monitoring";

async function emailHandler(
  req: NextApiRequest,
  res: NextApiResponse,
  requestLogger: BenchBotLogger
) {
  const traceId = startEmailTrace(clientName, emailAddress);

  try {
    // Your email logic here
    requestLogger.info("Email sent successfully", { traceId });
    res.status(200).json({ success: true, traceId });
  } catch (error) {
    requestLogger.error("Email failed", error, { traceId });
    res.status(500).json({ error: "Email delivery failed", traceId });
  }
}

export default withEmailMonitoring(emailHandler);
```

### Custom Metrics

```typescript
import { recordMetric, recordBusinessEvent } from "lib/monitoring";

// Record custom business metrics
recordBusinessEvent("report", "generated", clientName);
recordBusinessEvent("email", "sent", clientName);

// Record custom performance metrics
recordMetric("report_generation_time", 2500, {
  client: clientName,
  type: "weekly",
});
```

## Alerting

### Alert Channels

1. **Slack Integration**
   - Real-time notifications
   - Rich message formatting
   - Alert acknowledgment

2. **Webhook Integration**
   - Custom webhook endpoints
   - JSON payload format
   - Retry logic

3. **Email Alerts**
   - Critical issue notifications
   - Daily/weekly summaries
   - Escalation support

4. **Console Logging**
   - Always available fallback
   - Structured log format

### Alert Types

- **Critical**: Immediate attention required
- **High**: Action needed within hours
- **Medium**: Action needed within day
- **Low**: Informational

## Troubleshooting

### Common Issues

1. **Missing API Keys**
   - Check environment variables
   - Validate API key formats
   - Review health check results

2. **High Memory Usage**
   - Monitor system resources
   - Check for memory leaks
   - Review metrics retention settings

3. **Email Delivery Problems**
   - Check Resend API status
   - Validate email addresses
   - Review email flow traces

4. **Performance Issues**
   - Check response time trends
   - Monitor external API latency
   - Review slow endpoints

### Debug Information

```http
GET /api/monitoring/dashboard?view=debug
```

Provides:

- Active email traces
- Recent system logs
- Error patterns
- Performance bottlenecks

## Best Practices

1. **Use Request Loggers**: Always use request-scoped loggers for correlation
2. **Monitor Critical Paths**: Wrap all important API endpoints
3. **Set Appropriate Log Levels**: Use INFO for business events, DEBUG for details
4. **Regular Health Checks**: Monitor the monitoring dashboard regularly
5. **Alert Fatigue Prevention**: Tune alert thresholds to avoid noise
6. **Trace Email Issues**: Use email flow tracing for delivery problems
7. **Performance Baselines**: Establish performance baselines for comparison

## Security Considerations

- API keys are required for monitoring endpoints
- Sensitive data is masked in logs (emails, API keys)
- Monitoring data is not cached beyond retention periods
- Access logs track all monitoring dashboard usage
- Alert channels should use secure webhooks (HTTPS)

## Metrics Retention

- **Real-time metrics**: 1 hour sliding window
- **System metrics**: 24 hours detailed, 7 days aggregated
- **Business metrics**: 30 days detailed
- **Error logs**: 7 days
- **Email traces**: 24 hours
- **Health checks**: 7 days

This monitoring system ensures that issues like the recent email formatting problems are caught early through comprehensive validation, tracing, and alerting.
