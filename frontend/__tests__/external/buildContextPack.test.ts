// tests/external/buildContextPack.test.ts  
import { buildExternalContextPack } from '../../lib/external/buildContextPack';  
import type { ExternalSignal } from '../../lib/external/types';

// ---- Deterministic mocks for all sources ----  
jest.mock('../../lib/external/semrush', () => ({  
  fetchSemrush: jest.fn(async () => {  
    const s: ExternalSignal[] = [  
      {  
        source: 'semrush',  
        metric: 'demand_index',  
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
    ];  
    return s;  
  }),  
}));

jest.mock('../../lib/external/gtrends', () => ({  
  fetchGTrends: jest.fn(async () => {  
    const s: ExternalSignal[] = [  
      {  
        source: 'gtrends',  
        metric: 'category_interest',  
        label: 'Google Trends (category)',  
        value: 0.69,  
        changeWk: 0.12,  
        changeYr: 0.18,  
        raw: { terms: ['construction crm'] },  
        ts: '2025-10-12',  
        reliability: 'medium',  
      },  
      {  
        source: 'gtrends',  
        metric: 'brand_interest',  
        label: 'Google Trends (brand)',  
        value: 0.31,  
        changeWk: -0.04,  
        changeYr: 0.05,  
        raw: { terms: ['acme'] },  
        ts: '2025-10-12',  
        reliability: 'medium',  
      },  
    ];  
    return s;  
  }),  
}));

jest.mock('../../lib/external/moz', () => ({  
  fetchMoz: jest.fn(async () => {  
    const s: ExternalSignal[] = [  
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
    ];  
    return s;  
  }),  
}));

jest.mock('../../lib/external/ahrefs', () => ({  
  fetchAhrefs: jest.fn(async () => {  
    const s: ExternalSignal[] = [  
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
    ];  
    return s;  
  }),  
}));

jest.mock('../../lib/external/similarweb', () => ({  
  fetchSimilarweb: jest.fn(async () => {  
    const s: ExternalSignal[] = [  
      {  
        source: 'similarweb',  
        metric: 'traffic_share',  
        label: 'Category traffic index (Similarweb)',  
        value: 0.64,  
        changeWk: 0.05,  
        changeYr: 0.11,  
        ts: '2025-10-12',  
        raw: { category: 'construction crm', window: { min: 20, max: 120 } },  
        reliability: 'medium',  
      },  
    ];  
    return s;  
  }),  
}));

jest.mock('../../lib/external/calendar', () => ({
  computeCalendarFlags: jest.fn((weekEndISO: string) => {
    if (weekEndISO === '2025-10-12') {
      const s: ExternalSignal[] = [
        {
          source: 'calendar',
          metric: 'seasonality',
          label: 'Pre-holiday demand',
          value: 1.0,
          ts: weekEndISO,
          reliability: 'high',
          raw: { geo: 'US', weekEndISO },
        },
      ];
      return s;
    }
    return [];
  }),
}));

jest.mock('../../lib/external/bls', () => ({
  fetchBLS: jest.fn(async () => {
    const s: ExternalSignal[] = [
      {
        source: 'bls',
        metric: 'unemployment_rate',
        label: 'Unemployment Rate (BLS)',
        value: 0.041,
        changeWk: -0.001,
        changeYr: -0.005,
        raw: { seriesId: 'LNS14000000' },
        ts: '2025-10-12',
        reliability: 'high',
      },
      {
        source: 'bls',
        metric: 'cpi_all_items',
        label: 'CPI All Items (BLS)',
        value: 0.032,
        changeWk: 0.001,
        changeYr: 0.028,
        raw: { seriesId: 'CUUR0000SA0' },
        ts: '2025-10-12',
        reliability: 'high',
      },
    ];
    return s;
  }),
}));

jest.mock('../../lib/external/census', () => ({
  fetchCensus: jest.fn(async () => {
    const s: ExternalSignal[] = [
      {
        source: 'census',
        metric: 'retail_sales_index',
        label: 'Retail Sales Index (Census)',
        value: 0.68,
        changeWk: 0.02,
        changeYr: 0.05,
        raw: { naics: '44X45' },
        ts: '2025-10-12',
        reliability: 'high',
      },
    ];
    return s;
  }),
}));

afterEach(() => {
  jest.clearAllMocks();
});

describe('buildExternalContextPack (deterministic)', () => {  
  it('merges signals and emits concise annotations', async () => {  
    const pack = await buildExternalContextPack({  
      weekEnd: '2025-10-12',  
      geo: 'US',  
      domain: 'acme.co',  
      brandTerms: ['acme'],  
      categoryTerms: ['construction crm'],  
      category: 'construction crm',  
    });

    // Core fields  
    expect(pack.weekEnd).toBe('2025-10-12');  
    expect(pack.geo).toBe('US');  
    expect(pack.category).toBe('construction crm');  
    expect(pack.signals.length).toBeGreaterThanOrEqual(7); // semrush(2)+gtrends(2)+moz(2)+ahrefs(2)+similarweb(1)+calendar(1) => mocked ≥7  
    expect(pack.runs).toEqual([]);
    // A few exact checks  
    const demand = pack.signals.find(s => s.metric === 'demand_index');  
    expect(demand?.value).toBeCloseTo(0.72, 4);  
    const comp = pack.signals.find(s => s.metric === 'competitiveness');  
    expect((comp?.value ?? 0)).toBeGreaterThan(0.6);

    // Annotation rules from the spec:  
    // - demand changeWk 0.14 → "rising strongly WoW"  
    // - competitiveness ~0.77 → "high"  
    // - calendar present → "seasonal event"  
    expect(pack.annotations).toMatchInlineSnapshot(`
Array [
  "Category demand rising strongly WoW.",
  "Competitive pressure is high.",
  "Seasonal event likely impacts performance.",
]
`);  
  });  

  it('continues when a source fails and surfaces a soft annotation', async () => {
    const { fetchSemrush } = require('../../lib/external/semrush') as {
      fetchSemrush: jest.Mock;
    };

    fetchSemrush.mockRejectedValueOnce(new Error('SEMrush timeout'));
    fetchSemrush.mockRejectedValueOnce(new Error('SEMrush timeout'));
    fetchSemrush.mockRejectedValueOnce(new Error('SEMrush timeout'));
    fetchSemrush.mockRejectedValueOnce(new Error('SEMrush timeout'));

    const pack = await buildExternalContextPack({
      weekEnd: '2025-10-12',
      geo: 'US',
      domain: 'acme.co',
      brandTerms: ['acme'],
      categoryTerms: ['construction crm'],
      category: 'construction crm',
    });

    expect(pack.signals.some(signal => signal.metric === 'demand_index')).toBe(
      false
    );
    expect(
      pack.annotations.some(annotation =>
        annotation.includes('SEMrush data unavailable this week')
      )
    ).toBe(true);
  });
});
