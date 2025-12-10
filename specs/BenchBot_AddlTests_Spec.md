Awesome—here are **ready-to-drop Jest tests** that cover the normalizers and the context pack builder with **deterministic mocks** (no randomness). They’ll keep your behavior locked while you wire real APIs later.

---

# **1\) Unit tests for normalizers**

**File:** `tests/external/types.test.ts`

// tests/external/types.test.ts  
import { normalizeIndex, scale01, SeriesPoint } from '../../src/external/types';

describe('normalizeIndex', () \=\> {  
  it('scales a simple rising series to 0..1 and computes WoW', () \=\> {  
    const series: SeriesPoint\[\] \= \[  
      { ts: '2025-09-21', value: 0 },  
      { ts: '2025-09-28', value: 10 },  
      { ts: '2025-10-05', value: 20 },  
      { ts: '2025-10-12', value: 30 },  
    \];  
    const n \= normalizeIndex(series, 4);  
    // min=0, max=30 → span=30 → last=30→1.00, prev=20→0.6667 → wow≈0.3333  
    expect(n.value01).toBeCloseTo(1.0, 6);  
    expect(n.wow\!).toBeCloseTo(0.3333333, 5);  
    expect(n.yoy).toBeNull(); // no year-ago point  
    expect(n.window).toEqual({ min: 0, max: 30 });  
  });

  it('handles constant series (no span) without NaNs', () \=\> {  
    const series: SeriesPoint\[\] \= \[  
      { ts: '2025-09-28', value: 5 },  
      { ts: '2025-10-05', value: 5 },  
      { ts: '2025-10-12', value: 5 },  
    \];  
    const n \= normalizeIndex(series, 52);  
    // span≈1e-9 → scaled values clamp to 0 → wow \= 0  
    expect(n.value01).toBe(0);  
    expect(n.wow).toBe(0);  
    expect(n.yoy).toBeNull();  
  });

  it('returns nulls for empty/invalid series', () \=\> {  
    // @ts-expect-error testing defensive branch  
    const n \= normalizeIndex(undefined as any, 52);  
    expect(n.value01).toBeNull();  
    expect(n.wow).toBeNull();  
    expect(n.yoy).toBeNull();  
    expect(n.window).toBeNull();  
  });  
});

describe('scale01', () \=\> {  
  it('scales within min..max to 0..1', () \=\> {  
    expect(scale01(50, 0, 100).value01).toBeCloseTo(0.5);  
    expect(scale01(0, 0, 100).value01).toBe(0);  
    expect(scale01(100, 0, 100).value01).toBe(1);  
  });

  it('clamps outside the range', () \=\> {  
    expect(scale01(-10, 0, 100).value01).toBe(0);  
    expect(scale01(150, 0, 100).value01).toBe(1);  
  });

  it('returns null for null/NaN', () \=\> {  
    expect(scale01(null as any, 0, 100).value01).toBeNull();  
    // @ts-expect-error test invalid  
    expect(scale01(NaN as any, 0, 100).value01).toBeNull();  
  });  
});

---

# **2\) Snapshot-style test for the Context Pack builder**

We mock each external fetcher to return **fixed signals** so the result is deterministic.

**File:** `tests/external/buildContextPack.test.ts`

// tests/external/buildContextPack.test.ts  
import { buildExternalContextPack } from '../../src/external/buildContextPack';  
import type { ExternalSignal } from '../../src/external/types';

// \---- Deterministic mocks for all sources \----  
jest.mock('../../src/external/semrush', () \=\> ({  
  fetchSemrush: jest.fn(async () \=\> {  
    const s: ExternalSignal\[\] \= \[  
      {  
        source: 'semrush',  
        metric: 'demand\_index',  
        label: 'Search demand (category)',  
        value: 0.72,  
        changeWk: 0.14,  
        changeYr: 0.21,  
        raw: { window: { min: 10, max: 100 } },  
        ts: '2025-10-12',  
        reliability: 'high',  
      },  
      {  
        source: 'semrush',  
        metric: 'competitiveness',  
        label: 'Competitive pressure',  
        value: 0.77,  
        ts: '2025-10-12',  
        raw: { competitionIndex: 77 },  
        reliability: 'high',  
      },  
    \];  
    return s;  
  }),  
}));

