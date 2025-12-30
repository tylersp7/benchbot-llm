# Outstanding Features & Tasks - BenchBot/FunnelLift

**Last Updated**: December 29, 2025 (ProDashboard + DB indices complete)
**Phase**: Phase 1 Complete - Core Components Done & Verified
**Next Phase**: Phase 2 - Integration & Wiring (in progress)

---

## ✅ Recently Completed (Ready for Integration)

### Core Integration & Polish (Phase 2)
- **SimplifiedDashboard Container Integration**: Wired and persisting (`components/SimplifiedDashboard.tsx`) - *Server-side sync & widget gallery active*
- **Widget Data API Endpoints**: `/api/dashboard/widgets` & `/api/dashboard/config/save` implemented with org tenancy - *Tests added*
- **ProDashboard Enhancements**: Empty-state guidance, widget editor validation with live checklist UI (`components/ProDashboard.tsx`, `components/WidgetEditor.tsx`)
- **Database Performance Indices**: `064_widget_performance_indices.sql` with widget_type, org_updated, and cron job optimization indices

### Core Simplified Components (Phase 1)
- **SimplifiedDashboard**: Component Implemented (`components/SimplifiedDashboard.tsx`)
- **TrendArrow**: Implemented (`components/simplified/TrendArrow.tsx`) - *Unit Tests ✅*
- **SimpleNarrative**: Implemented (`components/simplified/SimpleNarrative.tsx`)
- **ForecastBlock**: Implemented (`components/simplified/ForecastBlock.tsx`)
- **PerformanceSummary**: Implemented (`components/simplified/PerformanceSummary.tsx`)
- **Recommendations**: Implemented (`components/simplified/Recommendations.tsx`)
- **ProgressiveDisclosure**: Implemented (`components/ProgressiveDisclosure.tsx`)
- **PlatformComparisonCard**: Implemented (`components/simplified/PlatformComparisonCard.tsx`)
- **WidgetGallery**: Implemented (`components/simplified/WidgetGallery.tsx`)
- **GlossaryTooltip**: Implemented (`components/simplified/GlossaryTooltip.tsx`)
- **EssentialsOnboarding**: Implemented (`components/simplified/EssentialsOnboarding.tsx`)
- **EnhancedGeoMap**: Implemented (`components/EnhancedGeoMap.tsx`)
- **SimplifyReportContent Service**: Implemented (`lib/server/simplify-content.ts`)

---

## 📋 Features NOT Yet Implemented

### 🔴 Critical Path Items (Phase 2)

#### 1. **ProDashboard Container Enhancements** ✅ COMPLETED
- **File**: `components/ProDashboard.tsx` (interactive)
- **Done**:
  - [x] WidgetLibrary + WidgetEditor surfaced; add/remove + drag/resize + persist layout to DB
  - [x] Export/share flows with toasts + clipboard/share fallback (tests added)
  - [x] Simplified data reuse for performance/forecast/recommendation widgets
  - [x] Widget editor validation with live feedback (data source mapping, validation checklist)
  - [x] Empty-state guidance for missing org context, missing dashboard config, empty widgets
- **Completed**: December 29, 2025

#### 2. **Database Schema Additions** ✅ COMPLETED
- **State**: `user_dashboard_config`, `user_widget_positions` (text widget_id), `dashboard_widgets` tables present with RLS + indexes; org index restored on `user_dashboard_widgets`.
- **Done**:
  - [x] Performance indices added via `064_widget_performance_indices.sql`:
    - `idx_user_dashboard_widgets_type` - filter by widget type
    - `idx_user_dashboard_widgets_org_updated` - recent widgets by org
    - `idx_dashboard_configs_updated` - config versioning
    - `idx_export_history_pending_jobs` - cron job optimization
  - [x] `geo_metrics` / `public_data_overlays` deferred (not required for current features)
- **Completed**: December 29, 2025

---

### 🟡 High Priority Features (Phase 2-3)

#### 5. **AI Chat Assistant Component** ✅ COMPLETED
- **Purpose**: "What does this mean?" modal with GPT context
- **Done**:
  - [x] `components/ai/AskAnalyst.tsx` - Full chat interface
  - [x] Context-aware question handling (org data, metrics, onboarding)
  - [x] Conversation history with localStorage persistence
  - [x] Follow-up question suggestions (AI-generated)
  - [x] Citation of data sources (internal analytics + public data)
  - [x] Mobile-friendly chat interface (48px touch targets, fullscreen option)
  - [x] Simple/Advanced mode toggle (jargon-free vs professional)
  - [x] API endpoint `/api/ai/ask-analyst` with OpenAI integration
