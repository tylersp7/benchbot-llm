# BenchBot Logging Guide

This document describes the comprehensive logging infrastructure implemented in BenchBot for monitoring, debugging, and maintaining the application in production environments.

## Overview

BenchBot's logging system provides structured, contextual logging with multiple severity levels and specialized event tracking for forecasting, monitoring, and API operations.

## Core Components

### BenchBotLogger Class

The main logging interface is provided by the `BenchBotLogger` class in `benchbot_logging.py`:

```python
from benchbot_logging import logger

# Basic logging
logger.info("Processing CSV file", extra={"file_size": 1024, "rows": 100})
logger.error("Failed to process data", extra={"error": str(e), "user_id": "123"})

# Forecasting-specific logging
logger.log_forecasting_event("trend_calculation", {
    "metric": "CTR",
    "periods": 7,
    "accuracy": 0.85
})

# Performance logging
with logger.performance_timer("csv_processing"):
    # Your code here
    pass
```

### Log Levels

The system uses standard Python logging levels:
- **DEBUG**: Detailed diagnostic information
- **INFO**: General operational messages
- **WARNING**: Potential issues that don't prevent operation
- **ERROR**: Error conditions that may impact functionality
- **CRITICAL**: Serious errors that may cause system failure

## Configuration

### Environment Variables

Configure logging behavior with these environment variables:

```bash
# Set log level (DEBUG, INFO, WARNING, ERROR, CRITICAL)
LOG_LEVEL=INFO

# Enable/disable file logging
LOG_TO_FILE=true

# Set log file path
LOG_FILE_PATH=./logs/benchbot.log

# Enable/disable console logging
LOG_TO_CONSOLE=true

# Set maximum log file size (in MB)
MAX_LOG_FILE_SIZE=50

# Set number of backup log files to keep
LOG_BACKUP_COUNT=5
```

### Programmatic Configuration

```python
from benchbot_logging import configure_logger

# Configure with custom settings
configure_logger(
    level="INFO",
    log_to_file=True,
    log_file_path="./custom.log",
    log_to_console=True
)
```

## Log Structure

All logs are output in JSON format for easy parsing and analysis:

```json
{
    "timestamp": "2024-08-29T10:30:45.123Z",
    "level": "INFO",
    "logger": "benchbot",
    "message": "Processing forecasting request",
    "context": {
        "user_id": "user_123",
        "request_id": "req_456",
        "session_id": "sess_789"
    },
    "extra": {
        "metric_count": 5,
        "forecast_periods": 30,
        "industry": "b2b_saas"
    },
    "performance": {
        "duration_ms": 150,
        "memory_mb": 45.2
    }
}
```

## Specialized Logging Functions

### Forecasting Events

```python
logger.log_forecasting_event("prediction_generated", {
    "metric": "Conversion Rate",
    "forecast_method": "linear_regression",
    "confidence": 0.92,
    "periods": 14
})
```

### API Operations

```python
logger.log_api_operation("generate_report", {
    "endpoint": "/api/generate-report",
    "method": "POST",
    "status_code": 200,
    "response_time_ms": 2500,
    "user_id": "user_123"
})
```

### Performance Monitoring

```python
# Context manager for automatic timing
with logger.performance_timer("data_processing"):
    process_csv_data(df)

# Manual performance logging
start_time = time.time()
result = expensive_operation()
logger.log_performance("expensive_operation", 
                      duration_ms=(time.time() - start_time) * 1000,
                      success=True)
```

### Error Tracking

```python
try:
    risky_operation()
except Exception as e:
    logger.log_error("risky_operation_failed", e, context={
        "user_id": user_id,
        "operation": "csv_processing",
        "retry_count": 3
    })
```

## Context Management

The logging system supports thread-local context for maintaining request-specific information:

```python
from benchbot_logging import logger

# Set context for the current thread/request
logger.set_context({
    "user_id": "user_123",
    "request_id": "req_456",
    "session_id": "sess_789"
})

# All subsequent logs in this thread will include this context
logger.info("Starting processing")  # Will include user_id, request_id, session_id

# Clear context when done
logger.clear_context()
```

## Integration with FastAPI

The logging system integrates seamlessly with FastAPI applications:

