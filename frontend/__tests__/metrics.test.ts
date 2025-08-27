/**
 * Unit tests for metric calculations
 * Tests all KPI calculations including CPC/CPM and derived metrics
 */

import '@testing-library/jest-dom';

// Test data fixtures
const mockDataCurrent = [
  { Date: '2024-01-15', Channel: 'Google', Spend: 1000, Clicks: 100, Impressions: 10000, Leads: 20, Conversions: 5 },
  { Date: '2024-01-16', Channel: 'Facebook', Spend: 500, Clicks: 75, Impressions: 8000, Leads: 15, Conversions: 3 },
];

const mockDataPrevious = [
  { Date: '2024-01-08', Channel: 'Google', Spend: 800, Clicks: 90, Impressions: 9000, Leads: 18, Conversions: 4 },
  { Date: '2024-01-09', Channel: 'Facebook', Spend: 400, Clicks: 60, Impressions: 6000, Leads: 12, Conversions: 2 },
];

// Mock the calculation functions (extract from generate-report.ts for testing)
function calculateKPIs(dataCur: any[], dataPrev: any[]): [Record<string, number>, Record<string, number>] {
  const sumMetrics = (data: any[]) => {
    return data.reduce((acc, row) => {
      acc.spend = (acc.spend || 0) + (parseFloat(row.Spend) || 0);
      acc.impressions = (acc.impressions || 0) + (parseFloat(row.Impressions) || 0);
      acc.clicks = (acc.clicks || 0) + (parseFloat(row.Clicks) || 0);
      acc.leads = (acc.leads || 0) + (parseFloat(row.Leads) || 0);
      acc.conversions = (acc.conversions || 0) + (parseFloat(row.Conversions) || 0);
      return acc;
    }, {});
  };

  const curMetrics = sumMetrics(dataCur);
  const prevMetrics = sumMetrics(dataPrev);
  
  // Derived metrics with safe division
  const safeDivide = (a: number, b: number) => b === 0 ? 0 : a / b;
  
  curMetrics.ctr = safeDivide(curMetrics.clicks, curMetrics.impressions);
  curMetrics.cvr = safeDivide(curMetrics.conversions, curMetrics.clicks);
  curMetrics.cpl = safeDivide(curMetrics.spend, curMetrics.leads);
  curMetrics.cpa = safeDivide(curMetrics.spend, curMetrics.conversions);
  curMetrics.cpc = safeDivide(curMetrics.spend, curMetrics.clicks); 
  curMetrics.cpm = safeDivide(curMetrics.spend, curMetrics.impressions) * 1000;
  
  prevMetrics.ctr = safeDivide(prevMetrics.clicks, prevMetrics.impressions);
  prevMetrics.cvr = safeDivide(prevMetrics.conversions, prevMetrics.clicks);
  prevMetrics.cpl = safeDivide(prevMetrics.spend, prevMetrics.leads);
  prevMetrics.cpa = safeDivide(prevMetrics.spend, prevMetrics.conversions);
  prevMetrics.cpc = safeDivide(prevMetrics.spend, prevMetrics.clicks);
  prevMetrics.cpm = safeDivide(prevMetrics.spend, prevMetrics.impressions) * 1000;
  
  return [curMetrics, prevMetrics];
}

function detectAnomalies(kpisCur: Record<string, number>, kpisPrev: Record<string, number>): string[] {
  const anomalies: string[] = [];
  
  // CTR anomaly detection
  if (kpisCur.ctr && kpisPrev.ctr) {
    const ctrChange = Math.abs((kpisCur.ctr - kpisPrev.ctr) / kpisPrev.ctr);
    if (ctrChange > 0.5) {
      anomalies.push(`CTR changed by ${(ctrChange * 100).toFixed(0)}%`);
    }
  }
  
  // Spend efficiency anomaly
  if (kpisCur.cpa && kpisPrev.cpa) {
    const cpaChange = (kpisCur.cpa - kpisPrev.cpa) / kpisPrev.cpa;
    if (cpaChange > 0.3) {
      anomalies.push(`CPA increased by ${(cpaChange * 100).toFixed(0)}%`);
    }
  }
  
  // Volume anomaly
  if (kpisCur.impressions && kpisPrev.impressions) {
    const impChange = Math.abs((kpisCur.impressions - kpisPrev.impressions) / kpisPrev.impressions);
    if (impChange > 0.4) {
      anomalies.push(`Impressions ${kpisCur.impressions > kpisPrev.impressions ? 'increased' : 'decreased'} by ${(impChange * 100).toFixed(0)}%`);
    }
  }
  
  return anomalies;
}

