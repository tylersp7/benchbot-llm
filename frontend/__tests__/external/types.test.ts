// tests/external/types.test.ts  
import { normalizeIndex, scale01, SeriesPoint } from '../../lib/external/types';

describe('normalizeIndex', () => {  
  it('scales a simple rising series to 0..1 and computes WoW', () => {  
    const series: SeriesPoint[] = [  
      { ts: '2025-09-21', value: 0 },  
      { ts: '2025-09-28', value: 10 },  
      { ts: '2025-10-05', value: 20 },  
      { ts: '2025-10-12', value: 30 },  
    ];  
    const n = normalizeIndex(series, 4);  
    // min=0, max=30 → span=30 → last=30→1.00, prev=20→0.6667 → wow≈0.3333  
    expect(n.value01).toBeCloseTo(1.0, 6);  
    expect(n.wow).toBeCloseTo(0.3333333, 5);  
    expect(n.yoy).toBeNull(); // no year-ago point  
    expect(n.window).toEqual({ min: 0, max: 30 });  
  });

  it('handles constant series (no span) without NaNs', () => {  
    const series: SeriesPoint[] = [  
      { ts: '2025-09-28', value: 5 },  
      { ts: '2025-10-05', value: 5 },  
      { ts: '2025-10-12', value: 5 },  
    ];  
    const n = normalizeIndex(series, 52);  
    // span≈1e-9 → scaled values clamp to 0 → wow = 0  
    expect(n.value01).toBe(0);  
    expect(n.wow).toBe(0);  
    expect(n.yoy).toBeNull();  
  });

  it('returns nulls for empty/invalid series', () => {  
    // @ts-expect-error testing defensive branch  
    const n = normalizeIndex(undefined as any, 52);  
    expect(n.value01).toBeNull();  
    expect(n.wow).toBeNull();  
    expect(n.yoy).toBeNull();  
    expect(n.window).toBeNull();  
  });  
});

describe('scale01', () => {  
  it('scales within min..max to 0..1', () => {  
    expect(scale01(50, 0, 100).value01).toBeCloseTo(0.5);  
    expect(scale01(0, 0, 100).value01).toBe(0);  
    expect(scale01(100, 0, 100).value01).toBe(1);  
  });

  it('clamps outside the range', () => {  
    expect(scale01(-10, 0, 100).value01).toBe(0);  
    expect(scale01(150, 0, 100).value01).toBe(1);  
  });

  it('returns null for null/NaN', () => {  
    expect(scale01(null as any, 0, 100).value01).toBeNull();  
    // @ts-expect-error test invalid  
    expect(scale01(NaN as any, 0, 100).value01).toBeNull();  
  });  
});