- **Files**:
  - `components/ai/AskAnalyst.tsx` - Chat UI component
  - `pages/api/ai/ask-analyst.ts` - GPT-4 powered backend
- **Completed**: December 29, 2025

#### 6. **Weekly Summary Email** ✅ COMPLETED
- **Purpose**: Automated weekly insight emails
- **Done**:
  - [x] `/api/cron/weekly-summary` endpoint with Resend integration
  - [x] Email template with insights (lib/server/email-templates.ts)
  - [x] Cron job scheduling (Vercel cron @ 9 AM UTC Mondays)
  - [x] Tier-based personalization (Essentials vs Pro content)
  - [x] Unsubscribe endpoint `/api/email/unsubscribe`
  - [x] Unsubscribe page `/unsubscribe` with type selection
  - [x] Email preferences API `/api/email/preferences`
  - [x] Retry logic via `lib/email/resend-retry.ts`
- **Files Created/Modified**:
  - `pages/api/cron/weekly-summary.ts` - Updated with Resend integration
  - `pages/api/email/unsubscribe.ts` - New unsubscribe endpoint
  - `pages/unsubscribe.tsx` - New unsubscribe page
- **Completed**: December 29, 2025

#### 7. **Simplified PDF Report Generator** ✅ COMPLETED
- **Purpose**: Generate simple 1-page PDF reports
- **Done**:
  - [x] `lib/pdf/simplified-report.ts` service with 1-page layout
  - [x] TL;DR summary generation using SimplifyReportContent
  - [x] 6 KPI cards in 3x2 grid with trend indicators
  - [x] Mini line chart for performance trend
  - [x] Top 3 recommendations with emoji icons
  - [x] Branded header with logo support
  - [x] Branded footer with company name and date
  - [x] API endpoint `/api/generate-simplified-pdf` with auth
- **Completed**: December 29, 2025

#### 8. **Mobile Drawer Navigation** ✅ COMPLETED
- **Purpose**: Touch-friendly navigation for mobile users
- **Done**:
  - [x] `components/mobile/MobileDrawer.tsx` component with slide-in animation
  - [x] Slide-in navigation drawer (left side, swipe-to-close)
  - [x] Quick-access widget menu (4 actions: Widgets, Upload, Connect, Refresh)
  - [x] Mobile-optimized settings panel (SettingsView.tsx)
  - [x] Bottom tab bar for main sections (BottomTabBar.tsx)
  - [x] Touch-friendly button sizing (48px min via Tailwind config)
  - [x] Hamburger menu button in MobileHeader
  - [x] User profile section with sign-out
- **Completed**: December 29, 2025

---

### 🟠 Medium Priority Features (Phase 3)

#### 9. **Advanced Forecasting Options (Pro)** ✅ COMPLETED
- **Purpose**: Advanced forecasting UI for Pro users
- **Done**:
  - [x] Model selection dropdown (Auto/SES/ARIMA/Holt-Winters)
  - [x] Confidence interval visualization (P10/P50/P90 bands with recharts)
  - [x] Parameter adjustment sliders (alpha, horizon, p/d/q for ARIMA)
  - [x] Model accuracy metrics display (MAPE, sMAPE, Coverage)
  - [x] Forecast comparison view for multiple models
  - [x] Historical accuracy metrics with trend badge
  - [x] Integration with ProDashboard as "Forecasting" tab
- **Files Created**:
  - `components/pro/AdvancedForecastPanel.tsx` - Full forecasting panel UI
- **Completed**: December 29, 2025

#### 10. **Analyst Notes Full Version (Pro)** ✅ COMPLETED
- **Purpose**: Full-featured AI analyst notes
- **Done**:
  - [x] Rich text rendering with ReactMarkdown + remark-gfm
  - [x] Statistical interpretation explanations (AI-generated)
  - [x] Experiment suggestions (A/B test ideas with hypotheses)
  - [x] Root cause analysis display
  - [x] "Insights" tab with 3 enhanced analysis sections
  - [x] GPT-4o-mini powered analysis with JSON structured output
- **Remaining** (lower priority):
  - [ ] Notes versioning/history
  - [ ] Team collaboration/comments
- **Files**:
  - `components/analyst-notes/AnalystNotesPanel.tsx` - Full panel with insights tab
  - `lib/server/analyst-notes-llm.ts` - Enhanced analysis generation
  - `pages/api/analyst-notes/generate.ts` - API for enhanced analysis
- **Completed**: December 29, 2025

