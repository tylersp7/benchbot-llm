# 🧠 BenchBot README

BenchBot is an AI-powered business intelligence tool that transforms CSV marketing reports into strategic insights with advanced forecasting, monitoring, and comprehensive analytics.

## 📚 Documentation Shortcuts
- `AGENTS.md` — Contributor quickstart with structure, commands, and conventions
- `docs/AGENT_NOTES.md` — Curated knowledge base linking core guides, reports, and assets
- `AGENT_WORKFLOWS.md` — Agent collaboration playbooks aligned with existing automation
- `ARCHITECTURE.md` — System design and components
- `TESTING_GUIDE.md` - Comprehensive testing strategies
- `USER_GUIDE.md` - A guide for end-users
- `/api-docs` - Interactive API documentation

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

## 📊 Latest Updates (October 14, 2025)
- **Messaging & Sales Readiness (Spec #4)**: Improved the messaging and sales-readiness of the reports.
- **Zero-Lead Handling (Spec #3)**: Implemented a data readiness system to handle cases with zero leads and prevent misleading KPIs.
- **Forecast Accuracy Tracking (Spec #2)**: Implemented a system to track the accuracy of forecasts over time and adjust confidence scores automatically.
- **Data Reliability Testing**: Added a comprehensive test suite for the data reliability features.
- **PDF Enhancements**: Fixed character encoding issues, improved layout, and ensured parity with the web version.
- **Excel Export**: Added a multi-sheet Excel export feature.

## 🧑‍💻 Contributors
Built by Tyler Sparks with ❤️ and AI assistance!

## 📝 License
MIT License - See LICENSE file for details