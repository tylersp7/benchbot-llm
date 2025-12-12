# Outstanding Features & Tasks - BenchBot/FunnelLift

**Last Updated**: December 12, 2025 (post dashboard wiring + tests)
**Phase**: Phase 1 Complete - Core Components Done & Verified
**Next Phase**: Phase 2 - Integration & Wiring (in progress)

---

## ✅ Recently Completed (Ready for Integration)

### Core Simplified Components (Phase 1)
- **SimplifiedDashboard**: Component Implemented (`components/SimplifiedDashboard.tsx`) - *Integration pending*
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

#### 1. **SimplifiedDashboard Container Integration**
- **File**: `components/SimplifiedDashboard.tsx` (wired and persisting)
- **Done**:
  - [x] TrendArrow, SimpleNarrative, GlossaryTooltip wired into performance + forecast blocks
  - [x] Responsive grid, per-widget loading/error states, retry hooks
  - [x] Widget gallery modal, add/remove with client + server persistence (config + positions)
  - [x] Debounced saves to `/api/dashboard/config/save`; hydration from org config + local storage
- **What's Still Missing**:
  - [ ] Move widget position storage off numeric hashes → accept string IDs in schema/API
  - [ ] Optional mobile widget drawer / reorder UI
  - [ ] Per-widget data endpoints (vs. shared `/api/dashboard/simplified-data`) with isolated loading
- **Est. Effort**: 2-3 hours to finish remaining

#### 2. **ProDashboard Container Enhancements**
- **File**: `components/ProDashboard.tsx` (interactive)
- **Done**:
  - [x] WidgetLibrary + WidgetEditor surfaced; add/remove + drag/resize + persist layout to DB
  - [x] Export/share flows with toasts + clipboard/share fallback (tests added)
  - [x] Simplified data reuse for performance/forecast/recommendation widgets
- **What's Still Missing**:
  - [ ] Additional RTL coverage for drag/resize flows (editor/library tests added)
  - [ ] Widget editor customization depth (data source mapping, validation)
  - [ ] Empty-state guidance + guardrails when org context missing
- **Est. Effort**: 2-4 hours for coverage + UX polish

#### 3. **Widget Data API Endpoints**
- **State**: `/api/dashboard/widgets`, `/api/dashboard/config/save`, `/api/dashboard/widgets/reorder` implemented with org tenancy, string widget IDs, and validation (tests cover missing IDs and bad configs).
- **What's Still Missing**:
  - [ ] Verify `/api/metrics/forecast`, `/api/platforms/comparison` outputs align with widget expectations
- **Est. Effort**: 1-2 hours

#### 4. **Database Schema Additions**
- **State**: `user_dashboard_config`, `user_widget_positions` (text widget_id), `dashboard_widgets` tables present with RLS + indexes; org index restored on `user_dashboard_widgets`.
- **What's Still Missing**:
  - [ ] Optional indices for frequent queries (widget_type, updated_at) if performance degrades
  - [ ] `geo_metrics` / `public_data_overlays` tables still TODO if required
- **Est. Effort**: 1-2 hours (schema tweak) + 2-3 hours (new tables) if needed

---

### 🟡 High Priority Features (Phase 2-3)

#### 5. **AI Chat Assistant Component**
- **Purpose**: "What does this mean?" modal with GPT context
- **What's Missing**:
  - [ ] `components/AskAnalyst.tsx` enhancement (exists but minimal)
  - [ ] Context-aware question handling
  - [ ] Conversation history display
  - [ ] Follow-up question suggestions
  - [ ] Citation of data sources
  - [ ] Mobile-friendly chat interface
- **Est. Effort**: 3-4 hours
- **Status**: Foundation exists, needs expansion

#### 6. **Weekly Summary Email**
- **Purpose**: Automated weekly insight emails
- **What's Missing**:
  - [ ] `/api/email/weekly-summary` endpoint
  - [ ] Email template with insights
  - [ ] Cron job scheduling (Vercel: `/api/cron/weekly-summary`)
  - [ ] Personalization based on user tier
  - [ ] Unsubscribe link handling
  - [ ] A/B testing variants
- **Est. Effort**: 4-5 hours
- **Dependency**: Email service (Resend configured)

#### 7. **Simplified PDF Report Generator**
- **Purpose**: Generate simple 1-page PDF reports
- **What's Missing**:
  - [ ] `lib/pdf/simplified-report.ts` service
  - [ ] TL;DR summary generation (use SimplifyReportContent)
  - [ ] Simplified chart rendering (bar/line only)
  - [ ] Platform comparison tables
  - [ ] Recommendation cards in PDF
  - [ ] Branded footer with logo
  - [ ] Mobile-friendly print styling
- **Est. Effort**: 4-5 hours
- **Dependency**: SimplifyReportContent, existing PDF base

#### 8. **Mobile Drawer Navigation**
- **Purpose**: Touch-friendly navigation for mobile users
- **What's Missing**:
  - [ ] `components/MobileDrawer.tsx` component
  - [ ] Slide-in navigation drawer
  - [ ] Quick-access widget menu
  - [ ] Mobile-optimized settings panel
  - [ ] Bottom tab bar for main sections
  - [ ] Touch-friendly button sizing (48px min)
- **Est. Effort**: 2-3 hours
- **Dependency**: None

---

### 🟠 Medium Priority Features (Phase 3)

#### 9. **Advanced Forecasting Options (Pro)**
- **What's Missing**:
  - [ ] Model selection UI (SES/ARIMA/Holt-Winters)
  - [ ] Confidence interval visualization
  - [ ] Scenario modeling ("what if" analysis)
  - [ ] Parameter adjustment interface
  - [ ] Model accuracy display
  - [ ] Historical accuracy metrics
- **Est. Effort**: 5-6 hours
- **Status**: Forecast engine exists, UI missing

#### 10. **Analyst Notes Full Version (Pro)**
- **Purpose**: Full-featured AI analyst notes
- **What's Missing**:
  - [ ] Rich text editor for notes
  - [ ] Statistical interpretation explanations
  - [ ] Experiment suggestions (A/B test ideas)
  - [ ] Root cause analysis display
  - [ ] Notes versioning/history
  - [ ] Team collaboration/comments
- **Est. Effort**: 4-5 hours
- **Status**: Basic version exists in `analyst-notes.ts`

#### 11. **Custom KPI Definitions**
- **Purpose**: Let Pro users create custom metrics
- **What's Missing**:
  - [ ] KPI builder UI component
  - [ ] Formula editor with drag-and-drop
  - [ ] Validation and preview
  - [ ] Save/manage custom KPIs
  - [ ] KPI usage across dashboard
  - [ ] Benchmark custom KPIs
- **Est. Effort**: 4-5 hours
- **Dependency**: Database schema for custom KPIs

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

#### 15. **Custom Branding & White Label**
- **What's Missing**:
  - [ ] Logo upload
  - [ ] Color theme customization
  - [ ] Domain mapping
  - [ ] Branded emails/PDFs
  - [ ] Custom favicon
- **Est. Effort**: 3-4 hours

#### 16. **Audio Summaries**
- **What's Missing**:
  - [ ] Text-to-speech service integration
  - [ ] Audio player UI
  - [ ] Playback speed controls
  - [ ] Transcript display
- **Est. Effort**: 2-3 hours
- **Spec**: "Audio summaries (GPT-to-voice)"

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
