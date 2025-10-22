# Zero-Lead Guidance System

Complete guide for BenchBot's zero-lead guidance system, providing actionable recommendations when lead volume is insufficient for reliable KPI calculations.

## Table of Contents

1. [Overview](#overview)
2. [How It Works](#how-it-works)
3. [Enhancements (Session 17)](#enhancements-session-17)
4. [Usage](#usage)
5. [Configuration](#configuration)
6. [Visual Design](#visual-design)
7. [Accessibility](#accessibility)
8. [Testing](#testing)
9. [Best Practices](#best-practices)

---

## Overview

### What is Zero-Lead Guidance?

Zero-lead guidance is a user assistance system that activates when:
- **No leads captured** (gathering state)
- **Insufficient lead volume** for reliable CPL calculations (limited state)

It provides contextualized recommendations to help users:
- Diagnose tracking issues
- Increase traffic volume
- Understand data readiness thresholds
- Take appropriate next steps

### Why Is It Important?

When lead volume is low or zero:
- CPL and CVR metrics become unreliable or undefined
- Users may misinterpret incomplete data
- Tracking issues may go undetected
- Campaigns may be paused prematurely

The guidance system prevents these issues by providing clear, actionable recommendations.

---

## How It Works

### Architecture

```
┌────────────────────┐
│  Analyze KPIs      │
│  - Leads           │
│  - Conversions     │
│  - Clicks          │
│  - Spend           │
└─────────┬──────────┘
          │
          ▼
┌────────────────────┐
│  Determine State   │
│  ready/limited/    │
│  gathering         │
└─────────┬──────────┘
          │
          ▼
┌────────────────────┐
│  Build Guidance    │
│  - Headline        │
│  - Bullets         │
│  - Actions         │
└─────────┬──────────┘
          │
          ▼
┌────────────────────┐
│  Render Component  │
│  or PDF Section    │
└────────────────────┘
```

### States

**1. Ready** → No guidance (sufficient data)
- Leads ≥ minLeadsForCPL (default: 5)
- Conversions ≥ minConversionsForCVR (default: 3)
- Clicks ≥ minClicksForCVR (default: 100)

**2. Limited** → Yellow banner (low volume)
- Some leads, but below thresholds
- CPL/CVR metrics exist but may be volatile
- "Keep traffic flowing" messaging

**3. Gathering** → Amber banner (no leads)
- Zero leads captured
- Tracking verification recommended
- "Gathering data" messaging

### Priority-Based Action Ordering (Session 17 Enhancement)

Actions are sorted by priority to ensure critical issues are addressed first:

**Priority 1 - CRITICAL** (🔴):
- Tracking failures (conversion tags not firing)
- High-impact technical issues

**Priority 2 - HIGH** (⚠️):
- Zero leads with traffic (landing page issues)
- Campaign configuration problems

**Priority 3 - MEDIUM**:
- Volume/budget recommendations
- Targeting adjustments

**Priority 4 - LOW**:
- Maintenance guidance
- "Keep campaigns running" messages

**Priority 5 - DEFAULT**:
- Passive monitoring recommendations

---

## Enhancements (Session 17)

### 1. Priority-Based Action Ordering

**Before**: Actions displayed in arbitrary order
```typescript
actions = [
  "Monitor campaigns...",
  "Verify conversion tags...",  // Critical, but shown last
  "Increase budget..."
]
```

**After**: Actions sorted by priority
```typescript
actions = [
  "🔴 CRITICAL: Verify conversion tags...",  // Priority 1
  "⚠️ Test conversion tracking...",          // Priority 1
  "Review campaign targeting...",             // Priority 2
  "Increase daily budget...",                 // Priority 3
  "Keep campaigns running..."                 // Priority 4
]
```

### 2. Enhanced Visual Design

**Improvements**:
- Gradient backgrounds (`from-amber-50 to-amber-100`)
- Hover effects (`hover:shadow-lg transition-all`)
- Better spacing (`p-5 md:p-6`)
- Responsive layouts (`flex-col sm:flex-row`)
- Icon indicators (📋 for actions, 🚦/⏳ for state)

### 3. Improved Accessibility

**ARIA Enhancements**:
- `role="region"` for semantic sectioning
- `aria-live="polite"` for dynamic updates
- `aria-labelledby` for associating content
- Screen reader-only headings (`sr-only`)
- Descriptive icon labels

### 4. Better Mobile Experience

**Responsive Design**:
- Flexible layouts that adapt to screen size
- Larger touch targets on mobile
- Readable font sizes (`text-sm md:text-base`)
- Collapsible header on small screens

### 5. Contextual Messaging

**Scenario-Based Actions**:
- Clicks but no leads → Landing page focus
- No clicks → Traffic/budget focus
- Tracking warnings → Pixel verification
- Low conversions → Tag testing

---

## Usage

### In React Components

```tsx
import ZeroLeadGuidance from '@/components/ZeroLeadGuidance';
import { buildZeroLeadGuidance } from '@/lib/zero-lead-guidance';

function ReportView({ report }) {
  // Generate guidance
  const guidance = buildZeroLeadGuidance({
    kpis: {
      Leads: report.leads,
      Conversions: report.conversions,
      Clicks: report.clicks,
      Spend: report.spend,
    },
    readiness: report.globalReadiness,
    reliabilityWarnings: report.reliabilityWarnings,
  });

  return (
    <div>
      {guidance && <ZeroLeadGuidance guidance={guidance} />}
      {/* Rest of report */}
    </div>
  );
}
```

### In API Routes

```typescript
import { buildZeroLeadGuidance } from '@/lib/zero-lead-guidance';

// In generate-report.ts
const zeroLeadGuidance = buildZeroLeadGuidance({
  kpis: {
    Leads: kpiData.leads,
    Conversions: kpiData.conversions,
    Clicks: kpiData.clicks,
    Spend: kpiData.spend,
  },
  readiness: globalReadiness,
  thresholds: {
    minLeadsForCPL: 5,
    minConversionsForCVR: 3,
    minClicksForCVR: 100,
  },
  reliabilityWarnings: warnings,
});

// Add to response
const report = {
  ...otherData,
  zeroLeadGuidance,
};
```

### In PDF Generation

```typescript
// In generate-pdf-report.ts
function renderZeroLeadGuidance(doc, report, y) {
  const guidance = report.zeroLeadGuidance;
  if (!guidance) return y;

  // Render headline
  doc.setFontSize(16);
  doc.text(guidance.headline, 50, y);
  y += 25;

  // Render bullets
  guidance.bullets.forEach(bullet => {
    doc.text(`• ${bullet}`, 60, y);
    y += 15;
  });

  // Render actions
  y += 10;
  doc.setFontSize(14);
  doc.text('Recommended Actions:', 50, y);
  y += 20;

  guidance.actions.forEach((action, i) => {
    doc.text(`${i + 1}. ${action}`, 60, y);
    y += 15;
  });

  return y;
}
```

---

## Configuration

### Default Thresholds

Defined in `lib/data-readiness.ts`:

```typescript
export const DEFAULT_READINESS_CONFIG = {
  minLeadsForCPL: 5,           // CPL stable after 5 leads
  minConversionsForCVR: 3,     // CVR stable after 3 conversions
  minClicksForCVR: 100,        // CVR reliable after 100 clicks
  minSpendForEfficiency: 100,  // Efficiency metrics after $100
  minWindowDays: 7,            // Minimum 7 days of data
};
```

### Custom Thresholds

```typescript
const guidance = buildZeroLeadGuidance({
  kpis: { /* ... */ },
  thresholds: {
    minLeadsForCPL: 10,      // Custom: Require 10 leads
    minClicksForCVR: 200,    // Custom: Require 200 clicks
  },
});
```

### Tracking Warning Codes

Guidance system recognizes these warning codes as tracking issues:

```typescript
const TRACKING_WARNING_CODES = [
  'TRACKING_SUSPECT',  // Suspicious tracking patterns
  'DATA_GAP',          // Missing data periods
];
```

---

## Visual Design

### Color Schemes

**Gathering State** (Amber):
- Background: Gradient from amber-50 to amber-100
- Border: amber-500 (4px left border)
- Badge: amber-300 with amber-400 ring
- Icon: 🚦 (traffic light - "data gathering in progress")

**Limited State** (Yellow):
- Background: Gradient from yellow-50 to yellow-100
- Border: yellow-500 (4px left border)
- Badge: yellow-300 with yellow-400 ring
- Icon: ⏳ (hourglass - "waiting for more data")

### Layout Structure

```
┌─────────────────────────────────────────────┐
│ 🚦 Data Readiness Support   [Gathering data]│
│    Gathering data — KPIs temporarily hidden │
├─────────────────────────────────────────────┤
│ Current Situation:                          │
│ • No verified leads captured                │
│ • Conversion tracking not firing            │
│ • Clicks below threshold                    │
├─────────────────────────────────────────────┤
│ 📋 Recommended Actions:                     │
│ 1. 🔴 CRITICAL: Verify conversion tags...   │
│ 2. ⚠️ Test conversion tracking...           │
│ 3. Increase daily budget...                 │
└─────────────────────────────────────────────┘
```

### Typography

- **Headline**: Bold, 18-20px
- **Label**: Uppercase, 12px, tracking-wider
- **Bullets**: 14-16px, leading-relaxed
- **Actions**: 14-16px, numbered, critical items bold

---

## Accessibility

### ARIA Attributes

```tsx
<section
  aria-label="Zero-lead guidance callout"
  role="region"
  aria-live="polite"
>
  <header aria-labelledby="zero-lead-headline">
    <h3 id="zero-lead-headline">{headline}</h3>
  </header>

  <ul aria-labelledby="zero-lead-headline">
    {bullets.map(bullet => <li>{bullet}</li>)}
  </ul>

  <div
    role="complementary"
    aria-labelledby="zero-lead-actions-heading"
  >
    <h4 id="zero-lead-actions-heading">
      Recommended Actions
    </h4>
    {/* Actions */}
  </div>
</section>
```

### Keyboard Navigation

- All interactive elements are keyboard accessible
- Focus indicators visible (`focus:ring-2`)
- Logical tab order maintained
- Screen reader announcements for state changes

### Color Contrast

All text meets WCAG AA standards:
- Dark text on light backgrounds (amber-950 on amber-50)
- Border contrast ratio > 3:1
- Critical text uses additional indicators (emojis, bold)

---

## Testing

### Unit Tests

Located in `__tests__/unit/lib/zero-lead-guidance.test.ts`:

```typescript
describe('buildZeroLeadGuidance', () => {
  it('returns null when data is sufficient', () => {
    const guidance = buildZeroLeadGuidance({
      kpis: { Leads: 10, Conversions: 5, Clicks: 200 },
      readiness: 'ready',
    });

    expect(guidance).toBeNull();
  });

  it('prioritizes tracking issues in actions', () => {
    const guidance = buildZeroLeadGuidance({
      kpis: { Leads: 0, Conversions: 0, Clicks: 50 },
      reliabilityWarnings: [{
        code: 'TRACKING_SUSPECT',
        level: 'critical',
      }],
    });

    // First action should be critical tracking verification
    expect(guidance.actions[0]).toContain('CRITICAL');
  });
});
```

### Integration Tests

Located in `__tests__/integration/zero-lead-scenarios.test.ts`:

Tests cover:
- Gathering state (0 leads)
- Limited state (low volume)
- Ready state (sufficient data)
- Tracking warnings integration
- DTO adaptation
- PDF rendering

### Manual Testing Checklist

- [ ] Guidance appears when leads = 0
- [ ] Guidance hidden when data sufficient
- [ ] Actions sorted by priority
- [ ] Critical items highlighted
- [ ] Mobile responsive layout
- [ ] Screen reader announces content
- [ ] PDF includes guidance section
- [ ] Telemetry events fired

---

## Best Practices

### 1. Use Appropriate Thresholds

```typescript
// ✅ Good: Industry-appropriate thresholds
const guidance = buildZeroLeadGuidance({
  kpis: { /* ... */ },
  thresholds: {
    minLeadsForCPL: 5,      // Reasonable for B2B
    minClicksForCVR: 100,   // Standard statistical significance
  },
});

// ❌ Bad: Thresholds too low
const guidance = buildZeroLeadGuidance({
  kpis: { /* ... */ },
  thresholds: {
    minLeadsForCPL: 1,      // Too volatile
    minClicksForCVR: 10,    // Not statistically significant
  },
});
```

### 2. Always Check for Tracking Issues

```typescript
// ✅ Good: Pass reliability warnings
const guidance = buildZeroLeadGuidance({
  kpis: { /* ... */ },
  reliabilityWarnings: warnings,  // Include tracking warnings
});

// ❌ Bad: Ignore warnings
const guidance = buildZeroLeadGuidance({
  kpis: { /* ... */ },
  // Missing reliability warnings - tracking issues won't be flagged
});
```

### 3. Render Guidance Early

```tsx
// ✅ Good: Show guidance before metrics
<div>
  {guidance && <ZeroLeadGuidance guidance={guidance} />}
  <MetricTable data={data} />
</div>

// ❌ Bad: Hide guidance at bottom
<div>
  <MetricTable data={data} />
  {/* User may miss guidance */}
  {guidance && <ZeroLeadGuidance guidance={guidance} />}
</div>
```

### 4. Don't Suppress Valid Metrics

```typescript
// ✅ Good: Only suppress derived metrics
if (readiness === 'gathering') {
  cpl = null;  // CPL requires leads
  cvr = null;  // CVR requires conversions
  // But still show Spend, Clicks, Impressions
}

// ❌ Bad: Suppress all metrics
if (readiness === 'gathering') {
  // Don't hide Spend, Clicks, Impressions!
}
```

### 5. Update Guidance Dynamically

```tsx
// ✅ Good: Regenerate guidance when data changes
useEffect(() => {
  const newGuidance = buildZeroLeadGuidance({
    kpis: latestKpis,
    readiness: currentReadiness,
  });
  setGuidance(newGuidance);
}, [latestKpis, currentReadiness]);

// ❌ Bad: Stale guidance
// Guidance generated once and never updated
```

---

## Summary

Zero-lead guidance in BenchBot:
- ✅ **Context-Aware** - Adapts to specific scenarios
- ✅ **Prioritized** - Critical issues addressed first
- ✅ **Accessible** - Full WCAG AA compliance
- ✅ **Responsive** - Mobile-friendly design
- ✅ **Tested** - Comprehensive unit and integration tests
- ✅ **Documented** - Complete API and usage docs

**Key Takeaway**: Zero-lead guidance ensures users always know what to do next, even when data is insufficient. Priority-based actions and clear visual hierarchy make critical issues immediately apparent.
