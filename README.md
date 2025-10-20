# 🧠 BenchBot README

BenchBot is an AI-powered business intelligence tool that transforms CSV marketing reports into strategic insights with advanced forecasting, monitoring, and comprehensive analytics.

## 📚 Documentation Shortcuts
- `AGENTS.md` — Contributor quickstart with structure, commands, and conventions
- `docs/AGENT_NOTES.md` — Curated knowledge base linking core guides, reports, and assets
- `AGENT_WORKFLOWS.md` — Agent collaboration playbooks aligned with existing automation
- `ARCHITECTURE.md` — System design and components
- `TESTING_GUIDE.md` - Comprehensive testing strategies
- `/user-guide` - A guide for end-users
- **`frontend/API_ROUTES.md`** — **Quick reference for all 32 API endpoints**
- **`frontend/public/openapi.yaml`** — **OpenAPI 3.0 specification for detailed schemas**
- `/api-docs` - Interactive API documentation (Swagger UI)

## 🌟 Key Features
- **Advanced Forecasting**: Predictive analytics with trend projections and industry benchmarking.
- **Forecast Accuracy Tracking**: Automatically tracks the accuracy of forecasts over time and adjusts confidence scores.
- **Data Reliability Warnings**: A system to warn users about the reliability of the data and insights.
- **Strategic AI Insights**: "What to do next" recommendations beyond just "what happened".
- **External Signals Integration**: Enriches reports with industry context from sources like SEMrush, Google Trends, and more.
- **Comprehensive Monitoring**: Real-time system health, performance metrics, and automated alerting.
- **Production-Ready**: Full logging, diagnostics, and testing infrastructure.
- **Automated CI/CD**: GitHub Actions workflows for quality assurance and deployment.
- **95%+ Test Coverage**: Comprehensive unit, integration, E2E, and performance tests.

## 🏗️ Architecture
BenchBot has been migrated to a **monolithic Next.js application**, with all backend logic handled by API routes. This simplified architecture offers several advantages:
- **Reduced Complexity**: A single codebase and deployment pipeline.
- **Lower Costs**: Eliminates the need for a separate backend hosting service.
- **Improved Performance**: Reduced network latency between the frontend and backend.

The Python/FastAPI backend has been archived and is no longer in use.

## 🧰 Tech Stack
- **Framework**: Next.js 14+
- **Language**: TypeScript
- **Styling**: Tailwind CSS
- **AI**: OpenAI GPT-4o-mini
- **Data Processing**: PapaParse
- **PDF Generation**: jsPDF
- **Excel Generation**: ExcelJS
- **Testing**: Jest, React Testing Library, Playwright

## 📦 Local Setup Guide
1.  **Clone the Repo**
    ```bash
    git clone https://github.com/your-username/benchbot.git
    cd benchbot/frontend
    ```
2.  **Install Dependencies**
    ```bash
    npm install
    ```
3.  **Set Environment Variables**
    Create a `.env.local` file in the `frontend` directory and add the following:
    ```
    OPENAI_API_KEY=your_openai_key
    ```
4.  **Run Locally**
    ```bash
    npm run dev
    ```
    The application will be available at `http://localhost:3000`.

## 🧪 Running Tests
To run the test suite, use the following commands from the `frontend` directory:
```bash
# Run all tests
npm test

# Run tests with coverage
npm run test:ci

# Run unit tests
npm run test:unit

# Run integration tests
npm run test:integration

# Run end-to-end tests
npm run test:e2e
```

## 🚀 Deployment
The application is deployed on **Vercel**. Pushing to the `main` branch will automatically trigger a new deployment.

## 📊 Latest Updates (October 20, 2025)

### Session 11: Code Review & Performance Improvements
- **Audit Log Fallback**: Added structured JSON logging fallback for 100% audit trail reliability during database outages
- **Policy Caching**: Implemented 5-minute TTL cache to prevent N+1 queries (80-90% performance improvement)
- **Custom Error Classes**: Replaced object literal throws with proper Error subclasses (ForbiddenError, BadRequestError)
- **Function Decomposition**: Refactored 96-line handler into 5 focused helper functions following Single Responsibility Principle
- **Magic Number Documentation**: Documented all hardcoded thresholds as named constants

### Session 10: API Documentation Overhaul
- **OpenAPI Specification**: Updated from version 1.0.0 to 2.0.0 with all 32 endpoints documented
- **API Routes Reference**: Created comprehensive API_ROUTES.md quick reference guide
- **Authentication Schemas**: Added Clerk, Maintenance, and Cron security scheme definitions
- **Request/Response Examples**: Added detailed examples for all endpoints with proper error responses
- **Interactive Swagger UI**: Enhanced /api-docs with password protection and complete schemas

### Previous Updates (October 14, 2025)
- **Messaging & Sales Readiness (Spec #4)**: Improved the messaging and sales-readiness of the reports
- **Zero-Lead Handling (Spec #3)**: Implemented data readiness system to handle cases with zero leads
- **Forecast Accuracy Tracking (Spec #2)**: Automated accuracy tracking with confidence score adjustments
- **Data Reliability Testing**: Added comprehensive test suite for data reliability features
- **PDF Enhancements**: Fixed character encoding issues, improved layout, web version parity
- **Excel Export**: Added multi-sheet Excel export feature with professional formatting

## 🧑‍💻 Contributors
Built by Tyler Sparks with ❤️ and AI assistance!

## 📝 License
MIT License - See LICENSE file for details