```python
from fastapi import FastAPI, Request
from benchbot_logging import logger
import uuid

app = FastAPI()

@app.middleware("http")
async def logging_middleware(request: Request, call_next):
    request_id = str(uuid.uuid4())
    logger.set_context({
        "request_id": request_id,
        "method": request.method,
        "url": str(request.url)
    })
    
    start_time = time.time()
    response = await call_next(request)
    duration = (time.time() - start_time) * 1000
    
    logger.log_api_operation("http_request", {
        "status_code": response.status_code,
        "duration_ms": duration
    })
    
    logger.clear_context()
    return response
```

## Log Analysis and Monitoring

### Log Aggregation

Logs can be aggregated using standard tools:

```bash
# View recent errors
grep '"level": "ERROR"' logs/benchbot.log | tail -10

# Count forecasting events by type
grep 'forecasting_event' logs/benchbot.log | jq -r '.extra.event_type' | sort | uniq -c

# Monitor API response times
grep 'api_operation' logs/benchbot.log | jq -r '.extra.response_time_ms' | awk '{sum+=$1; count++} END {print "Average:", sum/count "ms"}'
```

### Integration with Monitoring Systems

The structured JSON format makes it easy to integrate with log aggregation systems:

- **ELK Stack**: Use Filebeat to ship logs to Elasticsearch
- **Fluentd**: Configure to parse JSON logs and forward to various backends
- **CloudWatch**: Use the CloudWatch agent to collect and analyze logs
- **Datadog**: Use the Datadog agent for log collection and analysis

## Best Practices

### 1. Use Appropriate Log Levels
```python
# Good
logger.debug("Detailed processing step", extra={"step": 5, "total": 10})
logger.info("User uploaded file", extra={"filename": "report.csv", "size": 1024})
logger.warning("Unusual data pattern detected", extra={"metric": "CTR", "value": 0.001})
logger.error("Failed to generate forecast", extra={"error": str(e)})

# Avoid
logger.info("Debug info that's not important")  # Use DEBUG level
logger.error("User uploaded file")  # Use INFO level
```

### 2. Include Relevant Context
```python
# Good
logger.info("Processing complete", extra={
    "processing_time_ms": 1500,
    "rows_processed": 1000,
    "metrics_calculated": 8,
    "forecasts_generated": 3
})

# Avoid
logger.info("Processing complete")  # No useful context
```

### 3. Use Structured Data
```python
# Good
logger.log_forecasting_event("trend_analysis", {
    "metric": "Conversions",
    "trend": "increasing",
    "confidence": 0.85,
    "method": "linear_regression"
})

# Avoid
logger.info("Trend analysis: Conversions increasing with 85% confidence using linear regression")
```

### 4. Handle Sensitive Data
```python
# Good
logger.info("User authentication", extra={
    "user_id": user_id,  # OK to log
    "success": True
})

# Avoid
logger.info("User login", extra={
    "password": password,  # Never log passwords
    "api_key": api_key     # Never log API keys
})
```

## Troubleshooting

### Common Issues

1. **Logs Not Appearing**
   - Check LOG_LEVEL environment variable
   - Verify log file permissions
   - Ensure LOG_TO_CONSOLE or LOG_TO_FILE is enabled

2. **Log File Too Large**
   - Adjust MAX_LOG_FILE_SIZE setting
   - Increase LOG_BACKUP_COUNT for more history
   - Implement log rotation in production

3. **Performance Impact**
   - Use DEBUG level only in development
   - Avoid logging in tight loops
   - Consider asynchronous logging for high-throughput scenarios

### Debug Mode

Enable debug mode for verbose logging:

```python
from benchbot_logging import logger

logger.enable_debug_mode()
# Now all DEBUG level messages will be shown
```

## Production Considerations

### 1. Log Rotation
Implement proper log rotation to prevent disk space issues:

```bash
# Example logrotate configuration
/path/to/benchbot.log {
    daily
    rotate 30
    compress
    delaycompress
    missingok
    notifempty
    copytruncate
}
```

### 2. Centralized Logging
Consider using centralized logging solutions in production:
- Ship logs to Elasticsearch, Splunk, or CloudWatch
- Use structured JSON format for easy parsing
- Implement log aggregation across multiple instances

### 3. Alerting
Set up alerts based on log patterns:
- ERROR level messages
- High API response times
- Forecasting accuracy drops
- System resource warnings

This logging infrastructure provides comprehensive observability into BenchBot's operations, making it easier to monitor performance, debug issues, and maintain the system in production environments.