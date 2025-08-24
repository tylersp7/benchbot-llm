# BenchBot Backend Architecture

## Overview

BenchBot is a business intelligence tool that converts CSV marketing reports into AI-generated business summaries and professional PDF reports. The backend is built with FastAPI and provides robust data processing, AI integration, and multiple output formats.

## Core Architecture

### Application Structure

```
backend/
├── benchbot_api.py          # Main FastAPI application with endpoints
├── benchbot_schema.py       # Pydantic models for data structures
├── benchbot_format.py       # Data formatting utilities and business logic
├── benchbot_exceptions.py   # Custom exception handling
├── benchbot_cache.py        # Caching layer for performance
├── benchbot_validator.py    # Data validation and enrichment
├── db.py                   # Database operations (if applicable)
└── fonts/                  # TTF fonts for PDF generation
```

### Key Design Decisions

#### 1. Chart Generation Strategy (Updated 2025-01-24)

**Decision**: PDFs always include charts, while HTML/bundle formats have conditional chart generation.

**Reasoning**: 
- PDFs are typically used for formal reports where visual consistency is crucial
- HTML reports may be used in bandwidth-constrained environments where charts are optional
- This provides flexibility while ensuring professional PDF outputs

**Implementation**:
- PDF format: Always passes `df` to `build_pdf()` regardless of `enable_charts` flag
- Bundle format: PDF within bundle always includes charts, but separate base64 charts are conditional
- Markdown format: Uses `include_charts` parameter based on `enable_charts` flag

#### 2. Error Handling and Resilience

**Strategy**: Layered exception handling with graceful degradation

```python
# Custom exceptions for specific error types
- CSVValidationError: Data format issues
- DataProcessingError: Processing failures
- AIGenerationError: OpenAI API issues  
- PDFGenerationError: PDF creation problems
```

#### 3. Performance Optimizations

**Caching**: Multi-level caching strategy
- File content hashing for duplicate detection
- AI response caching (1 hour TTL)
- Report result caching (10 minutes TTL)

**Chart Generation**: Thread-pool execution with timeout protection
- 5-second timeout for chart generation
- Memory management with explicit cleanup
- Fallback to text when charts fail

## Data Flow

### 1. Request Processing
```
CSV Upload → Content Hashing → Cache Check → Validation → Processing
```

### 2. Data Validation Pipeline
```
Raw CSV → Structure Validation → Data Enrichment → Quality Scoring → Clean DataFrame
```

### 3. KPI Calculation
```
DataFrame → Week Segmentation → Current/Previous Periods → Metric Aggregation → Delta Calculation
```

### 4. AI Integration
```
KPI Data → Prompt Generation → OpenAI API Call → JSON Response → Schema Validation
```

### 5. Output Generation
```
Structured Data → Format Selection → PDF/JSON/Markdown/Bundle → Response
```

## Key Components

### PDF Generation (`build_pdf`)

**Technology Stack**:
- fpdf2 with Unicode support (DejaVu fonts)
- matplotlib for chart generation (headless mode)
- Structured layout with sections and professional styling

**Features**:
- Unicode character support for international content
- Dynamic section numbering
- Responsive table layouts
- Embedded chart images
- Professional formatting with consistent branding

### Chart Generation (`_generate_charts_internal`)

**Current Implementation** (Fixed 2025-01-24):
- Spend trends over weekly periods
- CTR (Click-Through Rate) performance
- Base64 encoding for web delivery
- Thread-safe execution with timeout protection
- Fixed matplotlib compatibility issues (removed unsupported `optimize` parameter)

### Data Models (Pydantic Schemas)

**Primary Models**:
- `ClientReportV1`: Complete report structure
- `MetricDelta`: Metric changes with percentage calculations
- `ChannelInsight`: Channel-specific analysis
- `Recommendation`: Actionable business recommendations
- `MonitoringPlan`: Ongoing monitoring configuration

## Environment Configuration

### Required Environment Variables
```bash
OPENAI_API_KEY=<your-openai-key>           # AI report generation
BENCHBOT_DRY_RUN=false                     # Enable/disable AI calls for testing
```

### Optional Configuration
```bash
ALLOWED_ORIGINS=<comma-separated-origins>   # CORS configuration
DEBUG=false                                # Debug mode toggle
```

## Deployment Architecture

### Current Setup
- **Platform**: Fly.io with Docker containerization
- **Runtime**: Python 3.11 with FastAPI/Uvicorn
- **Build**: Multi-stage Docker build with dependency caching
- **Health Checks**: Built-in health endpoint with system status

### Monitoring and Observability
- Request/response metrics tracking
- Cache hit/miss statistics
- Processing time measurements
- Error rate monitoring
- Background metrics reporting (5-minute intervals)

## Recent Changes (2025-01-24)

### Chart Generation Fix
- **Issue**: Matplotlib `savefig` was called with unsupported `optimize=True` parameter
- **Solution**: Removed the parameter to fix chart generation errors
- **Impact**: Charts now generate successfully in bundle format when enabled

### PDF Chart Policy Update
- **Change**: PDFs now always include charts regardless of `enable_charts` flag
- **Rationale**: Ensures consistent professional output for formal reports
- **Implementation**: Modified format handling logic in `/api/generate-report` endpoint

## Future Considerations

### Scalability
- Consider moving to async chart generation for improved performance
- Implement Redis for distributed caching in multi-instance deployments
- Add database persistence for report history and user preferences

### Security
- Add input sanitization for client names and user identifiers
- Implement rate limiting per user/IP
- Add audit logging for compliance requirements

### Features
- Support for additional chart types (conversion funnels, cohort analysis)
- Export to additional formats (Excel, PowerPoint)
- Real-time data integration with marketing platforms

## Development Guidelines

### Code Style
- Use type hints throughout (enforced by Pydantic models)
- Implement comprehensive error handling with specific exception types
- Add detailed docstrings for public functions
- Follow FastAPI best practices for dependency injection

### Testing Strategy
- Unit tests for data processing functions
- Integration tests for API endpoints
- Mock external dependencies (OpenAI API, file system)
- Performance testing for large dataset processing

### Documentation Requirements
- Update this architecture document when making structural changes
- Add inline comments for complex business logic
- Maintain API documentation with FastAPI's automatic generation
- Document deployment procedures and environment setup