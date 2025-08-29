# BenchBot Comprehensive Logging and Monitoring System

## Overview

This document describes the comprehensive logging and monitoring system designed for BenchBot, a Next.js application that processes marketing data and generates PDF reports via email. The system is optimized for production use on Vercel with structured logging, error detection, performance monitoring, and diagnostic capabilities.

## Architecture

### Core Components

1. **Logger (`lib/logger.ts`)** - Structured logging with correlation tracking
2. **Monitor (`lib/monitoring.ts`)** - Error detection and performance monitoring
3. **Middleware (`lib/middleware.ts`)** - Request/response monitoring and tracking
4. **Vercel Config (`lib/vercel-config.ts`)** - Vercel-specific optimizations
5. **Diagnostics API (`pages/api/diagnostics.ts`)** - System health endpoint

## Features

### 1. Structured Logging System

#### Log Levels

- **DEBUG** (0) - Detailed debugging information
- **INFO** (1) - General informational messages
- **WARN** (2) - Warning conditions that need attention
- **ERROR** (3) - Error conditions that affect functionality
- **FATAL** (4) - Critical errors that may cause system failure

#### Log Format

```json
{
  "level": "INFO",
  "message": "Email sent successfully",
  "correlationId": "req_1673123456789_abc123def",
  "timestamp": "2024-01-01T12:00:00.000Z",
  "environment": "production",
  "operation": "email_send",
  "duration": 1234,
  "performance": {
    "duration": 1234,
    "memoryUsage": {...},
    "timestamp": 1673123456789
  },
  "tags": ["email", "success"]
}
```

#### Usage Examples

```typescript
import { createLogger } from "../lib/logger";

const logger = createLogger(req);

// Business operation logging
logger.logEmailStart({
  to: "user@example.com",
  clientName: "Acme Corp",
  hasPdf: true,
});
logger.logEmailSuccess("email_123", 1500, true);
logger.logEmailFailure(error, {
  to: "user@example.com",
  clientName: "Acme Corp",
});

// PDF generation logging
logger.logPdfStart("Acme Corp", 8);
logger.logPdfSuccess(2048576, 3000, "Acme Corp");
logger.logPdfFailure(error, "Acme Corp");

// Data processing logging
logger.logDataProcessingStart("report.csv", 150);
logger.logDataProcessingWarning("NaN values detected", { count: 3 });
logger.logDataProcessingError(error, {
  fileName: "report.csv",
  step: "validation",
});
```

### 2. Error Detection and Monitoring

#### Error Categories

- **Email Delivery Failures** - Authentication, rate limits, invalid recipients
- **PDF Generation Failures** - Memory exhaustion, generation timeouts, font errors
- **Data Processing Errors** - NaN values, calculation failures, format issues
- **API Timeouts** - Request timeouts, performance degradation
- **Environment Configuration** - Missing API keys, service unavailability

#### Error Severity Levels

- **CRITICAL** - System-breaking issues requiring immediate attention
- **HIGH** - Functionality-impacting errors needing quick resolution
- **MEDIUM** - Issues that may affect user experience
- **LOW** - Minor issues that don't impact core functionality

#### Circuit Breaker Pattern

The system implements circuit breakers for:

- Email service (opens after 5 failures)
- PDF service (opens after 5 failures)
- API service (opens after 5 failures)

### 3. Performance Monitoring

#### Tracked Metrics

- API response times
- PDF generation duration
- Email sending duration
- Memory usage patterns
- Request throughput

#### Performance Thresholds

```typescript
{
  apiResponseTime: 30000,    // 30 seconds
  pdfGenerationTime: 45000,  // 45 seconds
  emailSendTime: 15000,      // 15 seconds
  memoryUsage: 512 * 1024 * 1024, // 512MB
  errorRate: 5               // 5%
}
```

### 4. Request Tracking and Correlation

#### Correlation IDs

Every request gets a unique correlation ID for tracing across operations:

```
req_1673123456789_abc123def
```

#### Request Flow Tracking

```typescript
// Automatic tracking via middleware
export default withEmailMonitoring(
  async (req: MonitoredRequest, res: MonitoredResponse) => {
    req.logger.info("Processing email request");
    // Your API logic here
    // All operations automatically tracked with same correlation ID
  }
);
```

## Implementation

### 1. Basic API Endpoint with Logging

```typescript
import {
  withMonitoring,
  MonitoredRequest,
  MonitoredResponse,
} from "../lib/middleware";

async function handler(req: MonitoredRequest, res: MonitoredResponse) {
  req.logger.info("Processing request", { endpoint: req.url });

  try {
    // Your business logic
    const result = await processData();

    req.logger.info("Request completed successfully");
    res.json({ success: true, data: result });
  } catch (error) {
    req.logger.error("Request failed", error);
    res.status(500).json({ success: false, error: "Processing failed" });
  }
}

export default withMonitoring(handler);
```

### 2. Email API with Specialized Monitoring

