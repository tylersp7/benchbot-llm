# BenchBot Architecture Guide

This document provides a comprehensive overview of BenchBot's system architecture, including the forecasting system, monitoring infrastructure, and overall design decisions.

## System Overview

BenchBot is a business intelligence platform that transforms CSV marketing data into strategic insights with predictive analytics. The system has evolved from a simple "what happened" reporting tool into a sophisticated "what to do next" strategic advisory platform.

### High-Level Architecture

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Frontend      │    │    Backend      │    │  External APIs  │
│  (Next.js)      │───▶│   (FastAPI)     │───▶│   (OpenAI)      │
│                 │    │                 │    │                 │
│ • Upload UI     │    │ • API Endpoints │    │ • GPT Analysis  │
│ • Auth (Clerk)  │    │ • Data Process  │    │ • Embeddings    │
│ • Payments      │    │ • Forecasting   │    │                 │
│ • Report View   │    │ • Monitoring    │    │                 │
│ • PDF Export    │    │ • Benchmarks    │    │                 │
│ • CSV Export    │    │                 │    │                 │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                       │
         │                       ▼
         │              ┌─────────────────┐
         │              │   Infrastructure │
         │              │                 │
         │              │ • Logging       │
         │              │ • Monitoring    │
         │              │ • Diagnostics   │
         └──────────────▶│ • Testing       │
                        │ • CI/CD         │
                        │ • Benchmarks    │
                        └─────────────────┘
```

## Core Components

### 1. Frontend Architecture (`/frontend`)

#### Technology Stack
- **Framework**: Next.js 13+ with App Router
- **Language**: TypeScript for type safety
- **Styling**: Tailwind CSS for responsive design
- **Authentication**: Clerk for user management
- **Payments**: Stripe integration
- **State Management**: React hooks and context
- **File Processing**: PapaParse for CSV handling

#### Key Components

```typescript
// Component hierarchy
App
├── Layout (authentication, navigation)
├── Pages
│   ├── Landing (marketing, features)
│   ├── Upload (file upload, processing)
│   ├── Dashboard (reports, history)
│   └── Settings (user preferences)
├── Components
│   ├── ReportCard (summary display)
│   ├── ForecastingInsights (forecasting UI with tabs)
│   ├── ClientCharts (interactive Recharts)
│   ├── MetricTable (KPI display with tooltips)
│   ├── DataWarnings (quality alerts)
│   ├── SpendChangeAnalysis (AI insights)
│   ├── PDFGenerator (client-side PDF export)
│   ├── CSVExporter (comprehensive data export)
│   └── FileUpload (drag-drop interface)
└── API Routes
    ├── /api/health (backend health check)
    ├── /api/generate-report (report generation)
    └── /api/diagnostics (system status)
```

### 2. Backend Architecture (`/backend`)

#### Technology Stack
- **Framework**: FastAPI for high-performance APIs
- **Language**: Python 3.9+ with type hints
- **Data Processing**: Pandas for CSV manipulation
- **AI Integration**: OpenAI GPT for insights
- **PDF Generation**: FPDF2 with Unicode support
- **Validation**: Pydantic for data models
- **Monitoring**: Custom metrics and health checks

#### Core Modules

```python
# Module structure
backend/
├── benchbot_api.py          # Main FastAPI application
├── benchbot_schema.py       # Pydantic data models
├── benchbot_format.py       # Data formatting utilities
├── benchbot_forecasting.py  # Forecasting algorithms
├── benchbot_benchmarks.py   # Industry benchmarks
├── benchbot_logging.py      # Structured logging
├── benchbot_monitoring.py   # System monitoring
├── benchbot_diagnostics.py  # Health diagnostics
└── tests/                   # Comprehensive test suite
```

## Data Flow Architecture

### 1. Request Processing Pipeline

```
CSV Upload → Data Validation → Processing → AI Analysis → PDF Generation → Response
     │              │              │            │             │            │
     ▼              ▼              ▼            ▼             ▼            ▼
┌─────────┐  ┌─────────────┐  ┌─────────┐  ┌─────────┐  ┌─────────┐  ┌─────────┐
│PapaParse│  │   Pydantic  │  │ Pandas  │  │ OpenAI  │  │  FPDF2  │  │  JSON   │
│CSV Parse│  │ Validation  │  │Analysis │  │   GPT   │  │   PDF   │  │Response │
└─────────┘  └─────────────┘  └─────────┘  └─────────┘  └─────────┘  └─────────┘
```

### 2. Forecasting Pipeline

```
Historical Data → Feature Engineering → Algorithm Selection → Prediction → Validation → Insights
       │                 │                    │               │            │           │
       ▼                 ▼                    ▼               ▼            ▼           ▼
