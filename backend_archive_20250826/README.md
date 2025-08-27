# BenchBot Backend - Marketing Intelligence API

## Project State as of 2025-01-24

This README captures the current state of the BenchBot backend, a FastAPI-based service that transforms marketing CSV data into AI-powered business intelligence reports with professional PDF output.

## 🎯 What This System Does

BenchBot processes marketing performance data through a sophisticated pipeline:

1. **Accepts CSV uploads** with marketing metrics (Spend, Clicks, Conversions, etc.)
2. **Validates and enriches** data with quality scoring and error correction
3. **Calculates KPIs** comparing current vs. previous performance periods
4. **Generates AI insights** using OpenAI GPT for executive summaries and recommendations
5. **Produces multiple outputs**: JSON, Markdown, PDF, or bundled formats
6. **Embeds visualizations** with spend trends and CTR performance charts

## 🚀 Quick Start

### Prerequisites
- Python 3.11+
- OpenAI API key (for AI generation)
- 500MB+ available memory (for chart generation)

### Local Development Setup

```bash
# Clone and navigate to backend
cd backend

# Install dependencies
pip install -r requirements.txt

# Set environment variables
export OPENAI_API_KEY="your-api-key-here"
export BENCHBOT_DRY_RUN=false  # Set to true for testing without OpenAI

# Start the development server
python3 -m uvicorn benchbot_api:app --reload --port 8000

# API will be available at http://localhost:8000
# API docs at http://localhost:8000/docs
```

### Test the API

```bash
# Health check
curl http://localhost:8000/health

# Generate a report (example)
curl -X POST \
  -F "file=@sample_data.csv" \
  -F "client_name=Test Client" \
  -F "user=test_user" \
  "http://localhost:8000/api/generate-report?format=pdf" \
  -o report.pdf
```

## 📁 File Structure & Purpose

```
backend/
├── benchbot_api.py          # Main application - API endpoints, request handling
├── benchbot_schema.py       # Data models - Pydantic schemas for validation
├── benchbot_format.py       # Formatting logic - Currency, percentages, markdown
├── benchbot_exceptions.py   # Error handling - Custom exceptions with recovery
├── benchbot_cache.py        # Performance - In-memory caching layer
├── benchbot_validator.py    # Data quality - Validation and enrichment
├── optimizations.py         # Performance - Optimized data processing
├── requirements.txt         # Dependencies - Python packages
├── Dockerfile              # Deployment - Container configuration
├── fly.toml               # Deployment - Fly.io configuration
└── fonts/                 # PDF support - Unicode fonts
    ├── DejaVuSans.ttf     # Regular font
    └── DejaVuSans-Bold.ttf # Bold font
```

## 🔄 Data Processing Pipeline

### Input Requirements

CSV files must contain these columns:
- `Date` - Date of the data point (YYYY-MM-DD format)
- `Channel` - Marketing channel name (e.g., "Google", "Facebook")
- `Spend` - Amount spent in currency
- `Impressions` - Number of ad impressions
- `Clicks` - Number of clicks
- `Leads` - Number of leads generated
- `Conversions` - Number of conversions

### Processing Flow

```mermaid
graph LR
    A[CSV Upload] --> B[Content Hashing]
    B --> C{Cache Hit?}
    C -->|Yes| D[Return Cached]
    C -->|No| E[Data Validation]
    E --> F[KPI Calculation]
    F --> G[AI Generation]
    G --> H[Format Output]
    H --> I[Cache Result]
    I --> D
```

## 🎨 Output Formats

### 1. JSON (`format=json`)
Raw structured data following the `ClientReportV1` schema.

### 2. Markdown (`format=markdown`)
Human-readable text format with optional chart placeholders.

### 3. PDF (`format=pdf`)
Professional report with:
- KPI summary table
- Executive summary
- Channel performance analysis
- **Embedded charts** (always included as of 2025-01-24)
- Recommendations with timeframes
- Monitoring plan

### 4. Bundle (`format=bundle`)
Complete package containing:
- JSON report data
- Markdown text
- Base64-encoded PDF
- Base64 charts (conditional on `enable_charts` parameter)

## 🔧 API Endpoints

### `POST /api/generate-report`

Main endpoint for report generation.

**Parameters:**
- `file` (required): CSV file upload
- `client_name` (required): Client identifier
- `user` (required): User identifier for tracking
- `format`: Output format (`json`, `markdown`, `pdf`, `bundle`)
- `enable_charts`: Include base64 charts in bundle (default: `false`)
- `top_channels`: Limit channels analyzed (1-20)
- `rank_by`: Channel ranking metric (`spend`, `conversions`, `ctr`, etc.)