jest.mock('../../src/external/gtrends', () \=\> ({  
  fetchGTrends: jest.fn(async () \=\> {  
    const s: ExternalSignal\[\] \= \[  
      {  
        source: 'gtrends',  
        metric: 'category\_interest',  
        label: 'Google Trends (category)',  
        value: 0.69,  
        changeWk: 0.12,  
        changeYr: 0.18,  
        raw: { terms: \['construction crm'\] },  
        ts: '2025-10-12',  
        reliability: 'medium',  
      },  
      {  
        source: 'gtrends',  
        metric: 'brand\_interest',  
        label: 'Google Trends (brand)',  
        value: 0.31,  
        changeWk: \-0.04,  
        changeYr: 0.05,  
        raw: { terms: \['acme'\] },  
        ts: '2025-10-12',  
        reliability: 'medium',  
      },  
    \];  
    return s;  
  }),  
}));

jest.mock('../../src/external/moz', () \=\> ({  
  fetchMoz: jest.fn(async () \=\> {  
    const s: ExternalSignal\[\] \= \[  
      {  
        source: 'moz',  
        metric: 'visibility',  
        label: 'Domain visibility (Moz DA)',  
        value: 0.55,  
        ts: '2025-10-12',  
        raw: { domainAuthority: 55, domain: 'acme.co' },  
        reliability: 'medium',  
      },  
      {  
        source: 'moz',  
        metric: 'competitiveness',  
        label: 'Keyword difficulty (Moz)',  
        value: 0.62,  
        ts: '2025-10-12',  
        raw: { keywordDifficulty: 62 },  
        reliability: 'medium',  
      },  
    \];  
    return s;  
  }),  
}));

jest.mock('../../src/external/ahrefs', () \=\> ({  
  fetchAhrefs: jest.fn(async () \=\> {  
    const s: ExternalSignal\[\] \= \[  
      {  
        source: 'ahrefs',  
        metric: 'visibility',  
        label: 'Domain visibility (Ahrefs DR)',  
        value: 0.48,  
        ts: '2025-10-12',  
        raw: { domainRating: 48, domain: 'acme.co' },  
        reliability: 'medium',  
      },  
      {  
        source: 'ahrefs',  
        metric: 'competitiveness',  
        label: 'Competitive pressure (Ahrefs)',  
        value: 0.66,  
        ts: '2025-10-12',  
        raw: { competitionIndex: 0.66 },  
        reliability: 'medium',  
      },  
    \];  
    return s;  
  }),  
}));

jest.mock('../../src/external/similarweb', () \=\> ({  
  fetchSimilarweb: jest.fn(async () \=\> {  
    const s: ExternalSignal\[\] \= \[  
      {  
        source: 'similarweb',  
        metric: 'traffic\_share',  
        label: 'Category traffic index (Similarweb)',  
        value: 0.64,  
        changeWk: 0.05,  
        changeYr: 0.11,  
        ts: '2025-10-12',  
        raw: { category: 'construction crm', window: { min: 20, max: 120 } },  
        reliability: 'medium',  
      },  
    \];  
    return s;  
  }),  
}));

jest.mock('../../src/external/calendar', () \=\> ({  
  computeCalendarFlags: jest.fn((weekEndISO: string) \=\> {  
    if (weekEndISO \=== '2025-10-12') {  
      const s: ExternalSignal\[\] \= \[  
        {  
          source: 'calendar',  
          metric: 'seasonality',  
          label: 'Pre-holiday demand',  
          value: 1.0,  
          ts: weekEndISO,  
          reliability: 'high',  
          raw: { geo: 'US', weekEndISO },  
        },  
      \];  
      return s;  
    }  
    return \[\];  
  }),  
}));

