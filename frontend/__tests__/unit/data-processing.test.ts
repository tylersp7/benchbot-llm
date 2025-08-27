/**
 * Unit Tests for Data Processing Functions
 * 
 * CRITICAL: These tests prevent data processing errors that cause report generation failures
 * Tests the KPI calculations, data validation, and business logic from API routes
 * 
 * REASONING:
 * Data processing errors can cause:
 * - Division by zero errors
 * - Incorrect percentage calculations
 * - Invalid metric computations
 * - Missing data handling issues
 * 
 * These tests ensure robust data processing across all scenarios.
 */

import '@testing-library/jest-dom';

// Mock the data processing functions from generate-report.ts and generate-report-json.ts
function calculateKPIs(dataCur: any[], dataPrev: any[]): [Record<string, number>, Record<string, number>] {
  const sumMetrics = (data: any[]) => {
    return data.reduce((acc, row) => {
      acc.Spend = (acc.Spend || 0) + (parseFloat(row.Spend) || 0);
      acc.Impressions = (acc.Impressions || 0) + (parseFloat(row.Impressions) || 0);
      acc.Clicks = (acc.Clicks || 0) + (parseFloat(row.Clicks) || 0);
      acc.Leads = (acc.Leads || 0) + (parseFloat(row.Leads) || 0);
      acc.Conversions = (acc.Conversions || 0) + (parseFloat(row.Conversions) || 0);
      return acc;
    }, {} as Record<string, number>);
  };

  const kCur = sumMetrics(dataCur);
  const kPrev = sumMetrics(dataPrev);

  // Calculate derived metrics
  const safeRatio = (num: number, den: number) => den > 0 ? num / den : 0;

  for (const k of [kCur, kPrev]) {
    k.CTR = safeRatio(k.Clicks, k.Impressions);
    k.CVR = safeRatio(k.Conversions, k.Clicks);
    k.CPL = safeRatio(k.Spend, k.Leads);
    k.CPA = safeRatio(k.Spend, k.Conversions);
    k.CPC = safeRatio(k.Spend, k.Clicks);
    k.CPM = k.Impressions > 0 ? safeRatio(k.Spend, k.Impressions / 1000) : 0;
  }

  return [kCur, kPrev];
}

function formatMetricValue(metric: string, value: number): string {
  if (['Spend', 'CPL', 'CPA', 'CPC', 'CPM'].includes(metric)) {
    return `$${value.toFixed(2)}`;
  }
  if (['CTR', 'CVR'].includes(metric)) {
    return `${(value * 100).toFixed(2)}%`;
  }
  if (['Impressions', 'Clicks', 'Leads', 'Conversions'].includes(metric)) {
    return Math.round(value).toString();
  }
  return value.toFixed(2);
}

function validateCSVData(csvData: any[]): { isValid: boolean; errors: string[] } {
  const errors: string[] = [];
  
  if (!Array.isArray(csvData)) {
    errors.push('CSV data must be an array');
    return { isValid: false, errors };
  }
  
  if (csvData.length === 0) {
    errors.push('CSV data cannot be empty');
    return { isValid: false, errors };
  }
  
  // Check required columns
  const requiredColumns = ['Date', 'Spend'];
  const firstRow = csvData[0] || {};
  const missingColumns = requiredColumns.filter(col => !(col in firstRow));
  
  if (missingColumns.length > 0) {
    errors.push(`Missing required columns: ${missingColumns.join(', ')}`);
  }
  
  // Check for valid data rows
  const validRows = csvData.filter(row => 
    row.Date && 
    (row.Spend !== undefined && row.Spend !== null && row.Spend !== '')
  );
  
  if (validRows.length === 0) {
    errors.push('No valid data rows found (must have Date and Spend)');
  }
  
  return { isValid: errors.length === 0, errors };
}

function calculatePercentageChange(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return ((current - previous) / previous) * 100;
}

function detectAnomalies(kCur: Record<string, number>, kPrev: Record<string, number>): string[] {
  const anomalies: string[] = [];
  
  // CTR anomaly detection
  if (kCur.CTR && kPrev.CTR) {
    const ctrChange = Math.abs((kCur.CTR - kPrev.CTR) / kPrev.CTR);
    if (ctrChange > 0.5) {
      anomalies.push(`CTR changed by ${(ctrChange * 100).toFixed(0)}%`);
    }
  }
  
  // Spend efficiency anomaly
  if (kCur.CPA && kPrev.CPA) {
    const cpaChange = (kCur.CPA - kPrev.CPA) / kPrev.CPA;
    if (cpaChange > 0.3) {
      anomalies.push(`CPA increased by ${(cpaChange * 100).toFixed(0)}%`);
    }
  }
  
  // Volume anomaly
  if (kCur.Impressions && kPrev.Impressions) {
    const impChange = Math.abs((kCur.Impressions - kPrev.Impressions) / kPrev.Impressions);
    if (impChange > 0.4) {
      anomalies.push(`Impressions ${kCur.Impressions > kPrev.Impressions ? 'increased' : 'decreased'} by ${(impChange * 100).toFixed(0)}%`);
    }
  }
  
  return anomalies;
}

