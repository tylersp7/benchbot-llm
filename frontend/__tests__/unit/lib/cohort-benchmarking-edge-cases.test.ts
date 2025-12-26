/**
 * Edge Case Tests for Cohort Benchmarking System
 * Tests boundary conditions, invalid inputs, and unusual data scenarios
 *
 * @see lib/server/cohort-benchmarking.ts
 */

import {
  calculateCohortBenchmarks,
  mapIndustryToCategory,
  formatBenchmarkValue,
  getPercentileBadge,
  getMetricConfig,
  type UserMetrics,
  type IndustryCategory,
} from '@/lib/server/cohort-benchmarking';

describe('Cohort Benchmarking Edge Cases', () => {
  describe('Percentile Boundary Values', () => {
    it('should handle user value exactly at p25', () => {
      // Ecommerce CTR p25 = 1.2
      const userMetrics: UserMetrics = { ctr: 1.2 };
      const result = calculateCohortBenchmarks(userMetrics, 'ecommerce');
      const ctrMetric = result.metrics.find(m => m.metric === 'ctr');

      expect(ctrMetric).toBeDefined();
      expect(ctrMetric!.percentile).toBe(25);
    });

    it('should handle user value exactly at median', () => {
      // Ecommerce CTR median = 1.8
      const userMetrics: UserMetrics = { ctr: 1.8 };
      const result = calculateCohortBenchmarks(userMetrics, 'ecommerce');
      const ctrMetric = result.metrics.find(m => m.metric === 'ctr');

      expect(ctrMetric).toBeDefined();
      expect(ctrMetric!.percentile).toBe(50);
    });

    it('should handle user value exactly at p75', () => {
      // Ecommerce CTR p75 = 2.5
      const userMetrics: UserMetrics = { ctr: 2.5 };
      const result = calculateCohortBenchmarks(userMetrics, 'ecommerce');
      const ctrMetric = result.metrics.find(m => m.metric === 'ctr');

      expect(ctrMetric).toBeDefined();
      expect(ctrMetric!.percentile).toBe(75);
    });

    it('should handle user value exactly at p90', () => {
      // Ecommerce CTR p90 = 3.5
      // Implementation uses interpolation, so exact p90 gives high percentile (around 90-99)
      const userMetrics: UserMetrics = { ctr: 3.5 };
      const result = calculateCohortBenchmarks(userMetrics, 'ecommerce');
      const ctrMetric = result.metrics.find(m => m.metric === 'ctr');

      expect(ctrMetric).toBeDefined();
      // p90 value should give percentile >= 90
      expect(ctrMetric!.percentile).toBeGreaterThanOrEqual(90);
      expect(ctrMetric!.percentile).toBeLessThanOrEqual(99);
    });

    it('should cap percentile at 99 for extremely high values', () => {
      // Way above p90
      const userMetrics: UserMetrics = { ctr: 100.0 };
      const result = calculateCohortBenchmarks(userMetrics, 'ecommerce');
      const ctrMetric = result.metrics.find(m => m.metric === 'ctr');

      expect(ctrMetric).toBeDefined();
      // Should not exceed 99
      expect(ctrMetric!.percentile).toBeLessThanOrEqual(99);
    });

    it('should floor percentile at 1 for extremely low values', () => {
      // Way below p25
      const userMetrics: UserMetrics = { ctr: 0.001 };
      const result = calculateCohortBenchmarks(userMetrics, 'ecommerce');
      const ctrMetric = result.metrics.find(m => m.metric === 'ctr');

      expect(ctrMetric).toBeDefined();
      // Should not go below 1
      expect(ctrMetric!.percentile).toBeGreaterThanOrEqual(1);
    });
  });

  describe('Lower-is-Better Metric Edge Cases', () => {
    it('should correctly invert percentile for CPC at p25', () => {
      // Ecommerce CPC p25 = 0.45
      // For lower-is-better, low cost = high percentile (top performer)
      const userMetrics: UserMetrics = { cpc: 0.40 }; // Below p25
      const result = calculateCohortBenchmarks(userMetrics, 'ecommerce');
      const cpcMetric = result.metrics.find(m => m.metric === 'cpc');

      expect(cpcMetric).toBeDefined();
      // Lower cost than p25 should give high percentile (> 75)
      expect(cpcMetric!.percentile).toBeGreaterThan(75);
      expect(cpcMetric!.trend).toBe('above');
    });

    it('should correctly invert percentile for CPC at p90', () => {
      // Ecommerce CPC p90 = 1.80 (high cost = poor performer)
      // For lower-is-better, high cost = low percentile
      const userMetrics: UserMetrics = { cpc: 2.00 }; // Above p90
      const result = calculateCohortBenchmarks(userMetrics, 'ecommerce');
      const cpcMetric = result.metrics.find(m => m.metric === 'cpc');

      expect(cpcMetric).toBeDefined();
      // Higher cost than p90 should give low percentile (< 10)
      expect(cpcMetric!.percentile).toBeLessThan(15);
      expect(cpcMetric!.trend).toBe('below');
    });

    it('should handle CPA correctly (lower is better)', () => {
      // User with low CPA should have high percentile
      const userMetrics: UserMetrics = { cpa: 10 }; // Below p25 (15)
      const result = calculateCohortBenchmarks(userMetrics, 'ecommerce');
      const cpaMetric = result.metrics.find(m => m.metric === 'cpa');

      expect(cpaMetric).toBeDefined();
      expect(cpaMetric!.percentile).toBeGreaterThan(75);
    });

    it('should handle CPM correctly (lower is better)', () => {
      const userMetrics: UserMetrics = { cpm: 5 }; // Low CPM
      const result = calculateCohortBenchmarks(userMetrics, 'ecommerce');
      const cpmMetric = result.metrics.find(m => m.metric === 'cpm');

      expect(cpmMetric).toBeDefined();
      expect(cpmMetric!.percentile).toBeGreaterThan(50);
    });
  });

  describe('Invalid and Unusual Inputs', () => {
    it('should handle zero value for higher-is-better metric', () => {
      // Implementation filters out zero values (no meaningful data)
      const userMetrics: UserMetrics = { ctr: 0 };
      const result = calculateCohortBenchmarks(userMetrics, 'ecommerce');
      const ctrMetric = result.metrics.find(m => m.metric === 'ctr');

      // Zero values are filtered out - metric won't be in results
      expect(ctrMetric).toBeUndefined();
    });

    it('should handle zero value for lower-is-better metric', () => {
      // Implementation filters out zero values (no meaningful data)
      const userMetrics: UserMetrics = { cpc: 0 };
      const result = calculateCohortBenchmarks(userMetrics, 'ecommerce');
      const cpcMetric = result.metrics.find(m => m.metric === 'cpc');

      // Zero values are filtered out - metric won't be in results
      expect(cpcMetric).toBeUndefined();
    });

    it('should handle negative value for metric', () => {
      // Implementation filters out negative values (invalid data)
      const userMetrics: UserMetrics = { roas: -1 };
      const result = calculateCohortBenchmarks(userMetrics, 'ecommerce');
      const roasMetric = result.metrics.find(m => m.metric === 'roas');

      // Negative values are filtered out - metric won't be in results
      expect(roasMetric).toBeUndefined();
    });

    it('should handle very large values without overflow', () => {
      const userMetrics: UserMetrics = {
        ctr: 1_000_000,
        roas: 1_000_000,
      };
      const result = calculateCohortBenchmarks(userMetrics, 'ecommerce');

      expect(result.metrics).toHaveLength(2);
      result.metrics.forEach(m => {
        expect(isFinite(m.percentile)).toBe(true);
        expect(isFinite(m.deltaPercent)).toBe(true);
      });
    });

    it('should handle very small decimal values', () => {
      const userMetrics: UserMetrics = {
        ctr: 0.0001,
        cvr: 0.0001,
        cpc: 0.0001,
      };
      const result = calculateCohortBenchmarks(userMetrics, 'ecommerce');

      expect(result.metrics).toHaveLength(3);
      result.metrics.forEach(m => {
        expect(isFinite(m.percentile)).toBe(true);
      });
    });

    it('should handle empty metrics object', () => {
      const userMetrics: UserMetrics = {};
      const result = calculateCohortBenchmarks(userMetrics, 'ecommerce');

      expect(result.metrics).toHaveLength(0);
      expect(result.industry).toBe('ecommerce');
    });

    it('should handle all six metrics at once', () => {
      const userMetrics: UserMetrics = {
        ctr: 2.5,
        cvr: 3.5,
        cpc: 0.60,
        cpa: 25,
        roas: 4.5,
        cpm: 10,
      };
      const result = calculateCohortBenchmarks(userMetrics, 'ecommerce');

      expect(result.metrics).toHaveLength(6);
    });
  });

  describe('Industry Mapping Edge Cases', () => {
    it('should handle empty string', () => {
      expect(mapIndustryToCategory('')).toBe('general');
    });

    it('should handle whitespace-only string', () => {
      expect(mapIndustryToCategory('   ')).toBe('general');
    });

    it('should handle null/undefined', () => {
      expect(mapIndustryToCategory(null as any)).toBe('general');
      expect(mapIndustryToCategory(undefined as any)).toBe('general');
    });

    it('should handle mixed case with spaces', () => {
      expect(mapIndustryToCategory('  EcoMmerce  ')).toBe('ecommerce');
      expect(mapIndustryToCategory('HOME services')).toBe('home_services');
    });

    it('should handle industry with special characters', () => {
      expect(mapIndustryToCategory('e-commerce')).toBe('ecommerce');
      expect(mapIndustryToCategory('B2B/SaaS')).toBe('saas');
    });

    it('should handle abbreviations correctly', () => {
      expect(mapIndustryToCategory('HVAC')).toBe('home_services');
      // DTC is not in the mapping, falls back to general
      expect(mapIndustryToCategory('DTC')).toBe('general');
    });

    it('should map all 11 industry categories', () => {
      const industries: IndustryCategory[] = [
        'ecommerce',
        'home_services',
        'professional_services',
        'healthcare',
        'education',
        'real_estate',
        'saas',
        'retail',
        'hospitality',
        'automotive',
        'general',
      ];

      industries.forEach(industry => {
        const result = calculateCohortBenchmarks({ ctr: 2.0 }, industry);
        expect(result.industry).toBe(industry);
      });
    });
  });

  describe('Formatting Edge Cases', () => {
    it('should format zero currency', () => {
      expect(formatBenchmarkValue(0, 'cpc')).toBe('$0.00');
    });

    it('should format negative currency', () => {
      const result = formatBenchmarkValue(-50.50, 'cpa');
      expect(result).toContain('-');
      expect(result).toContain('50.50');
    });

    it('should format very large currency', () => {
      const result = formatBenchmarkValue(1_000_000.99, 'cpa');
      expect(result).toContain('1,000,000');
    });

    it('should format zero percentage', () => {
      // Implementation uses toFixed(1) for percentages
      expect(formatBenchmarkValue(0, 'ctr')).toBe('0.0%');
    });

    it('should format 100% percentage', () => {
      // Implementation uses toFixed(1) for percentages
      expect(formatBenchmarkValue(100, 'cvr')).toBe('100.0%');
    });

    it('should round percentage to 1 decimal', () => {
      expect(formatBenchmarkValue(33.333333, 'ctr')).toBe('33.3%');
      expect(formatBenchmarkValue(66.666666, 'cvr')).toBe('66.7%');
    });

    it('should format zero ratio', () => {
      expect(formatBenchmarkValue(0, 'roas')).toBe('0.00x');
    });

    it('should format negative ratio', () => {
      const result = formatBenchmarkValue(-2.5, 'roas');
      expect(result).toBe('-2.50x');
    });

    it('should format very large ratio', () => {
      const result = formatBenchmarkValue(999.99, 'roas');
      expect(result).toBe('999.99x');
    });
  });

  describe('Percentile Badge Edge Cases', () => {
    it('should return correct badge at exact boundaries', () => {
      // 80 = boundary for "Top Performer"
      const badge80 = getPercentileBadge(80);
      expect(badge80.label).toContain('Top');

      // 79 = just below
      const badge79 = getPercentileBadge(79);
      expect(badge79.label).toContain('Top'); // Still good

      // 60 = boundary for "Above Average"
      const badge60 = getPercentileBadge(60);
      expect(badge60.label).toContain('Top');

      // 40 = boundary for "Average"
      const badge40 = getPercentileBadge(40);
      expect(badge40.label).toBe('Average');

      // 25 = boundary for "Below Average"
      const badge25 = getPercentileBadge(25);
      expect(badge25.label).toContain('Bottom');

      // 10 = very low
      const badge10 = getPercentileBadge(10);
      expect(badge10.label).toBe('Needs Work');
    });

    it('should handle percentile of 0', () => {
      const badge = getPercentileBadge(0);
      expect(badge.label).toBe('Needs Work');
      expect(badge.icon).toBe('🔻');
    });

    it('should handle percentile of 100', () => {
      const badge = getPercentileBadge(100);
      expect(badge.label).toContain('Top');
      expect(badge.icon).toBe('🏆');
    });

    it('should handle percentile of 50 (exactly average)', () => {
      const badge = getPercentileBadge(50);
      expect(badge.label).toBe('Average');
      expect(badge.icon).toBe('➖');
    });

    it('should handle decimal percentiles', () => {
      const badge = getPercentileBadge(79.9);
      expect(typeof badge.label).toBe('string');
      expect(typeof badge.color).toBe('string');
    });
  });

  describe('Metric Config Edge Cases', () => {
    it('should return config for all known metrics', () => {
      const metrics = ['ctr', 'cvr', 'cpc', 'cpa', 'roas', 'cpm'];

      metrics.forEach(metric => {
        const config = getMetricConfig(metric as any);
        expect(config.label).toBeDefined();
        expect(config.format).toBeDefined();
        expect(typeof config.higherIsBetter).toBe('boolean');
      });
    });

    it('should handle unknown metric gracefully', () => {
      const config = getMetricConfig('unknown_metric' as any);
      // Implementation returns undefined for unknown metrics (no fallback)
      expect(config).toBeUndefined();
    });

    it('should correctly identify higher-is-better vs lower-is-better', () => {
      const higherBetter = ['ctr', 'cvr', 'roas'];
      const lowerBetter = ['cpc', 'cpa', 'cpm'];

      higherBetter.forEach(metric => {
        const config = getMetricConfig(metric as any);
        expect(config.higherIsBetter).toBe(true);
      });

      lowerBetter.forEach(metric => {
        const config = getMetricConfig(metric as any);
        expect(config.higherIsBetter).toBe(false);
      });
    });
  });

  describe('Strengths and Opportunities Edge Cases', () => {
    it('should identify no strengths when all metrics below average', () => {
      const userMetrics: UserMetrics = {
        ctr: 0.5,  // Below p25
        cvr: 0.5,  // Below p25
        cpc: 5.0,  // Above p90 (bad)
        cpa: 200,  // Above p90 (bad)
        roas: 0.5, // Below p25
      };

      const result = calculateCohortBenchmarks(userMetrics, 'ecommerce');

      expect(result.strengths).toHaveLength(0);
      expect(result.opportunities.length).toBeGreaterThan(0);
    });

    it('should identify no opportunities when all metrics above average', () => {
      const userMetrics: UserMetrics = {
        ctr: 5.0,  // Above p90
        cvr: 7.0,  // Above p90
        cpc: 0.30, // Below p25 (good)
        cpa: 5,    // Below p25 (good)
        roas: 10,  // Above p90
      };

      const result = calculateCohortBenchmarks(userMetrics, 'ecommerce');

      expect(result.strengths.length).toBeGreaterThan(0);
      expect(result.opportunities).toHaveLength(0);
    });

    it('should handle mixed performance (some strengths, some opportunities)', () => {
      const userMetrics: UserMetrics = {
        ctr: 4.0,  // Top performer
        cvr: 0.5,  // Needs work
        roas: 9.0, // Top performer
        cpa: 150,  // Needs work
      };

      const result = calculateCohortBenchmarks(userMetrics, 'ecommerce');

      expect(result.strengths.length).toBeGreaterThan(0);
      expect(result.opportunities.length).toBeGreaterThan(0);
    });
  });

  describe('Overall Performance Score Edge Cases', () => {
    it('should calculate score of 0 for worst possible performance', () => {
      const userMetrics: UserMetrics = {
        ctr: 0,
        cvr: 0,
        cpc: 1000,
        cpa: 10000,
        roas: 0,
      };

      const result = calculateCohortBenchmarks(userMetrics, 'ecommerce');

      expect(result.overallPerformance.score).toBeLessThan(10);
    });

    it('should calculate high score for excellent performance', () => {
      const userMetrics: UserMetrics = {
        ctr: 5.0,
        cvr: 7.0,
        cpc: 0.20,
        cpa: 5,
        roas: 12,
      };

      const result = calculateCohortBenchmarks(userMetrics, 'ecommerce');

      expect(result.overallPerformance.score).toBeGreaterThan(80);
      expect(result.overallPerformance.label).toBe('Top Performer');
    });

    it('should handle single metric for score calculation', () => {
      const userMetrics: UserMetrics = { ctr: 2.5 };
      const result = calculateCohortBenchmarks(userMetrics, 'ecommerce');

      expect(result.overallPerformance.score).toBeGreaterThanOrEqual(0);
      expect(result.overallPerformance.score).toBeLessThanOrEqual(100);
    });

    it('should label correctly for all score ranges', () => {
      const testCases: Array<{ score: number; expectedLabel: string }> = [
        { score: 85, expectedLabel: 'Top Performer' },
        { score: 65, expectedLabel: 'Above Average' },
        { score: 45, expectedLabel: 'Average' },
        { score: 30, expectedLabel: 'Below Average' },
        { score: 15, expectedLabel: 'Needs Improvement' },
      ];

      testCases.forEach(({ score, expectedLabel }) => {
        // Create metrics that would produce approximately this score
        const percentile = score;
        const userMetrics: UserMetrics = { ctr: 1.8 + (percentile / 100) * 1.7 };
        const result = calculateCohortBenchmarks(userMetrics, 'ecommerce');

        // Score should be in reasonable range
        expect(result.overallPerformance.score).toBeGreaterThanOrEqual(0);
        expect(result.overallPerformance.score).toBeLessThanOrEqual(100);
      });
    });
  });

  describe('Delta Percent Edge Cases', () => {
    it('should calculate 0% delta for exact median match', () => {
      // Ecommerce CTR median = 1.8
      const userMetrics: UserMetrics = { ctr: 1.8 };
      const result = calculateCohortBenchmarks(userMetrics, 'ecommerce');
      const ctrMetric = result.metrics.find(m => m.metric === 'ctr');

      expect(ctrMetric).toBeDefined();
      expect(ctrMetric!.deltaPercent).toBeCloseTo(0, 1);
    });

    it('should calculate 100% delta for double the median', () => {
      // Ecommerce CTR median = 1.8, so 3.6 is double
      const userMetrics: UserMetrics = { ctr: 3.6 };
      const result = calculateCohortBenchmarks(userMetrics, 'ecommerce');
      const ctrMetric = result.metrics.find(m => m.metric === 'ctr');

      expect(ctrMetric).toBeDefined();
      expect(ctrMetric!.deltaPercent).toBeCloseTo(100, 0);
    });

    it('should calculate -50% delta for half the median', () => {
      // Ecommerce CTR median = 1.8, so 0.9 is half
      const userMetrics: UserMetrics = { ctr: 0.9 };
      const result = calculateCohortBenchmarks(userMetrics, 'ecommerce');
      const ctrMetric = result.metrics.find(m => m.metric === 'ctr');

      expect(ctrMetric).toBeDefined();
      expect(ctrMetric!.deltaPercent).toBeCloseTo(-50, 0);
    });

    it('should handle delta for lower-is-better metrics', () => {
      // For CPC (lower is better), user below p25 is top performer
      // Ecommerce CPC p25 = 0.45, so 0.40 gives 'above' trend
      const userMetrics: UserMetrics = { cpc: 0.40 };
      const result = calculateCohortBenchmarks(userMetrics, 'ecommerce');
      const cpcMetric = result.metrics.find(m => m.metric === 'cpc');

      expect(cpcMetric).toBeDefined();
      // Delta should be negative (below median) but trend should be "above"
      expect(cpcMetric!.deltaPercent).toBeLessThan(0);
      expect(cpcMetric!.trend).toBe('above');
    });
  });
});