describe('buildExternalContextPack (deterministic)', () \=\> {  
  it('merges signals and emits concise annotations', async () \=\> {  
    const pack \= await buildExternalContextPack({  
      weekEnd: '2025-10-12',  
      geo: 'US',  
      domain: 'acme.co',  
      brandTerms: \['acme'\],  
      categoryTerms: \['construction crm'\],  
      category: 'construction crm',  
    });

    // Core fields  
    expect(pack.weekEnd).toBe('2025-10-12');  
    expect(pack.geo).toBe('US');  
    expect(pack.category).toBe('construction crm');  
    expect(pack.signals.length).toBeGreaterThanOrEqual(7); // semrush(2)+gtrends(2)+moz(2)+ahrefs(2)+similarweb(1)+calendar(1) \=\> mocked ≥7  
    // A few exact checks  
    const demand \= pack.signals.find(s \=\> s.metric \=== 'demand\_index');  
    expect(demand?.value).toBeCloseTo(0.72, 4);  
    const comp \= pack.signals.find(s \=\> s.metric \=== 'competitiveness');  
    expect((comp?.value ?? 0)).toBeGreaterThan(0.6);

    // Annotation rules from the spec:  
    // \- demand changeWk 0.14 → "rising strongly WoW"  
    // \- competitiveness \~0.77 → "high"  
    // \- calendar present → "seasonal event"  
    expect(pack.annotations).toMatchInlineSnapshot(\`  
Array \[  
  "Category demand rising strongly WoW.",  
  "Competitive pressure is high.",  
  "Seasonal event likely impacts performance.",  
\]  
\`);  
  });  
});

---

# **3\) (Optional) Minimal Jest config for TS**

If you don’t already have it, add **`jest.config.ts`** with `ts-jest`:

// jest.config.ts  
import type { Config } from 'jest';

const config: Config \= {  
  testEnvironment: 'node',  
  transform: { '^.+\\\\.tsx?$': \['ts-jest', { tsconfig: 'tsconfig.json' }\] },  
  testMatch: \['\*\*/tests/\*\*/\*.test.ts'\],  
  moduleNameMapper: {  
    '^@/(.\*)$': '\<rootDir\>/$1', // if you use @/ imports  
  },  
};  
export default config;

Install dev deps if needed:

npm i \-D jest ts-jest @types/jest  
npx ts-jest config:init  \# (if you want it to scaffold)

---

# **4\) Run the tests**

npx jest tests/external \--coverage=false

You should see:

* All **normalizer** tests pass.  
* The **context pack** test uses mocks and verifies merged signals \+ annotations via an **inline snapshot** (stable & readable).

---

If you want, I can also add a **small test** that converts the packed signals into the **LLM context JSON** via your `toLLMExternalContext()` helper, ensuring only the chosen metrics are exported and numbers remain normalized.

Sweet — here’s a tiny, deterministic test for your LLM context export, plus a minimal helper implementation (if you haven’t created it yet).

---

## **1\) Helper (implementation)**

**File:** `src/external/toLLMExternalContext.ts`

// src/external/toLLMExternalContext.ts  
import type { ExternalSignal } from './types';

export type ExternalContextPack \= {  
  weekEnd: string;  
  geo?: string;  
  category?: string;  
  brandTerms: string\[\];  
  categoryTerms: string\[\];  
  signals: ExternalSignal\[\];  
  annotations: string\[\];  
};

const pickMetric \= (signals: ExternalSignal\[\], metric: string) \=\>  
  signals.find(s \=\> s.metric \=== metric);

const toMini \= (s?: ExternalSignal | null) \=\>  
  s ? {  
    value: s.value ?? null,  
    changeWk: s.changeWk ?? null,  
    changeYr: s.changeYr ?? null,  
    source: s.source,  
  } : null;

/\*\* Export a compact, stable JSON object for prompting. \*/  
export function toLLMExternalContext(pack: ExternalContextPack) {  
  const { weekEnd, geo, category, signals, annotations } \= pack;

  return {  
    weekEnd,  
    geo: geo ?? null,  
    category: category ?? null,  
    external: {  
      demand\_index:   toMini(pickMetric(signals, 'demand\_index')),  
      category\_interest: toMini(pickMetric(signals, 'category\_interest')),  
      brand\_interest: toMini(pickMetric(signals, 'brand\_interest')),  
      competitiveness: toMini(pickMetric(signals, 'competitiveness')),  
      traffic\_share:   toMini(pickMetric(signals, 'traffic\_share')),  
      seasonality:     toMini(pickMetric(signals, 'seasonality')),  
    },  
    notes: annotations.slice(0, 6), // keep it brief for prompt budget  
  };  
}

---

## **2\) Tests**

**File:** `tests/external/toLLMExternalContext.test.ts`

// tests/external/toLLMExternalContext.test.ts  
import { toLLMExternalContext } from '../../src/external/toLLMExternalContext';  
import type { ExternalSignal } from '../../src/external/types';

const sig \= (partial: Partial\<ExternalSignal\>): ExternalSignal \=\> ({  
  source: 'gtrends',  
  metric: 'category\_interest' as any,  
  label: 'x',  
  value: 0.5,  
  ts: '2025-10-12',  
  reliability: 'medium',  
  ...partial,  
});

describe('toLLMExternalContext', () \=\> {  
  it('maps known metrics and keeps values normalized', () \=\> {  
    const pack \= {  
      weekEnd: '2025-10-12',  
      geo: 'US',  
      category: 'construction crm',  
      brandTerms: \['acme'\],  
      categoryTerms: \['construction crm'\],  
      annotations: \['Demand rising', 'Competitive pressure is high.'\],  
      signals: \[  
        sig({ source: 'semrush', metric: 'demand\_index', value: 0.72, changeWk: 0.14, changeYr: 0.21 }),  
        sig({ source: 'gtrends', metric: 'category\_interest', value: 0.69, changeWk: 0.12, changeYr: 0.18 }),  
        sig({ source: 'gtrends', metric: 'brand\_interest', value: 0.31, changeWk: \-0.04, changeYr: 0.05 }),  
        sig({ source: 'semrush', metric: 'competitiveness', value: 0.77 }),  
        sig({ source: 'similarweb', metric: 'traffic\_share', value: 0.64, changeWk: 0.05, changeYr: 0.11 }),  
        sig({ source: 'calendar', metric: 'seasonality', value: 1.0, label: 'Pre-holiday' }),  
        // extra unknown metric should be ignored by exporter:  
        sig({ source: 'moz', metric: 'visibility' as any, value: 0.55 }),  
      \],  
    };

    const out \= toLLMExternalContext(pack);

    expect(out.weekEnd).toBe('2025-10-12');  
    expect(out.geo).toBe('US');  
    expect(out.category).toBe('construction crm');  
    // Ensure shape and normalization  
    expect(out.external.demand\_index).toEqual({  
      value: 0.72, changeWk: 0.14, changeYr: 0.21, source: 'semrush',  
    });  
    expect(out.external.category\_interest?.value).toBeCloseTo(0.69);  
    expect(out.external.brand\_interest?.changeWk).toBeCloseTo(-0.04);  
    expect(out.external.competitiveness?.value).toBeCloseTo(0.77);  
    expect(out.external.traffic\_share?.changeYr).toBeCloseTo(0.11);  
    expect(out.external.seasonality?.value).toBe(1.0);

    // Unknown metrics do not appear  
    // @ts-expect-error visibility is not exported  
    expect(out.external.visibility).toBeUndefined();

    // Notes capped  
    expect(out.notes).toEqual(\['Demand rising', 'Competitive pressure is high.'\]);  
  });

  it('outputs nulls when metrics are missing', () \=\> {  
    const pack \= {  
      weekEnd: '2025-10-12',  
      geo: undefined,  
      category: undefined,  
      brandTerms: \[\],  
      categoryTerms: \[\],  
      annotations: \[\],  
      signals: \[\], // no signals  
    };

    const out \= toLLMExternalContext(pack as any);

    expect(out.geo).toBeNull();  
    expect(out.category).toBeNull();  
    expect(out.external).toEqual({  
      demand\_index: null,  
      category\_interest: null,  
      brand\_interest: null,  
      competitiveness: null,  
      traffic\_share: null,  
      seasonality: null,  
    });  
    expect(out.notes).toEqual(\[\]);  
  });  
});

---

## **3\) Run**

npx jest tests/external/toLLMExternalContext.test.ts \--coverage=false

If you want, I can also add a micro e2e-style test that builds a **full ExternalContextPack** via your mocked `buildExternalContextPack()` and then asserts the **LLM context** output (end-to-end).