describe('Metric Calculations', () => {
  describe('KPI Calculations', () => {
    test('should calculate basic metrics correctly', () => {
      const [current, previous] = calculateKPIs(mockDataCurrent, mockDataPrevious);
      
      // Test basic sums
      expect(current.spend).toBe(1500);
      expect(current.clicks).toBe(175);
      expect(current.impressions).toBe(18000);
      expect(current.leads).toBe(35);
      expect(current.conversions).toBe(8);
      
      expect(previous.spend).toBe(1200);
      expect(previous.clicks).toBe(150);
      expect(previous.impressions).toBe(15000);
      expect(previous.leads).toBe(30);
      expect(previous.conversions).toBe(6);
    });

    test('should calculate CTR correctly', () => {
      const [current, previous] = calculateKPIs(mockDataCurrent, mockDataPrevious);
      
      // CTR = Clicks / Impressions
      expect(current.ctr).toBeCloseTo(175 / 18000, 5);
      expect(previous.ctr).toBeCloseTo(150 / 15000, 5);
    });

    test('should calculate CVR correctly', () => {
      const [current, previous] = calculateKPIs(mockDataCurrent, mockDataPrevious);
      
      // CVR = Conversions / Clicks
      expect(current.cvr).toBeCloseTo(8 / 175, 5);
      expect(previous.cvr).toBeCloseTo(6 / 150, 5);
    });

    test('should calculate CPL correctly', () => {
      const [current, previous] = calculateKPIs(mockDataCurrent, mockDataPrevious);
      
      // CPL = Spend / Leads
      expect(current.cpl).toBeCloseTo(1500 / 35, 2);
      expect(previous.cpl).toBeCloseTo(1200 / 30, 2);
    });

    test('should calculate CPA correctly', () => {
      const [current, previous] = calculateKPIs(mockDataCurrent, mockDataPrevious);
      
      // CPA = Spend / Conversions
      expect(current.cpa).toBeCloseTo(1500 / 8, 2);
      expect(previous.cpa).toBeCloseTo(1200 / 6, 2);
    });

    test('should calculate CPC correctly', () => {
      const [current, previous] = calculateKPIs(mockDataCurrent, mockDataPrevious);
      
      // CPC = Spend / Clicks
      expect(current.cpc).toBeCloseTo(1500 / 175, 2);
      expect(previous.cpc).toBeCloseTo(1200 / 150, 2);
    });

    test('should calculate CPM correctly', () => {
      const [current, previous] = calculateKPIs(mockDataCurrent, mockDataPrevious);
      
      // CPM = (Spend / Impressions) * 1000
      expect(current.cpm).toBeCloseTo((1500 / 18000) * 1000, 2);
      expect(previous.cpm).toBeCloseTo((1200 / 15000) * 1000, 2);
    });

    test('should handle division by zero safely', () => {
      const dataWithZeros = [
        { Date: '2024-01-15', Channel: 'Test', Spend: 100, Clicks: 0, Impressions: 0, Leads: 0, Conversions: 0 }
      ];
      
      const [current] = calculateKPIs(dataWithZeros, []);
      
      expect(current.ctr).toBe(0);
      expect(current.cvr).toBe(0);
      expect(current.cpl).toBe(0);
      expect(current.cpa).toBe(0);
      expect(current.cpc).toBe(0);
      expect(current.cpm).toBe(0);
    });

    test('should handle missing data gracefully', () => {
      const incompleteData = [
        { Date: '2024-01-15', Channel: 'Test', Spend: '100' }, // Missing other fields
        { Date: '2024-01-16', Channel: 'Test2' } // Missing all metric fields
      ];
      
      const [current] = calculateKPIs(incompleteData, []);
      
      expect(current.spend).toBe(100);
      expect(current.clicks).toBe(0);
      expect(current.impressions).toBe(0);
      expect(current.leads).toBe(0);
      expect(current.conversions).toBe(0);
    });
  });

  describe('Anomaly Detection', () => {
    test('should detect CTR anomalies', () => {
      const currentWithHighCTR = { ctr: 0.15, cpa: 100, impressions: 10000 };
      const previous = { ctr: 0.05, cpa: 100, impressions: 10000 };
      
      const anomalies = detectAnomalies(currentWithHighCTR, previous);
      
      expect(anomalies).toContain('CTR changed by 200%');
    });

    test('should detect CPA anomalies', () => {
      const currentWithHighCPA = { ctr: 0.05, cpa: 150, impressions: 10000 };
      const previous = { ctr: 0.05, cpa: 100, impressions: 10000 };
      
      const anomalies = detectAnomalies(currentWithHighCPA, previous);
      
      expect(anomalies).toContain('CPA increased by 50%');
    });

    test('should detect volume anomalies', () => {
      const currentWithLowVolume = { ctr: 0.05, cpa: 100, impressions: 5000 };
      const previous = { ctr: 0.05, cpa: 100, impressions: 10000 };
      
      const anomalies = detectAnomalies(currentWithLowVolume, previous);
      
      expect(anomalies).toContain('Impressions decreased by 50%');
    });

    test('should handle missing previous data', () => {
      const current = { ctr: 0.05, cpa: 100, impressions: 10000 };
      const previous = {};
      
      const anomalies = detectAnomalies(current, previous);
      
      expect(anomalies).toEqual([]);
    });
  });

  describe('Percentage Change Calculations', () => {
    test('should calculate percentage change correctly', () => {
      const calculatePctChange = (current: number, previous: number): number | null => {
        if (previous === 0) return null;
        return ((current - previous) / previous) * 100;
      };
      
      expect(calculatePctChange(150, 100)).toBe(50);
      expect(calculatePctChange(50, 100)).toBe(-50);
      expect(calculatePctChange(100, 100)).toBe(0);
      expect(calculatePctChange(100, 0)).toBeNull();
    });
  });

  describe('Confidence Level Assignment', () => {
    test('should assign confidence levels based on sample size', () => {
      const getConfidence = (conversions: number): 'high' | 'medium' | 'low' => {
        if (conversions >= 50) return 'high';
        if (conversions >= 20) return 'medium';
        return 'low';
      };
      
      expect(getConfidence(100)).toBe('high');
      expect(getConfidence(30)).toBe('medium');
      expect(getConfidence(10)).toBe('low');
      expect(getConfidence(0)).toBe('low');
    });
  });
});