┌─────────────┐  ┌─────────────┐  ┌─────────────────┐  ┌──────────┐  ┌─────────┐  ┌──────────┐
│ CSV Metrics │  │ Trend Calc  │  │Moving Avg/Linear│  │Time Series│  │Confidence│  │Strategic │
│Spend, CTR,  │  │Seasonality  │  │ Regression      │  │ Forecast │  │ Scoring │  │  Advice  │
│Conversions  │  │Growth Rates │  │Pattern Matching │  │  Values  │  │ Quality │  │   AI     │
└─────────────┘  └─────────────┘  └─────────────────┘  └──────────┘  └─────────┘  └──────────┘
```

### 3. Monitoring Data Flow

```
API Requests → Metrics Collection → Storage → Analysis → Alerting → Dashboard
     │               │               │         │          │          │
     ▼               ▼               ▼         ▼          ▼          ▼
┌─────────┐    ┌─────────────┐    ┌──────┐   ┌──────┐   ┌──────┐   ┌──────────┐
│FastAPI  │    │ Custom      │    │In-   │   │Trend │   │Email │   │REST API  │
│Endpoint │    │ Decorators  │    │Memory│   │Alert │   │Slack │   │/monitoring│
│Calls    │    │ & Counters  │    │Store │   │Logic │   │WebHook│  │ Status   │
└─────────┘    └─────────────┘    └──────┘   └──────┘   └──────┘   └──────────┘
```

## Data Models and Schema

### 1. Core Pydantic Models

```python
# Primary data structures
class ClientReportV1(BaseModel):
    """Main report structure with forecasting integration."""
    client: str
    period_label: str
    generated_at: datetime
    
    # Core metrics
    metrics: Dict[str, MetricDelta]
    channel_insights: List[ChannelInsight]
    
    # Forecasting data (NEW)
    forecasting_data: Optional[PredictiveReport] = None
    
    # Strategic recommendations
    recommendations: Recommendation
    monitoring_plan: MonitoringPlan

class PredictiveReport(BaseModel):
    """Forecasting and predictive analytics data."""
    trend_projections: List[TrendProjection]
    industry_benchmarks: List[IndustryBenchmark]
    forecast_insights: List[ForecastInsight]
    danger_zones: List[str]
    growth_opportunities: List[str]

class TrendProjection(BaseModel):
    """Individual metric forecast."""
    metric_name: str
    period: str  # "7_day", "14_day", "30_day"
    method: str  # "moving_average", "linear_regression"
    projected_values: List[float]
    confidence: float
    trend_direction: str  # "increasing", "decreasing", "stable"
```

### 2. Industry Benchmark Structure

```python
# Benchmark data organization
INDUSTRY_BENCHMARKS = {
    "b2b_saas": {
        "CTR": {"p25": 0.012, "p50": 0.018, "p75": 0.025, "p90": 0.035},
        "CVR": {"p25": 0.015, "p50": 0.025, "p75": 0.040, "p90": 0.060},
        "CPA": {"p25": 150, "p50": 250, "p75": 400, "p90": 600}
    },
    "ecommerce": {
        "CTR": {"p25": 0.008, "p50": 0.015, "p75": 0.022, "p90": 0.032},
        "CVR": {"p25": 0.010, "p50": 0.020, "p75": 0.035, "p90": 0.055},
        "CPA": {"p25": 80, "p50": 120, "p75": 180, "p90": 250}
    }
    # ... additional industries
}
```

## Forecasting System Architecture

### 1. Algorithm Architecture

```python
# Forecasting algorithm hierarchy
class ForecastingService:
    """Main forecasting orchestrator."""
    
    def __init__(self):
        self.predictors = {
            'moving_average': MovingAveragePredictor(),
            'linear_regression': LinearRegressionPredictor(),
            'seasonal': SeasonalPredictor()  # Future enhancement
        }
    
    def generate_trend_projections(self, df, periods):
        """Generate forecasts using multiple algorithms."""
        projections = []
        
        for metric in ['CTR', 'CVR', 'CPA', 'Spend', 'Conversions']:
            if metric in df.columns:
                # Select best predictor based on data characteristics
                predictor = self._select_predictor(df[metric])
                
                for period in periods:
                    forecast = predictor.predict(df[metric], period)
                    projections.append(TrendProjection(
                        metric_name=metric,
                        period=period,
                        method=predictor.name,
                        projected_values=forecast.values,
                        confidence=forecast.confidence
                    ))
        
        return projections
