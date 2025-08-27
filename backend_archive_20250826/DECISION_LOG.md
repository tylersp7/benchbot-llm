# BenchBot Backend - Architectural Decision Log

This document captures key architectural decisions, their reasoning, and trade-offs considered. Each decision includes context, alternatives evaluated, and rationale for the chosen approach.

## Decision Log Format
- **Date**: When the decision was made
- **Context**: Why this decision was needed
- **Decision**: What we decided
- **Alternatives Considered**: Other options evaluated
- **Rationale**: Why we chose this approach
- **Trade-offs**: What we gained and what we sacrificed
- **Review Date**: When to revisit this decision

---

## 2025-01-24: Chart Generation in PDFs vs. Web Formats

### Context
Users reported inconsistent chart appearance across different output formats. PDFs are used for formal reports while web formats are used for quick reviews.

### Decision
PDFs always include charts; web formats make charts conditional based on `enable_charts` parameter.

### Alternatives Considered
1. **All formats conditional**: Maximum flexibility but inconsistent PDF quality
2. **All formats always include**: Consistent but slower performance
3. **Separate endpoints**: More complex API surface

### Rationale
- PDFs are downloaded/printed for meetings where consistency matters
- Web formats benefit from faster loading when charts aren't needed
- Single endpoint with format-specific behavior is simpler to maintain

### Trade-offs
- **Gained**: Professional PDFs, flexible web performance
- **Lost**: Strict consistency across formats
- **Complexity**: Format-specific logic in report generation

### Review Date
Q2 2025 - Evaluate based on user feedback

---

## 2025-01-15: Threading for Chart Generation

### Context
Chart generation with matplotlib can hang or take excessive time, blocking the entire API.

### Decision
Use ThreadPoolExecutor with timeout protection for chart generation.

### Alternatives Considered
1. **Async/await**: matplotlib isn't thread-safe in async contexts
2. **Separate microservice**: Over-engineering for current scale
3. **Celery task queue**: Additional infrastructure complexity
4. **No charts**: Reduces report value significantly

### Rationale
- ThreadPoolExecutor provides isolation without infrastructure changes
- Timeout ensures API responsiveness even if matplotlib fails
- Single-worker pool prevents matplotlib concurrency issues

### Trade-offs
- **Gained**: Reliability, timeout protection, graceful degradation
- **Lost**: True parallelism for multiple chart requests
- **Risk**: Thread overhead for simple charts

### Review Date
When scaling beyond 100 requests/minute

---

## 2025-01-10: Caching Strategy

### Context
Identical CSV files were being reprocessed, wasting compute and OpenAI API calls.

### Decision
Multi-level in-memory caching with content-based hashing.

### Alternatives Considered
1. **Redis**: External dependency for small deployment
2. **Database caching**: Schema complexity for temporary data
3. **File-based cache**: Disk I/O overhead
4. **No caching**: Wasteful for identical requests

### Rationale
- In-memory cache sufficient for current scale
- Content hashing detects duplicate files regardless of filename
- Separate TTLs for different cache types (reports vs. AI responses)

### Trade-offs
- **Gained**: 10x performance for cache hits, reduced OpenAI costs
- **Lost**: Memory usage, cache invalidation complexity
- **Risk**: Memory growth without proper cleanup

### Review Date
When memory usage exceeds 1GB

---

## 2025-01-05: Pydantic for Data Validation

### Context
Need robust data validation and serialization for complex report structures.

### Decision
Use Pydantic v2 models for all data structures.

### Alternatives Considered
1. **dataclasses**: Less validation capability
2. **TypedDict**: No runtime validation
3. **Manual validation**: Error-prone and verbose
4. **marshmallow**: Less integrated with FastAPI

### Rationale
- Native FastAPI integration for request/response validation
- Automatic OpenAPI schema generation
- Clear error messages for invalid data
- JSON serialization built-in

### Trade-offs
- **Gained**: Type safety, automatic validation, documentation
- **Lost**: Slight performance overhead, learning curve
- **Dependency**: Locked into Pydantic ecosystem