#### 11. **Custom KPI Definitions** ✅ COMPLETED
- **Purpose**: Let Pro users create custom metrics
- **Done**:
  - [x] KPI builder UI component (`components/kpi/KPIFormulaBuilder.tsx`)
  - [x] Formula editor with metric insertion
  - [x] Real-time validation and test calculator
  - [x] Save/manage custom KPIs (CRUD via `/api/kpis/`)
  - [x] Pre-built KPI templates (ROAS, CPA, CTR, etc.)
  - [x] Safe formula parser with tokenizer
  - [x] Integration into ProDashboard as "Custom KPIs" tab
- **Files**:
  - `components/kpi/KPIFormulaBuilder.tsx` - Full KPI builder UI
  - `lib/server/custom-kpi.ts` - Backend formula parser and CRUD
  - `pages/api/kpis/` - API endpoints (index, templates, validate, [kpiId])
- **Completed**: December 29, 2025

#### 12. **Export to PowerPoint**
- **Purpose**: Generate PPTX reports
- **What's Missing**:
  - [ ] `lib/pdf/powerpoint-export.ts` service
  - [ ] Multi-slide templates
  - [ ] Chart embedding in slides
  - [ ] Custom branding support
  - [ ] Master slide management
  - [ ] Animated transitions option
- **Est. Effort**: 4-5 hours
- **Note**: Excel export ✅ already done

#### 13. **A/B Testing: Simple vs Pro UI**
- **Purpose**: Test which UI version performs better
- **What's Missing**:
  - [ ] Experiment tracking system
  - [ ] User cohort assignment logic
  - [ ] Metrics collection (engagement, time, conversions)
  - [ ] Statistical significance calculation
  - [ ] Results dashboard
  - [ ] Automated rollout logic
- **Est. Effort**: 5-6 hours
- **Status**: Feature flags exist, testing framework missing

---

### 🟢 Lower Priority Features (Phase 4+)

#### 14. **Real-Time Data Streaming**
- **What's Missing**: WebSocket connection for live updates
- **Est. Effort**: 6-8 hours
- **Note**: Current update interval is 5 minutes

#### 15. **Custom Branding & White Label** ✅ COMPLETED
- **Done**:
  - [x] Logo upload (`/api/uploads/logo.ts` with base64 storage)
  - [x] Color theme customization (`BrandThemeProvider`, CSS variables)
  - [x] Branded emails (`generateWeeklySummaryEmail` with dynamic colors)
  - [x] `useBrandSettings` hook with secondary color support
  - [x] Tailwind utilities: `primary-brand`, `secondary-brand`
- **Remaining** (out of scope):
  - [ ] Domain mapping (requires DNS/hosting changes)
  - [ ] Custom favicon (can be added later)
- **Completed**: December 29, 2025

#### 16. **Audio Summaries** ✅ COMPLETED
- **Done**:
  - [x] Text-to-speech via OpenAI TTS API (`/api/audio-summary`)
  - [x] `AudioSummaryPlayer` component with play/pause controls
  - [x] Playback speed controls (0.75x, 1x, 1.25x, 1.5x, 2x)
  - [x] Voice selection (alloy, echo, fable, onyx, nova, shimmer)
  - [x] Integrated in ProDashboard and SimplifiedDashboard (compact mode)
- **Completed**: December 29, 2025

#### 17. **Multi-Client Comparisons**
- **What's Missing**:
  - [ ] Side-by-side comparison UI
  - [ ] Benchmark reports
  - [ ] Performance ranking
  - [ ] Anomaly detection across clients
- **Est. Effort**: 4-5 hours
- **Status**: Multi-org infrastructure exists

#### 18. **Scheduled Report Generation**
- **What's Missing**:
  - [ ] Schedule builder UI
  - [ ] Cron job management
  - [ ] Email delivery integration
  - [ ] Report delivery logs
  - [ ] Retry logic
- **Est. Effort**: 3-4 hours

#### 19. **Advanced ML Models**
- **What's Missing**:
  - [x] ARIMA implementation
  - [ ] LSTM neural networks
  - [ ] Facebook Prophet integration
  - [ ] Ensemble model selection
  - [ ] Model accuracy tracking
- **Est. Effort**: 6-8 hours
- **Status**: ARIMA implemented (Node.js); others pending

#### 20. **Accessibility Enhancements**
- **What's Missing**:
  - [ ] Full ARIA labeling
  - [ ] Keyboard navigation overhaul
  - [ ] Screen reader testing
  - [ ] Color contrast audit
  - [ ] Reduced motion support
  - [ ] Focus management
- **Est. Effort**: 4-5 hours
- **Status**: Basic semantic HTML in place

---

## 🧪 Testing & Quality Tasks

#### 21. **Unit Tests for New Components**
- **Status**: Partial
- **Done**: `TrendArrow` component, `reliability` logic
- **Missing**: Tests for remaining new components (SimpleNarrative, ForecastBlock, etc.)
- Est. Effort: 5-6 hours
- Target: >90% coverage