```

### 2. Prediction Algorithms

#### Moving Average Predictor
```python
class MovingAveragePredictor:
    """Simple moving average forecasting."""
    
    def __init__(self, window_size=7):
        self.window_size = window_size
        self.name = "moving_average"
    
    def predict(self, data: np.ndarray, periods: int) -> ForecastResult:
        """Generate moving average forecast."""
        # Calculate rolling mean
        recent_mean = np.mean(data[-self.window_size:])
        
        # Project forward with trend adjustment
        trend = self._calculate_trend(data)
        projections = [recent_mean + (trend * i) for i in range(1, periods + 1)]
        
        # Calculate confidence based on historical variance
        confidence = self._calculate_confidence(data, projections)
        
        return ForecastResult(
            values=projections,
            confidence=confidence,
            method=self.name
        )
```

#### Linear Regression Predictor
```python
class LinearRegressionPredictor:
    """Linear regression forecasting."""
    
    def predict(self, data: np.ndarray, periods: int) -> ForecastResult:
        """Generate linear regression forecast."""
        # Prepare time series data
        X = np.arange(len(data)).reshape(-1, 1)
        y = data
        
        # Fit linear model
        model = LinearRegression().fit(X, y)
        
        # Generate predictions
        future_X = np.arange(len(data), len(data) + periods).reshape(-1, 1)
        projections = model.predict(future_X)
        
        # Calculate confidence from R-squared
        confidence = model.score(X, y)
        
        return ForecastResult(
            values=projections.tolist(),
            confidence=confidence,
            method="linear_regression"
        )
```

## Monitoring and Observability Architecture

### 1. Metrics Collection

```python
# Monitoring system architecture
class BenchBotMonitor:
    """Central monitoring coordinator."""
    
    def __init__(self):
        self.metrics_store = {}
        self.alerts = AlertManager()
        self.health_checks = HealthChecker()
    
    def record_api_call(self, endpoint: str, duration_ms: float, status_code: int):
        """Record API performance metrics."""
        key = f"api.{endpoint.replace('/', '_')}"
        self._increment_counter(f"{key}.calls")
        self._record_histogram(f"{key}.duration_ms", duration_ms)
        self._increment_counter(f"{key}.status_{status_code}")
    
    def record_forecasting_metric(self, operation: str, duration_ms: float, success: bool):
        """Track forecasting operations."""
        self._increment_counter(f"forecasting.{operation}.calls")
        self._record_histogram(f"forecasting.{operation}.duration_ms", duration_ms)
        
        if not success:
            self._increment_counter(f"forecasting.{operation}.errors")
            self.alerts.trigger("forecasting_error", operation)
```

### 2. Health Check System

```python
class HealthChecker:
    """Comprehensive system health monitoring."""
    
    async def run_health_checks(self) -> HealthStatus:
        """Execute all health checks."""
        checks = {
            'api_health': self._check_api_health(),
            'openai_connectivity': self._check_openai_connection(),
            'system_resources': self._check_system_resources(),
            'forecasting_engine': self._check_forecasting_engine(),
            'data_processing': self._check_data_processing()
        }
        
        # Run checks concurrently
        results = await asyncio.gather(*checks.values())
        
        return HealthStatus(
            overall_status="healthy" if all(r.healthy for r in results) else "degraded",
            checks=dict(zip(checks.keys(), results)),
            timestamp=datetime.now()
        )
```

### 3. Alerting System

```python
class AlertManager:
    """Configurable alerting system."""
    
    def __init__(self):
        self.alert_rules = [
            AlertRule(
                name="high_api_latency",
                condition=lambda m: m.get("api.duration_ms", 0) > 5000,
                severity="warning",
                cooldown=300  # 5 minutes
            ),
            AlertRule(
                name="forecasting_failure_rate",
                condition=lambda m: m.get("forecasting.error_rate", 0) > 0.1,
                severity="critical",
                cooldown=600  # 10 minutes
            )
        ]
    
    def evaluate_alerts(self, metrics: Dict[str, float]):
        """Evaluate alert conditions."""
        for rule in self.alert_rules:
            if rule.should_fire(metrics):
                self._send_alert(rule, metrics)
```

## Testing Architecture

### 1. Test Structure

```
Testing Pyramid:
    ┌─────────────────────┐
    │    E2E Tests        │  ← High-level user workflows
    │   (Frontend/API)    │
    ├─────────────────────┤
    │ Integration Tests   │  ← Component interactions
    │ (API + Services)    │
    ├─────────────────────┤
    │    Unit Tests       │  ← Individual functions
    │ (Pure Functions)    │
    └─────────────────────┘