```typescript
import {
  withEmailMonitoring,
  MonitoredRequest,
  MonitoredResponse,
  OperationMonitor,
} from "../lib/middleware";

async function emailHandler(req: MonitoredRequest, res: MonitoredResponse) {
  const { logger, monitor } = req;

  // Specialized email monitoring
  const emailMonitor = new OperationMonitor(logger, monitor, "email_sending");

  const result = await emailMonitor.trackOperation(
    async () => {
      // Email sending logic
      return await sendEmail(emailData);
    },
    { to: emailData.to, clientName: emailData.clientName }
  );

  res.json({ success: true, emailId: result.id });
}

export default withEmailMonitoring(emailHandler);
```

### 3. Standalone Logging (Non-Request Context)

```typescript
import { globalLogger } from "../lib/logger";

async function backgroundTask() {
  globalLogger.info("Background task started");

  try {
    await processData();
    globalLogger.info("Background task completed");
  } catch (error) {
    globalLogger.error("Background task failed", error);
  }
}
```

## Vercel Deployment Configuration

### Environment Variables

#### Required

```env
RESEND_API_KEY=re_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
OPENAI_API_KEY=sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

#### Optional

```env
LOG_LEVEL=INFO                    # DEBUG, INFO, WARN, ERROR, FATAL
AGENCY_EMAIL=agency@example.com   # For sending copies
DIAGNOSTICS_TOKEN=secure_token    # Access to diagnostics endpoint
ENABLE_DEBUG_LOGS=false          # Enable debug logs in production
```

### Vercel Function Configuration

Add to `vercel.json`:

```json
{
  "functions": {
    "pages/api/**/*.ts": {
      "memory": 1024,
      "maxDuration": 30
    }
  }
}
```

### Log Access in Vercel

1. **Development**: All logs visible in local console
2. **Production**: Logs available in Vercel dashboard under "Functions" tab
3. **Real-time**: Use `vercel logs` CLI command

## Monitoring and Diagnostics

### Diagnostics API Endpoint

Access comprehensive system diagnostics:

```http
GET /api/diagnostics
Authorization: Bearer [DIAGNOSTICS_TOKEN]
```

Response includes:

- System health status
- Active error patterns
- Performance metrics
- Environment configuration status
- Circuit breaker states
- Actionable recommendations

### Sample Diagnostics Response

```json
{
  "status": "ok",
  "timestamp": "2024-01-01T12:00:00.000Z",
  "systemHealth": "healthy",
  "diagnostics": {
    "systemHealth": "healthy",
    "activeErrors": [],
    "performanceMetrics": {
      "avgResponseTime": 1234,
      "memoryUtilization": 65.2,
      "errorRate": 2.1,
      "throughput": 150
    },
    "environmentStatus": {
      "resendApiKey": true,
      "openaiApiKey": true,
      "agencyEmail": true,
      "nodeVersion": "v18.17.0",
      "deployment": "vercel"
    },
    "recommendations": ["System operating normally - continue monitoring"]
  }
}
```

## Production Best Practices

### 1. Log Sampling

In production, logs are sampled at 10% to reduce noise:

```typescript
export const VERCEL_CONFIG = {
  samplingRate: process.env.NODE_ENV === "production" ? 10 : 100,
};
```

### 2. Memory Management

- Logs are optimized for Vercel's 32KB limit per entry
- Circular references removed automatically
- Stack traces compressed for error logs

### 3. Performance Optimization

- Cold start detection and tracking
- Memory usage monitoring with thresholds
- Automatic performance degradation alerts

### 4. Security

- No sensitive data in logs (API keys masked)
- Diagnostics endpoint secured with token
- Development-only debug information

## Troubleshooting

### Common Issues

#### 1. Logs Not Appearing in Vercel

**Solution**: Check log level and sampling rate settings

#### 2. High Memory Usage Alerts

**Solution**: Monitor PDF generation complexity and file sizes

#### 3. Email Delivery Failures

**Solution**: Check Resend API key and rate limits

#### 4. Circuit Breaker Activated

**Solution**: Check service status and error patterns in diagnostics

### Error Investigation Process

1. **Check Diagnostics Endpoint**: `/api/diagnostics` for system overview
2. **Review Error Patterns**: Look for recurring issues and suggested fixes
3. **Examine Correlation IDs**: Trace specific request flows
4. **Check Performance Metrics**: Identify bottlenecks
5. **Validate Environment**: Ensure all required variables are set

## Log Analysis Examples

### 1. Find All Email Failures

```bash
# In Vercel logs, filter by:
level:"ERROR" tags:"email"
```

### 2. Track Specific Request

```bash
# Using correlation ID:
correlationId:"req_1673123456789_abc123def"
```

### 3. Performance Issues

```bash
# Slow requests:
duration:>30000
```

### 4. Memory Issues

```bash
# High memory usage:
tags:"performance" memoryUsage.heapUsed:>500000000
```

## Future Enhancements

1. **External Monitoring Integration** - Datadog, New Relic, Sentry
2. **Log Aggregation** - Centralized logging service
3. **Real-time Alerting** - Slack/Email notifications for critical errors
4. **Performance Dashboards** - Grafana/CloudWatch integration
5. **Automated Remediation** - Self-healing for common issues

This comprehensive logging system provides full observability for BenchBot in production, enabling quick issue identification and resolution while maintaining optimal performance.