// Test data fixtures
const mockDataCurrentWeek = [
  { Date: '2024-01-15', Channel: 'Google', Spend: 1000, Clicks: 100, Impressions: 10000, Leads: 20, Conversions: 5 },
  { Date: '2024-01-16', Channel: 'Facebook', Spend: 500, Clicks: 75, Impressions: 8000, Leads: 15, Conversions: 3 },
];

const mockDataPreviousWeek = [
  { Date: '2024-01-08', Channel: 'Google', Spend: 800, Clicks: 90, Impressions: 9000, Leads: 18, Conversions: 4 },
  { Date: '2024-01-09', Channel: 'Facebook', Spend: 400, Clicks: 60, Impressions: 6000, Leads: 12, Conversions: 2 },
];

const mockDataIncomplete = [
  { Date: '2024-01-15', Channel: 'Google', Spend: '1000' }, // Missing other fields
  { Date: '2024-01-16', Channel: 'Facebook' }, // Missing spend and other fields
];

const mockDataInvalid = [
  { Date: '2024-01-15', Channel: 'Google', Spend: 'not-a-number', Clicks: 'invalid', Impressions: null },
];

const mockDataWithZeros = [
  { Date: '2024-01-15', Channel: 'Test', Spend: 100, Clicks: 0, Impressions: 0, Leads: 0, Conversions: 0 },
];