```

### 2. Test Categories

#### Unit Tests
- **Purpose**: Test individual functions in isolation
- **Scope**: Forecasting algorithms, data validation, utility functions
- **Tools**: pytest, unittest.mock
- **Coverage Target**: >90%

#### Integration Tests
- **Purpose**: Test component interactions
- **Scope**: API endpoints, database operations, external service calls
- **Tools**: pytest with TestClient, async test support
- **Coverage Target**: >80%

#### End-to-End Tests
- **Purpose**: Test complete user workflows
- **Scope**: File upload → processing → report generation → download
- **Tools**: Playwright, Jest, React Testing Library
- **Coverage Target**: Critical user paths

#### Performance Tests
- **Purpose**: Validate performance characteristics
- **Scope**: API response times, forecasting speed, memory usage
- **Tools**: pytest-benchmark, memory-profiler
- **Targets**: API <2s, Forecasting <5s, Memory <500MB

## Deployment Architecture

### 1. Frontend Deployment (Vercel)

```yaml
# Vercel deployment configuration
# vercel.json
{
  "builds": [
    {
      "src": "package.json",
      "use": "@vercel/next"
    }
  ],
  "env": {
    "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY": "@clerk-key",
    "NEXT_PUBLIC_STRIPE_PUBLIC_KEY": "@stripe-key",
    "NEXT_PUBLIC_API_BASE_URL": "https://api.benchbot.com"
  },
  "rewrites": [
    {
      "source": "/api/(.*)",
      "destination": "https://api.benchbot.com/$1"
    }
  ]
}
```

### 2. Backend Deployment (Fly.io)

```toml
# fly.toml
[build]
  dockerfile = "Dockerfile"

[env]
  PORT = "8000"
  LOG_LEVEL = "INFO"
  ENABLE_MONITORING = "true"

[[services]]
  http_checks = []
  internal_port = 8000
  processes = ["app"]
  protocol = "tcp"
  script_checks = []

  [services.concurrency]
    hard_limit = 25
    soft_limit = 20
    type = "connections"

  [[services.ports]]
    force_https = true
    handlers = ["http"]
    port = 80

  [[services.ports]]
    handlers = ["tls", "http"]
    port = 443

  [[services.tcp_checks]]
    grace_period = "1s"
    interval = "15s"
    restart_limit = 0
    timeout = "2s"

  [[services.http_checks]]
    interval = "30s"
    grace_period = "5s"
    method = "GET"
    path = "/health"
    protocol = "http"
    timeout = "10s"
    tls_skip_verify = false
```

## Security Architecture

### 1. Authentication Flow

```
User → Clerk Auth → JWT Token → API Gateway → Backend Services
 │        │           │            │             │
 ▼        ▼           ▼            ▼             ▼
Login → Verification → Token → Middleware → Protected Routes
```

### 2. Data Protection

```python
# Security middleware implementation
@app.middleware("http")
async def security_middleware(request: Request, call_next):
    """Apply security headers and validation."""
    
    # Rate limiting
    if await rate_limiter.is_rate_limited(request.client.host):
        raise HTTPException(429, "Rate limit exceeded")
    
    # Input validation
    if request.method == "POST":
        await validate_request_size(request)
        await sanitize_inputs(request)
    
    response = await call_next(request)
    
    # Security headers
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["X-XSS-Protection"] = "1; mode=block"
    
    return response
```

## Performance Optimization

### 1. Frontend Optimizations

- **Code Splitting**: Dynamic imports for report components
- **Image Optimization**: Next.js Image component with WebP support
- **Caching**: Static asset caching with CDN
- **Lazy Loading**: Defer non-critical component loading

### 2. Backend Optimizations

- **Async Processing**: FastAPI async endpoints for I/O operations
- **Connection Pooling**: Reuse HTTP connections for OpenAI API
- **Caching**: In-memory caching for forecast results
- **Data Pipeline**: Efficient pandas operations with vectorization

### 3. Database Strategy (Future Enhancement)

```python
# Planned database integration
class DatabaseConfig:
    """Future database architecture."""
    
    # Time-series data for metrics
    metrics_db = "InfluxDB"  # For historical metrics storage
    
    # User data and sessions
    user_db = "PostgreSQL"  # For user accounts and settings
    
    # Caching layer
    cache_db = "Redis"  # For forecast caching and sessions
    
    # File storage
    file_storage = "S3"  # For CSV uploads and PDF reports