### Review Date
Major Pydantic version update

---

## 2024-12-20: FastAPI over Flask

### Context
Starting new backend service for report generation.

### Decision
Use FastAPI instead of Flask.

### Alternatives Considered
1. **Flask**: Simpler, more mature, larger ecosystem
2. **Django**: Full-featured but heavyweight
3. **Tornado**: Good async but less modern
4. **Express.js**: Would require Node.js expertise

### Rationale
- Native async support for I/O operations
- Automatic API documentation generation
- Modern Python type hints integration
- Built-in validation with Pydantic
- WebSocket support for future real-time features

### Trade-offs
- **Gained**: Performance, documentation, type safety
- **Lost**: Flask ecosystem, simpler deployment
- **Risk**: Smaller community than Flask

### Review Date
Next major framework evaluation (2026)

---

## 2024-12-15: PDF Generation with fpdf2

### Context
Need to generate professional PDF reports with Unicode support.

### Decision
Use fpdf2 with DejaVu fonts for PDF generation.

### Alternatives Considered
1. **ReportLab**: More powerful but complex licensing
2. **WeasyPrint**: HTML/CSS based but heavy dependencies
3. **pdfkit/wkhtmltopdf**: External binary dependency
4. **Matplotlib only**: Limited text formatting capability

### Rationale
- Pure Python solution (no external binaries)
- Unicode support with TTF fonts
- Simple API for basic layouts
- Sufficient for current report complexity

### Trade-offs
- **Gained**: Simplicity, portability, Unicode support
- **Lost**: Advanced layout features, HTML/CSS styling
- **Limitation**: Manual layout calculations

### Review Date
When report complexity exceeds current capabilities

---

## 2024-12-10: OpenAI for Business Insights

### Context
Need to generate intelligent business insights from marketing metrics.

### Decision
Use OpenAI GPT-4o-mini for cost-effective insight generation.

### Alternatives Considered
1. **GPT-4**: Better quality but 10x cost
2. **Claude**: Comparable but less ecosystem support
3. **Open source LLMs**: Infrastructure complexity
4. **Rule-based system**: Limited insight quality
5. **Human analysts**: Not scalable

### Rationale
- Good balance of quality and cost
- JSON mode ensures structured output
- Fast response times (<3 seconds)
- No infrastructure to maintain

### Trade-offs
- **Gained**: Quality insights, low maintenance, scalability
- **Lost**: Data privacy, vendor lock-in, API costs
- **Risk**: OpenAI service disruption

### Review Date
Quarterly cost/quality evaluation

---

## 2024-12-01: Monolithic Backend Architecture

### Context
Building initial version of BenchBot backend.

### Decision
Single FastAPI application with modular Python files.

### Alternatives Considered
1. **Microservices**: Premature optimization
2. **Serverless functions**: Cold start issues
3. **Django monolith**: Too heavyweight

### Rationale
- Simplicity for initial development
- Easy local development and debugging
- Single deployment unit
- Can split later if needed

### Trade-offs
- **Gained**: Simplicity, fast iteration, easy deployment
- **Lost**: Independent scaling, service isolation
- **Risk**: Future splitting complexity

### Review Date
When team size exceeds 5 developers

---

## Long-term Architecture Principles

### 1. Fail Gracefully
Every external dependency (OpenAI, charts) should have fallback behavior.

### 2. Cache Aggressively
Identical inputs should never trigger duplicate processing.

### 3. Document Reasoning
Complex business logic must include "why" not just "what".

### 4. Measure Everything
Performance metrics guide optimization decisions.

### 5. Keep It Simple
Don't over-engineer until scale demands it.

---

## Decision Review Schedule

- **Monthly**: Performance metrics and error rates
- **Quarterly**: Cost optimization and API usage
- **Bi-annually**: Architecture and technology choices
- **Annually**: Complete system architecture review

---

*Last Updated: 2025-01-24*
*Next Review: Q2 2025*