**Response Codes:**
- `200`: Success
- `400`: Invalid input data
- `422`: Validation error
- `503`: Service unavailable (usually OpenAI issues)

### `GET /health`

System health check with cache statistics.

### `GET /api/cache/stats`

Detailed cache performance metrics.

## 🧠 AI Integration

The system uses OpenAI's GPT-4o-mini model to generate:

1. **Executive Summary**
   - What happened (key metric changes)
   - Efficiency analysis
   - Performance interpretation

2. **Recommendations**
   - Immediate actions (0-48 hours)
   - Short-term improvements (3-7 days)
   - Mid-term strategies (7-14 days)

3. **Monitoring Plan**
   - Key metrics to track
   - Alert thresholds

## 📊 Chart Generation Details

### Current Implementation (Fixed 2025-01-24)

**Problem Solved:** matplotlib was failing due to unsupported `optimize` parameter.

**Solution:** Removed the parameter, ensuring charts generate successfully.

**Current Behavior:**
- **PDFs**: Always include embedded charts
- **Bundle format**: Charts are conditional based on `enable_charts` flag
- **Performance**: 5-second timeout protection with graceful fallback

### Chart Types

1. **Spend Trend**: Weekly spending patterns over last 8 weeks
2. **CTR Performance**: Click-through rate trends with percentage display

## 🚀 Deployment

### Production Deployment (Fly.io)

```bash
# From backend directory
fly deploy

# Monitor deployment
fly logs

# Check status
fly status
```

### Environment Variables

**Required:**
- `OPENAI_API_KEY`: OpenAI API key for AI generation

**Optional:**
- `BENCHBOT_DRY_RUN`: Set to `true` for testing without OpenAI
- `ALLOWED_ORIGINS`: Comma-separated CORS origins
- `DEBUG`: Enable debug mode

## 🔍 Monitoring & Performance

### Caching Strategy
- Content-based hashing for duplicate detection
- 10-minute cache for generated reports
- 1-hour cache for AI responses
- Automatic cleanup every 15 minutes

### Performance Metrics Tracked
- Request count and success rate
- Processing time per request
- Cache hit/miss ratios
- Chart generation success rate

### Error Recovery
- Graceful degradation when charts fail
- Fallback to dry-run mode if OpenAI unavailable
- Detailed error messages with recovery suggestions

## 🐛 Common Issues & Solutions

### Issue: Charts not appearing in PDF
**Solution:** Ensure matplotlib is installed and the DataFrame is passed to `build_pdf()`

### Issue: OpenAI API errors
**Solution:** Check API key is set and has credits available

### Issue: Large file processing timeout
**Solution:** Files over 50MB are rejected; consider preprocessing

### Issue: Unicode characters in PDF
**Solution:** DejaVu fonts handle most Unicode; some emojis may not render

## 🔄 Recent Changes (2025-01-24)

### Chart Generation Fix
- Removed unsupported `optimize` parameter from matplotlib
- Fixed chart generation errors preventing visualization

### PDF Policy Update
- PDFs now always include charts for professional consistency
- Bundle format maintains conditional chart inclusion

## 📝 Development Notes

### Code Style Guidelines
- Type hints for all function parameters
- Comprehensive docstrings for public functions
- Error handling with specific exception types
- Performance tracking for critical paths

### Testing Recommendations
```bash
# Test with dry run (no OpenAI required)
export BENCHBOT_DRY_RUN=true
python3 -m pytest tests/

# Test chart generation
python3 tests/test_charts.py

# Load testing
locust -f tests/load_test.py --host=http://localhost:8000
```

## 🤝 Contributing

When making changes:
1. Update this README with new features/changes
2. Add comprehensive docstrings to new functions
3. Update ARCHITECTURE.md for structural changes
4. Add entries to CHANGELOG.md
5. Test with both dry-run and full modes

## 📚 Related Documentation

- [ARCHITECTURE.md](./ARCHITECTURE.md) - Technical architecture details
- [CHANGELOG.md](./CHANGELOG.md) - Version history
- [SESSION_SUMMARY.md](../SESSION_SUMMARY.md) - Recent session details
- [CLAUDE.md](../CLAUDE.md) - AI assistant guidelines

## 📞 Support

For issues or questions:
- Check the error messages for recovery suggestions
- Review the API documentation at `/docs` endpoint
- Consult the architecture documentation for design decisions

---

*Last Updated: 2025-01-24*
*Version: 1.0.0*
*Status: Production Ready*