```

## Scalability Considerations

### 1. Horizontal Scaling

- **Load Balancing**: Multiple FastAPI instances behind load balancer
- **Microservices**: Split forecasting into separate service
- **Queue System**: Background job processing for large reports
- **CDN**: Global content distribution for static assets

### 2. Vertical Scaling

- **Memory Optimization**: Efficient pandas operations
- **CPU Optimization**: Vectorized computations
- **I/O Optimization**: Async operations and connection pooling
- **Storage Optimization**: Compressed data storage

### 3. Monitoring for Scale

```python
# Scalability monitoring
class ScalabilityMonitor:
    """Monitor system performance under load."""
    
    def track_resource_usage(self):
        """Monitor CPU, memory, and I/O."""
        metrics = {
            'cpu_percent': psutil.cpu_percent(),
            'memory_percent': psutil.virtual_memory().percent,
            'disk_io': psutil.disk_io_counters(),
            'network_io': psutil.net_io_counters()
        }
        return metrics
    
    def predict_scaling_needs(self, usage_trends):
        """Predict when scaling is needed."""
        # Implement predictive scaling logic
        pass
```

## CI/CD and Automation Architecture

### 1. GitHub Actions Workflows

The project uses GitHub Actions for continuous integration and deployment with comprehensive quality checks:

#### Quality Checks Workflow (`quality-checks.yml`)
```yaml
# Runs on every push and pull request
- Type checking (TypeScript compilation)
- Linting (ESLint)
- Test execution (Jest)
- Code review with specialized agent
- Documentation validation
```

#### Comprehensive Test Suite (`test.yml`)
```yaml
# Multi-stage testing pipeline
├── Unit Tests (Node 18.x, 20.x)
├── Integration Tests
├── End-to-End Tests
├── Performance Benchmarks
├── Production Health Checks (daily)
├── Security Audits
└── Code Quality Metrics
```

### 2. Automated Quality Assurance

#### Test Automation Strategy
```
┌─────────────┐     ┌──────────────┐     ┌─────────────┐
│   Commit    │────▶│  Pre-checks  │────▶│    Build    │
└─────────────┘     └──────────────┘     └─────────────┘
                            │                     │
                            ▼                     ▼
                    ┌──────────────┐     ┌─────────────┐
                    │    Tests     │────▶│   Deploy    │
                    └──────────────┘     └─────────────┘
                            │
                            ▼
                    ┌──────────────┐
                    │  Monitoring  │
                    └──────────────┘
```

#### Quality Gates
- **Pre-commit**: Type checking, linting
- **Pull Request**: All tests must pass
- **Main Branch**: Full test suite + security audit
- **Production**: Daily health checks at 6 AM UTC

### 3. Test Coverage Requirements

```
Test Type           | Coverage | Frequency
--------------------|----------|------------
Unit Tests          | >95%     | Every commit
Integration Tests   | >80%     | Every PR
E2E Tests          | Critical | Every PR
Performance Tests   | Baseline | Daily
Security Audits     | Full     | Weekly
Production Health   | 100%     | Daily
```

### 4. Deployment Pipeline

#### Frontend Deployment (Vercel)
```
Git Push → Vercel Build → Preview Deploy → Production Deploy
    │           │              │                │
    ▼           ▼              ▼                ▼
Webhook → Next.js Build → Test URLs → Automatic Rollout
```

#### Backend Deployment (Fly.io)
```
Git Push → Docker Build → Fly Deploy → Health Check
    │           │             │            │
    ▼           ▼             ▼            ▼
CI Tests → Container → Rolling Update → Monitoring
```

## Future Architecture Enhancements

### 1. Machine Learning Pipeline

```python
# Planned ML architecture
class MLPipeline:
    """Advanced ML forecasting pipeline."""
    
    def __init__(self):
        self.models = {
            'arima': ARIMAPredictor(),
            'lstm': LSTMPredictor(),
            'prophet': ProphetPredictor(),
            'xgboost': XGBoostPredictor()
        }
    
    def auto_select_model(self, data):
        """Automatically select best model for data."""
        # Cross-validation and model selection
        pass
```

### 2. Real-time Analytics

```python
# Planned real-time architecture
class RealTimeAnalytics:
    """Real-time data processing pipeline."""
    
    def __init__(self):
        self.stream_processor = KafkaConsumer()
        self.real_time_models = {}
    
    def process_streaming_data(self, data_stream):
        """Process data in real-time."""
        # Streaming analytics implementation
        pass
```

This architecture provides a solid foundation for BenchBot's current capabilities while enabling future enhancements and scale. The modular design, comprehensive monitoring, and robust testing infrastructure ensure maintainability and reliability as the system grows.