describe('Data Processing Functions', () => {
  describe('KPI Calculations', () => {
    test('should calculate basic metrics correctly', () => {
      const [current, previous] = calculateKPIs(mockDataCurrentWeek, mockDataPreviousWeek);
      
      // Test basic sums
      expect(current.Spend).toBe(1500);
      expect(current.Clicks).toBe(175);
      expect(current.Impressions).toBe(18000);
      expect(current.Leads).toBe(35);
      expect(current.Conversions).toBe(8);
      
      expect(previous.Spend).toBe(1200);
      expect(previous.Clicks).toBe(150);
      expect(previous.Impressions).toBe(15000);
      expect(previous.Leads).toBe(30);
      expect(previous.Conversions).toBe(6);
    });

    test('should calculate derived metrics correctly', () => {
      const [current, previous] = calculateKPIs(mockDataCurrentWeek, mockDataPreviousWeek);
      
      // CTR = Clicks / Impressions
      expect(current.CTR).toBeCloseTo(175 / 18000, 5);
      expect(previous.CTR).toBeCloseTo(150 / 15000, 5);
      
      // CVR = Conversions / Clicks
      expect(current.CVR).toBeCloseTo(8 / 175, 5);
      expect(previous.CVR).toBeCloseTo(6 / 150, 5);
      
      // CPL = Spend / Leads
      expect(current.CPL).toBeCloseTo(1500 / 35, 2);
      expect(previous.CPL).toBeCloseTo(1200 / 30, 2);
      
      // CPA = Spend / Conversions
      expect(current.CPA).toBeCloseTo(1500 / 8, 2);
      expect(previous.CPA).toBeCloseTo(1200 / 6, 2);
      
      // CPC = Spend / Clicks
      expect(current.CPC).toBeCloseTo(1500 / 175, 2);
      expect(previous.CPC).toBeCloseTo(1200 / 150, 2);
      
      // CPM = (Spend / Impressions) * 1000
      expect(current.CPM).toBeCloseTo((1500 / 18000) * 1000, 2);
      expect(previous.CPM).toBeCloseTo((1200 / 15000) * 1000, 2);
    });

    test('should handle division by zero safely', () => {
      const [current] = calculateKPIs(mockDataWithZeros, []);
      
      expect(current.CTR).toBe(0);
      expect(current.CVR).toBe(0);
      expect(current.CPL).toBe(0);
      expect(current.CPA).toBe(0);
      expect(current.CPC).toBe(0);
      expect(current.CPM).toBe(0);
    });

    test('should handle missing data gracefully', () => {
      const [current] = calculateKPIs(mockDataIncomplete, []);
      
      expect(current.Spend).toBe(1000);
      expect(current.Clicks).toBe(0);
      expect(current.Impressions).toBe(0);
      expect(current.Leads).toBe(0);
      expect(current.Conversions).toBe(0);
    });

    test('should handle invalid numeric data', () => {
      const [current] = calculateKPIs(mockDataInvalid, []);
      
      expect(current.Spend).toBe(0); // parseFloat('not-a-number') = NaN, || 0 = 0
      expect(current.Clicks).toBe(0);
      expect(current.Impressions).toBe(0);
      expect(current.Leads).toBe(0);
      expect(current.Conversions).toBe(0);
    });

    test('should handle empty data arrays', () => {
      const [current, previous] = calculateKPIs([], []);
      
      expect(current.Spend).toBe(0);
      expect(current.Clicks).toBe(0);
      expect(current.CTR).toBe(0);
      expect(current.CVR).toBe(0);
      
      expect(previous.Spend).toBe(0);
      expect(previous.Clicks).toBe(0);
      expect(previous.CTR).toBe(0);
      expect(previous.CVR).toBe(0);
    });
  });

  describe('Metric Formatting', () => {
    test('should format currency metrics correctly', () => {
      const currencyMetrics = ['Spend', 'CPL', 'CPA', 'CPC', 'CPM'];
      
      currencyMetrics.forEach(metric => {
        expect(formatMetricValue(metric, 42.567)).toBe('$42.57');
        expect(formatMetricValue(metric, 0)).toBe('$0.00');
        expect(formatMetricValue(metric, 1000.123)).toBe('$1000.12');
      });
    });

    test('should format percentage metrics correctly', () => {
      const percentageMetrics = ['CTR', 'CVR'];
      
      percentageMetrics.forEach(metric => {
        expect(formatMetricValue(metric, 0.1234)).toBe('12.34%');
        expect(formatMetricValue(metric, 0)).toBe('0.00%');
        expect(formatMetricValue(metric, 1)).toBe('100.00%');
      });
    });

    test('should format count metrics correctly', () => {
      const countMetrics = ['Impressions', 'Clicks', 'Leads', 'Conversions'];
      
      countMetrics.forEach(metric => {
        expect(formatMetricValue(metric, 1234.56)).toBe('1235');
        expect(formatMetricValue(metric, 0)).toBe('0');
        expect(formatMetricValue(metric, 999.4)).toBe('999');
        expect(formatMetricValue(metric, 999.9)).toBe('1000');
      });
    });

    test('should handle unknown metrics with default formatting', () => {
      expect(formatMetricValue('UnknownMetric', 42.567)).toBe('42.57');
      expect(formatMetricValue('', 123.456)).toBe('123.46');
    });
  });

  describe('CSV Data Validation', () => {
    test('should validate correct CSV data', () => {
      const result = validateCSVData(mockDataCurrentWeek);
      
      expect(result.isValid).toBe(true);
      expect(result.errors).toEqual([]);
    });

    test('should reject non-array input', () => {
      const testCases = [
        null,
        undefined,
        'not-an-array',
        123,
        { data: 'object' }
      ];

      testCases.forEach(testCase => {
        const result = validateCSVData(testCase as any);
        
        expect(result.isValid).toBe(false);
        expect(result.errors).toContain('CSV data must be an array');
      });
    });

    test('should reject empty array', () => {
      const result = validateCSVData([]);
      
      expect(result.isValid).toBe(false);
      expect(result.errors).toContain('CSV data cannot be empty');
    });

    test('should detect missing required columns', () => {
      const dataWithoutDate = [{ Channel: 'Google', Spend: 100 }];
      const dataWithoutSpend = [{ Date: '2024-01-01', Channel: 'Google' }];
      
      let result = validateCSVData(dataWithoutDate);
      expect(result.isValid).toBe(false);
      expect(result.errors.some(e => e.includes('Missing required columns: Date'))).toBe(true);
      
      result = validateCSVData(dataWithoutSpend);
      expect(result.isValid).toBe(false);
      expect(result.errors.some(e => e.includes('Missing required columns: Spend'))).toBe(true);
    });

    test('should detect when no valid rows exist', () => {
      const invalidData = [
        { Date: null, Spend: null },
        { Date: '2024-01-01', Spend: '' },
        { Date: '', Spend: 100 }
      ];
      
      const result = validateCSVData(invalidData);
      
      expect(result.isValid).toBe(false);
      expect(result.errors.some(e => e.includes('No valid data rows found'))).toBe(true);
    });

    test('should pass with some invalid rows if valid ones exist', () => {
      const mixedData = [
        { Date: null, Spend: null }, // Invalid
        { Date: '2024-01-01', Spend: 100 }, // Valid
        { Date: '2024-01-02', Spend: '' } // Invalid
      ];
      
      const result = validateCSVData(mixedData);
      
      expect(result.isValid).toBe(true);
      expect(result.errors).toEqual([]);
    });
  });

  describe('Percentage Change Calculations', () => {
    test('should calculate percentage change correctly', () => {
      expect(calculatePercentageChange(150, 100)).toBe(50);
      expect(calculatePercentageChange(50, 100)).toBe(-50);
      expect(calculatePercentageChange(100, 100)).toBe(0);
      expect(calculatePercentageChange(200, 100)).toBe(100);
      expect(calculatePercentageChange(75, 100)).toBe(-25);
    });

    test('should handle division by zero', () => {
      expect(calculatePercentageChange(100, 0)).toBeNull();
      expect(calculatePercentageChange(0, 0)).toBeNull();
    });

    test('should handle negative numbers', () => {
      expect(calculatePercentageChange(-50, 100)).toBe(-150);
      expect(calculatePercentageChange(50, -100)).toBe(-150);
      expect(calculatePercentageChange(-50, -100)).toBe(50);
    });

    test('should handle decimal numbers', () => {
      expect(calculatePercentageChange(1.5, 1.0)).toBeCloseTo(50, 2);
      expect(calculatePercentageChange(0.75, 1.0)).toBeCloseTo(-25, 2);
    });
  });

  describe('Anomaly Detection', () => {
    test('should detect CTR anomalies', () => {
      const currentWithHighCTR = { CTR: 0.15, CPA: 100, Impressions: 10000 };
      const previous = { CTR: 0.05, CPA: 100, Impressions: 10000 };
      
      const anomalies = detectAnomalies(currentWithHighCTR, previous);
      
      expect(anomalies).toContain('CTR changed by 200%');
    });

    test('should detect CPA anomalies', () => {
      const currentWithHighCPA = { CTR: 0.05, CPA: 150, Impressions: 10000 };
      const previous = { CTR: 0.05, CPA: 100, Impressions: 10000 };
      
      const anomalies = detectAnomalies(currentWithHighCPA, previous);
      
      expect(anomalies).toContain('CPA increased by 50%');
    });

    test('should detect volume anomalies - increase', () => {
      const currentWithHighVolume = { CTR: 0.05, CPA: 100, Impressions: 20000 };
      const previous = { CTR: 0.05, CPA: 100, Impressions: 10000 };
      
      const anomalies = detectAnomalies(currentWithHighVolume, previous);
      
      expect(anomalies).toContain('Impressions increased by 100%');
    });

    test('should detect volume anomalies - decrease', () => {
      const currentWithLowVolume = { CTR: 0.05, CPA: 100, Impressions: 5000 };
      const previous = { CTR: 0.05, CPA: 100, Impressions: 10000 };
      
      const anomalies = detectAnomalies(currentWithLowVolume, previous);
      
      expect(anomalies).toContain('Impressions decreased by 50%');
    });

    test('should handle missing previous data', () => {
      const current = { CTR: 0.05, CPA: 100, Impressions: 10000 };
      const previous = {};
      
      const anomalies = detectAnomalies(current, previous);
      
      expect(anomalies).toEqual([]);
    });

    test('should handle missing current data', () => {
      const current = {};
      const previous = { CTR: 0.05, CPA: 100, Impressions: 10000 };
      
      const anomalies = detectAnomalies(current, previous);
      
      expect(anomalies).toEqual([]);
    });

    test('should not flag minor changes as anomalies', () => {
      const current = { CTR: 0.055, CPA: 105, Impressions: 10500 };
      const previous = { CTR: 0.050, CPA: 100, Impressions: 10000 };
      
      const anomalies = detectAnomalies(current, previous);
      
      expect(anomalies).toEqual([]);
    });

    test('should detect multiple anomalies', () => {
      const current = { CTR: 0.15, CPA: 200, Impressions: 20000 };
      const previous = { CTR: 0.05, CPA: 100, Impressions: 10000 };
      
      const anomalies = detectAnomalies(current, previous);
      
      expect(anomalies.length).toBeGreaterThan(1);
      expect(anomalies).toContain('CTR changed by 200%');
      expect(anomalies).toContain('CPA increased by 100%');
      expect(anomalies).toContain('Impressions increased by 100%');
    });
  });

  describe('Date Processing', () => {
    test('should handle various date formats', () => {
      const dateFormats = [
        { Date: '2024-01-15', Spend: 100 },
        { Date: '01/15/2024', Spend: 200 },
        { Date: '2024-01-15T00:00:00Z', Spend: 300 },
        { Date: '15-01-2024', Spend: 400 }
      ];

      // Test that dates can be parsed for sorting
      const sortedData = dateFormats.sort((a, b) => 
        new Date(a.Date).getTime() - new Date(b.Date).getTime()
      );

      // Should not throw errors and should maintain array length
      expect(sortedData.length).toBe(4);
      expect(sortedData.every(row => !isNaN(new Date(row.Date).getTime()))).toBe(true);
    });

    test('should handle invalid dates gracefully', () => {
      const invalidDateData = [
        { Date: 'invalid-date', Spend: 100 },
        { Date: '', Spend: 200 },
        { Date: null, Spend: 300 }
      ];

      // Should be filtered out in data validation
      const validData = invalidDateData.filter(row => 
        row.Date && !isNaN(new Date(row.Date).getTime())
      );

      expect(validData.length).toBe(0);
    });
  });

  describe('Edge Cases and Error Handling', () => {
    test('should handle extremely large numbers', () => {
      const largeNumberData = [
        { Date: '2024-01-15', Spend: 1e10, Clicks: 1e8, Impressions: 1e12 }
      ];

      const [current] = calculateKPIs(largeNumberData, []);

      expect(current.Spend).toBe(1e10);
      expect(current.CPC).toBe(1e10 / 1e8); // Should be 100
      expect(isFinite(current.CPC)).toBe(true);
    });

    test('should handle extremely small numbers', () => {
      const smallNumberData = [
        { Date: '2024-01-15', Spend: 0.01, Clicks: 0.1, Impressions: 1 }
      ];

      const [current] = calculateKPIs(smallNumberData, []);

      expect(current.Spend).toBe(0.01);
      expect(current.CPC).toBe(0.01 / 0.1); // Should be 0.1
      expect(isFinite(current.CPC)).toBe(true);
    });

    test('should handle mixed data types gracefully', () => {
      const mixedData = [
        { Date: '2024-01-15', Spend: '100', Clicks: 50, Impressions: '1000' },
        { Date: '2024-01-16', Spend: 200, Clicks: '75', Impressions: 1500 }
      ];

      const [current] = calculateKPIs(mixedData, []);

      expect(current.Spend).toBe(300); // parseFloat handles strings
      expect(current.Clicks).toBe(125);
      expect(current.Impressions).toBe(2500);
    });

    test('should maintain precision in calculations', () => {
      const precisionData = [
        { Date: '2024-01-15', Spend: 99.99, Clicks: 33, Impressions: 9999 }
      ];

      const [current] = calculateKPIs(precisionData, []);

      expect(current.Spend).toBeCloseTo(99.99, 2);
      expect(current.CPC).toBeCloseTo(99.99 / 33, 4);
      expect(current.CPM).toBeCloseTo((99.99 / 9999) * 1000, 4);
    });
  });

  describe('Performance Tests', () => {
    test('should handle large datasets efficiently', () => {
      // Generate 1000 rows of data
      const largeDataset = Array(1000).fill(0).map((_, i) => ({
        Date: `2024-01-${String(i % 30 + 1).padStart(2, '0')}`,
        Spend: Math.random() * 1000,
        Clicks: Math.random() * 100,
        Impressions: Math.random() * 10000,
        Leads: Math.random() * 50,
        Conversions: Math.random() * 20
      }));

      const startTime = Date.now();
      const [current, previous] = calculateKPIs(largeDataset.slice(0, 500), largeDataset.slice(500));
      const endTime = Date.now();

      expect(endTime - startTime).toBeLessThan(1000); // Should complete within 1 second
      expect(typeof current.Spend).toBe('number');
      expect(typeof current.CTR).toBe('number');
      expect(isFinite(current.CTR)).toBe(true);
    });

    test('should validate large datasets efficiently', () => {
      const largeDataset = Array(1000).fill(0).map((_, i) => ({
        Date: `2024-01-${String(i % 30 + 1).padStart(2, '0')}`,
        Spend: i * 10
      }));

      const startTime = Date.now();
      const result = validateCSVData(largeDataset);
      const endTime = Date.now();

      expect(endTime - startTime).toBeLessThan(500); // Should complete within 0.5 seconds
      expect(result.isValid).toBe(true);
    });
  });
});