#### 22. **Integration Tests**
- API endpoint testing (3 new endpoints)
- Data flow integration
- Error scenario handling
- Est. Effort: 4-5 hours

#### 23. **E2E Tests (Playwright)**
- Complete onboarding flow
- Dashboard interactions
- Widget add/remove
- Mobile responsiveness
- Est. Effort: 5-6 hours

#### 24. **Visual Regression Tests**
- Storybook snapshots
- Critical path screenshots
- Mobile breakpoint testing
- Est. Effort: 2-3 hours

#### 25. **Performance Testing**
- Lighthouse audits
- Bundle size analysis
- Load time optimization
- Caching strategy validation
- Est. Effort: 3-4 hours

#### 26. **Accessibility Audit**
- WCAG 2.1 AA compliance
- Screen reader testing
- Keyboard navigation testing
- Color contrast validation
- Est. Effort: 3-4 hours

---

## 🔧 Technical Debt & Refactoring

#### 27. **Remove FastAPI Backend References**
- Status: Backend archived, but some code still references old paths
- Est. Effort: 1-2 hours

#### 28. **Update Documentation**
- [ ] API_ROUTES.md - Add new endpoints
- [ ] Component documentation
- [ ] Storybook stories for all components
- Est. Effort: 3-4 hours

#### 29. **Code Cleanup**
- [ ] Remove unused imports
- [ ] Consolidate similar components
- [ ] Establish naming conventions
- [ ] Add lint rules for consistency
- Est. Effort: 2-3 hours

#### 30. **Performance Optimization**
- [ ] Code splitting for SimplifiedDashboard
- [ ] Lazy load heavy components (maps, charts)
- [ ] Optimize image sizes
- [ ] Implement virtual scrolling for tables
- Est. Effort: 4-5 hours

---

## 📊 Summary Table

| Category | Count | Est. Hours | Priority |
|----------|-------|-----------|----------|
| Phase 2 (Critical) | 4 | 14-18 | 🔴 HIGH |
| High Priority | 5 | 18-21 | 🟡 HIGH |
| Medium Priority | 5 | 21-25 | 🟠 MEDIUM |
| Lower Priority | 6 | 18-22 | 🟢 LOW |
| Testing | 6 | 23-27 | 🔴 HIGH |
| Tech Debt | 4 | 10-14 | 🟠 MEDIUM |
| **TOTAL** | **30** | **104-127** | |

---

## 🎯 Recommended Implementation Order

### Week 1-2 (Phase 2 - Critical Path)
1. SimplifiedDashboard container integration
2. Widget data API endpoints
3. Database schema additions
4. ProDashboard container enhancements
5. Basic unit tests

### Week 3-4 (Phase 3 - High Priority)
6. AI Chat Assistant expansion
7. Weekly Summary Email
8. Simplified PDF Report Generator
9. Mobile Drawer Navigation
10. Integration tests

### Week 5-6 (Phase 3 Cont.)
11. Advanced Forecasting UI
12. Analyst Notes Full Version
13. Custom KPI Definitions
14. PowerPoint Export
15. E2E tests

### Week 7-8+ (Phase 4 - Polish & Optional)
16. A/B Testing framework
17. Real-time streaming
18. Custom branding
19. Accessibility audit
20. Performance optimization

---

## 🚀 Quick Start for Next Phase

### Immediate Next Steps (Developer Checklist)
- [ ] Review this document with team
- [ ] Prioritize features based on business goals
- [ ] Create Jira/GitHub issues for each task
- [ ] Assign owners to critical path items
- [ ] Set up Storybook for component documentation
- [ ] Create test files alongside new components
- [ ] Plan database migration strategy

### Development Environment Setup
```bash
# Run comprehensive tests
npm run test:ci

# Build and analyze bundle
npm run build && npm run analyze

# Run Storybook for component development
npm run storybook

# Type checking
npm run type-check

# Linting
npm run lint
```

---

## 📞 Questions & Decisions Needed

1. **Priority**: Which features are most important for MVP?
2. **Timeline**: When is production launch target?
3. **Team**: How many developers available?
4. **Testing**: What's minimum acceptable test coverage?
5. **Accessibility**: Target WCAG 2.1 AA or AAA?
6. **Performance**: Mobile-first targets (Lighthouse scores)?
7. **Analytics**: What metrics matter most?
8. **Database**: Can we add new tables, or schema-locked?

---

**Document Status**: ✅ Complete  
**Last Review**: December 10, 2025  
**Next Review**: After Phase 2 completion
