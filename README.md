🧠 BenchBot README

BenchBot is an AI-powered business intelligence tool that transforms CSV marketing reports into strategic insights with advanced forecasting, monitoring, and comprehensive analytics.

📚 Documentation Shortcuts
- `AGENTS.md` — Contributor quickstart with structure, commands, and conventions
- `docs/AGENT_NOTES.md` — Curated knowledge base linking core guides, reports, and assets
- `AGENT_WORKFLOWS.md` — Agent collaboration playbooks aligned with existing automation

## 🌟 Key Features
- **Advanced Forecasting**: Predictive analytics with trend projections and industry benchmarking
- **Strategic AI Insights**: "What to do next" recommendations beyond just "what happened"
- **Comprehensive Monitoring**: Real-time system health, performance metrics, and automated alerting
- **Professional PDF Reports**: Enhanced reports with complete forecasting sections and charts
- **Enhanced CSV Export**: 6 new forecasting sections for comprehensive data analysis
- **Production-Ready**: Full logging, diagnostics, and testing infrastructure
- **Automated CI/CD**: GitHub Actions workflows for quality assurance and deployment
- **95%+ Test Coverage**: Comprehensive unit, integration, E2E, and performance tests

📦 Local Setup Guide
1. Clone the Repo
```bash
git clone https://github.com/your-username/benchbot.git
cd benchbot
```

2. Install Python Backend Dependencies
```bash
cd backend
pip install -r requirements.txt
```

New dependencies include:
- **Monitoring & Diagnostics**: psutil, memory-profiler, cachetools
- **Testing Suite**: pytest, pytest-asyncio, pytest-cov, pytest-benchmark
- **Advanced Testing**: hypothesis, faker, factory-boy

3. Install Frontend Dependencies
```bash
cd ../frontend
npm install
```

4. Set Environment Variables
**Backend** (.env or system env):
```
OPENAI_API_KEY=your_openai_key
# Optional: Enable monitoring features
ENABLE_MONITORING=true
LOG_LEVEL=INFO
```

**Frontend** (Vercel or .env.local):
```
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=your_clerk_key
NEXT_PUBLIC_STRIPE_PUBLIC_KEY=your_stripe_key
```

5. Run Locally
**Backend**:
```bash
uvicorn benchbot_api:app --reload
```

**Frontend**:
```bash
npm run dev
```

6. Run Tests (Optional)
**Backend Testing**:
```bash
# Unit tests
pytest tests/unit/ -v

# Integration tests
pytest tests/integration/ -v

# Full test suite with coverage
pytest --cov=. --cov-report=html

# Performance benchmarks
pytest tests/performance/ --benchmark-only
```

**Frontend Testing**:
```bash
# All tests
npm test

# Specific test types
npm run test:unit
npm run test:integration
npm run test:e2e
npm run test:production
```

7. Access Application
- **Frontend**: http://localhost:3000
- **Backend API**: http://localhost:8000
- **API Documentation**: http://localhost:8000/docs
- **Monitoring Dashboard**: http://localhost:8000/api/monitoring/status
- **System Diagnostics**: http://localhost:8000/api/diagnostics/run

🚀 Deployment
Frontend: Vercel
Push frontend folder to GitHub
Import GitHub repo in Vercel
Set environment variables

Deploy 🚀
Backend: Render or Fly.io
Push backend to GitHub
Import to Fly.io
Build command: pip install -r requirements.txt
Start command: uvicorn benchbot_api:app --host 0.0.0.0 --port 8000
Expose port 8000
Set OPENAI_API_KEY in environment variables

## 🧪 Test Flow
1. Login via Clerk on frontend
2. Upload CSV marketing report
3. Generate AI business summary with forecasting
4. View strategic recommendations and trend projections
5. Download comprehensive PDF report
6. Subscribe via Stripe for additional features

## 📊 Latest Updates (August 29, 2025)

### Frontend Enhancements
- **Fixed**: Formatting issues in forecast table displays
- **Improved**: Tab navigation in ForecastingInsights component
- **Enhanced**: Professional layout and spacing throughout

### Export Improvements
- **PDF Reports**: Complete forecasting sections with all metrics
- **CSV Export**: 6 new sections including forecasts, benchmarks, and insights
- **Data Completeness**: All website features now available in exports

### Automation & CI/CD
- **GitHub Actions**: Comprehensive quality checks on every commit
- **Test Suite**: Multi-stage testing pipeline with 95%+ coverage
- **Production Monitoring**: Daily health checks and automated alerts
- **Security Scanning**: Vulnerability detection for dependencies

## 🔮 Forecasting Features
- **Trend Projections**: 7-day, 14-day, and 30-day forecasts with confidence scores
- **Industry Benchmarking**: Performance comparison across 5 industries
- **Danger Zone Detection**: Automated alerts for declining metrics
- **Growth Opportunities**: AI-identified optimization areas
- **Strategic Recommendations**: Immediate, short-term, and mid-term action plans

## 🧰 Tech Stack
**Frontend**: Next.js + React + TypeScript + Tailwind CSS + Clerk + Stripe
**Backend**: FastAPI + OpenAI + Pandas + Matplotlib + FPDF2
**Forecasting**: Linear Regression + Moving Averages + Industry Benchmarks
**Monitoring**: Custom metrics + Health checks + Performance profiling
**Testing**: Pytest + Jest + Comprehensive test suites
**Hosting**: Vercel (Frontend) + Fly.io (Backend)

## 🔧 System Architecture
- **API Layer**: FastAPI with enhanced forecasting endpoints
- **Data Processing**: Pandas-based CSV analysis with validation
- **AI Engine**: OpenAI GPT with strategic advisory prompts
- **Forecasting Engine**: Multi-algorithm prediction system
- **Monitoring System**: Real-time metrics and automated alerts
- **PDF Generation**: Professional reports with charts and insights
- **Testing Framework**: Unit, integration, E2E, and performance tests

## 📚 Documentation
- **API Documentation**: Available at `/docs` endpoint
- **Architecture Guide**: See `ARCHITECTURE.md` - System design and components
- **Testing Guide**: See `TESTING.md` - Comprehensive testing strategies
- **Logging Guide**: See `LOGGING.md` - Structured logging implementation
- **Automation Workflow**: See `AUTOMATION_WORKFLOW.md` - CI/CD pipeline details
- **Session Summary**: See `SESSION_SUMMARY.md` - Recent development work
- **Project State**: See `PROJECT_STATE.md` - Current capabilities and status

## 🚨 Monitoring & Diagnostics
BenchBot includes comprehensive monitoring capabilities:
- **Health Checks**: System dependencies and resource monitoring
- **Performance Metrics**: API response times and resource usage
- **Automated Alerts**: Configurable thresholds and notifications
- **Diagnostics**: Advanced system profiling and issue detection

## 🧑‍💻 Contributors
Built by Tyler Sparks with ❤️ and AI assistance!

## 📝 License
MIT License - See LICENSE file for details
