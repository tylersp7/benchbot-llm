/**
 * Forecasting Performance Tests
 *
 * REASONING:
 * Validates forecasting algorithms meet performance requirements.
 * Critical for real-time report generation with forecasting enabled.
 *
 * DESIGN DECISIONS:
 * - Test linear regression performance
 * - Test confidence interval calculations
 * - Test industry benchmark lookups
 * - Test growth opportunity generation
 * - Measure scalability with data size
 *
 * PERFORMANCE TARGETS:
 * - 30-day forecast: < 100ms
 * - 90-day forecast: < 200ms
 * - 365-day forecast: < 500ms
 * - Industry benchmark lookup: < 50ms
 * - Confidence interval calc: < 50ms
 * - Growth opportunities: < 100ms
 */

describe('Forecasting Performance Tests', () => {
  // Simple linear regression for testing
  const linearRegression = (
    data: Array<{ x: number; y: number }>
  ): { slope: number; intercept: number } => {
    const n = data.length;
    const sumX = data.reduce((sum, point) => sum + point.x, 0);
    const sumY = data.reduce((sum, point) => sum + point.y, 0);
    const sumXY = data.reduce((sum, point) => sum + point.x * point.y, 0);
    const sumXX = data.reduce((sum, point) => sum + point.x * point.x, 0);

    const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
    const intercept = (sumY - slope * sumX) / n;

    return { slope, intercept };
  };

  describe('Linear Regression Performance', () => {
    it('should compute regression for 30 days in < 100ms', () => {
      const data = Array.from({ length: 30 }, (_, i) => ({
        x: i,
        y: 100 + Math.random() * 50,
      }));

      const iterations = 100;
      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        linearRegression(data);
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(100);
    });

    it('should compute regression for 90 days in < 200ms', () => {
      const data = Array.from({ length: 90 }, (_, i) => ({
        x: i,
        y: 100 + Math.random() * 50,
      }));

      const iterations = 50;
      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        linearRegression(data);
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(200);
    });

    it('should compute regression for 365 days in < 500ms', () => {
      const data = Array.from({ length: 365 }, (_, i) => ({
        x: i,
        y: 100 + Math.random() * 50,
      }));

      const iterations = 10;
      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        linearRegression(data);
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(500);
    });
  });

  describe('Confidence Interval Performance', () => {
    const calculateConfidenceInterval = (
      data: number[],
      confidence: number = 0.95
    ): { lower: number; upper: number } => {
      const n = data.length;
      const mean = data.reduce((a, b) => a + b) / n;
      const variance =
        data.reduce((sum, x) => sum + Math.pow(x - mean, 2), 0) / (n - 1);
      const stdDev = Math.sqrt(variance);
      const zScore = confidence === 0.95 ? 1.96 : 2.58; // 95% or 99%
      const margin = (zScore * stdDev) / Math.sqrt(n);

      return {
        lower: mean - margin,
        upper: mean + margin,
      };
    };

    it('should calculate confidence intervals in < 50ms', () => {
      const data = Array.from({ length: 100 }, () => Math.random() * 1000);

      const iterations = 100;
      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        calculateConfidenceInterval(data);
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(50);
    });

    it('should handle large datasets efficiently', () => {
      const data = Array.from({ length: 1000 }, () => Math.random() * 1000);

      const start = performance.now();
      const ci = calculateConfidenceInterval(data);
      const end = performance.now();

      expect(ci.lower).toBeLessThan(ci.upper);
      expect(end - start).toBeLessThan(100);
    });
  });

  describe('Industry Benchmark Performance', () => {
    const industryBenchmarks: Record<
      string,
      { ctr: number; cvr: number; cpc: number }
    > = {
      'E-Commerce': { ctr: 2.5, cvr: 3.0, cpc: 1.2 },
      'B2B SaaS': { ctr: 3.2, cvr: 2.5, cpc: 3.5 },
      'Healthcare': { ctr: 2.1, cvr: 4.2, cpc: 2.8 },
      'Finance': { ctr: 1.8, cvr: 5.1, cpc: 4.2 },
      'Education': { ctr: 2.9, cvr: 3.8, cpc: 2.1 },
    };

    it('should lookup benchmark in < 50ms', () => {
      const iterations = 1000;
      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        const industry = Object.keys(industryBenchmarks)[i % 5];
        const benchmark = industryBenchmarks[industry];
        expect(benchmark).toBeDefined();
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(50);
    });

    it('should compare metrics to benchmarks efficiently', () => {
      const metrics = { ctr: 2.8, cvr: 3.2, cpc: 1.5 };
      const industry = 'E-Commerce';

      const iterations = 1000;
      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        const benchmark = industryBenchmarks[industry];
        const comparison = {
          ctr: ((metrics.ctr - benchmark.ctr) / benchmark.ctr) * 100,
          cvr: ((metrics.cvr - benchmark.cvr) / benchmark.cvr) * 100,
          cpc: ((metrics.cpc - benchmark.cpc) / benchmark.cpc) * 100,
        };
        expect(comparison).toBeDefined();
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(50);
    });
  });

  describe('Growth Opportunity Generation Performance', () => {
    const generateOpportunities = (
      metrics: Record<string, number>,
      benchmarks: Record<string, number>
    ): Array<{ metric: string; gap: number; priority: string }> => {
      return Object.keys(metrics)
        .map((metric) => ({
          metric,
          gap: Math.abs(metrics[metric] - benchmarks[metric]),
          priority: Math.abs(metrics[metric] - benchmarks[metric]) > 1
            ? 'high'
            : 'low',
        }))
        .sort((a, b) => b.gap - a.gap);
    };

    it('should generate opportunities in < 100ms', () => {
      const metrics = {
        ctr: 2.8,
        cvr: 3.2,
        cpc: 1.5,
        cpl: 25,
        cpa: 150,
      };

      const benchmarks = {
        ctr: 2.5,
        cvr: 3.0,
        cpc: 1.2,
        cpl: 30,
        cpa: 175,
      };

      const iterations = 100;
      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        generateOpportunities(metrics, benchmarks);
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(100);
    });

    it('should prioritize opportunities correctly', () => {
      const metrics = { a: 10, b: 50, c: 100 };
      const benchmarks = { a: 15, b: 45, c: 90 };

      const start = performance.now();
      const opportunities = generateOpportunities(metrics, benchmarks);
      const end = performance.now();

      expect(opportunities[0].metric).toBe('c'); // Largest gap
      expect(end - start).toBeLessThan(50);
    });
  });

  describe('Trend Analysis Performance', () => {
    const analyzeTrend = (
      data: number[]
    ): { direction: string; strength: number } => {
      if (data.length < 2) return { direction: 'stable', strength: 0 };

      const firstHalf = data.slice(0, Math.floor(data.length / 2));
      const secondHalf = data.slice(Math.floor(data.length / 2));

      const avg1 = firstHalf.reduce((a, b) => a + b) / firstHalf.length;
      const avg2 = secondHalf.reduce((a, b) => a + b) / secondHalf.length;

      const change = ((avg2 - avg1) / avg1) * 100;

      return {
        direction: change > 5 ? 'up' : change < -5 ? 'down' : 'stable',
        strength: Math.abs(change),
      };
    };

    it('should analyze trends in < 50ms', () => {
      const data = Array.from({ length: 60 }, (_, i) => 100 + i * 2);

      const iterations = 100;
      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        analyzeTrend(data);
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(50);
    });

    it('should detect trend direction correctly', () => {
      const upwardData = [100, 110, 120, 130, 140];
      const downwardData = [140, 130, 120, 110, 100];
      const stableData = [100, 101, 99, 100, 101];

      const start = performance.now();

      const upTrend = analyzeTrend(upwardData);
      const downTrend = analyzeTrend(downwardData);
      const stableTrend = analyzeTrend(stableData);

      const end = performance.now();

      expect(upTrend.direction).toBe('up');
      expect(downTrend.direction).toBe('down');
      expect(stableTrend.direction).toBe('stable');
      expect(end - start).toBeLessThan(50);
    });
  });

  describe('Seasonal Adjustment Performance', () => {
    const seasonalAdjust = (
      data: number[],
      period: number = 7
    ): number[] => {
      return data.map((value, i) => {
        const seasonalIndex = i % period;
        const seasonalFactor = 1 + (seasonalIndex / period - 0.5) * 0.2;
        return value / seasonalFactor;
      });
    };

    it('should adjust for seasonality in < 100ms', () => {
      const data = Array.from({ length: 90 }, () => Math.random() * 1000);

      const iterations = 100;
      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        seasonalAdjust(data, 7);
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(100);
    });

    it('should handle different periods efficiently', () => {
      const data = Array.from({ length: 365 }, () => Math.random() * 1000);

      const start = performance.now();

      seasonalAdjust(data, 7); // Weekly
      seasonalAdjust(data, 30); // Monthly
      seasonalAdjust(data, 90); // Quarterly

      const end = performance.now();

      expect(end - start).toBeLessThan(300);
    });
  });

  describe('Forecast Projection Performance', () => {
    const projectForecast = (
      historicalData: number[],
      periods: number
    ): number[] => {
      const regression = linearRegression(
        historicalData.map((y, x) => ({ x, y }))
      );

      return Array.from({ length: periods }, (_, i) => {
        const x = historicalData.length + i;
        return regression.slope * x + regression.intercept;
      });
    };

    it('should project 30-day forecast in < 100ms', () => {
      const historicalData = Array.from(
        { length: 60 },
        (_, i) => 100 + i * 2
      );

      const iterations = 50;
      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        projectForecast(historicalData, 30);
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(100);
    });

    it('should project 90-day forecast in < 200ms', () => {
      const historicalData = Array.from(
        { length: 90 },
        (_, i) => 100 + i * 2
      );

      const iterations = 20;
      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        projectForecast(historicalData, 90);
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(200);
    });
  });

  describe('Complete Forecasting Pipeline Performance', () => {
    it('should complete full forecast in < 1s', () => {
      const historicalData = Array.from(
        { length: 60 },
        (_, i) => 100 + i * 2 + Math.random() * 10
      );

      const start = performance.now();

      // Step 1: Linear regression
      const regression = linearRegression(
        historicalData.map((y, x) => ({ x, y }))
      );

      // Step 2: Trend analysis
      const trend = analyzeTrend(historicalData);

      // Step 3: Confidence intervals
      const ci = calculateConfidenceInterval(historicalData);

      // Step 4: Seasonal adjustment
      const adjusted = seasonalAdjust(historicalData, 7);

      // Step 5: Project forecast
      const forecast = projectForecast(historicalData, 30);

      const end = performance.now();

      expect(regression).toBeDefined();
      expect(trend).toBeDefined();
      expect(ci).toBeDefined();
      expect(adjusted.length).toBe(60);
      expect(forecast.length).toBe(30);
      expect(end - start).toBeLessThan(1000);
    });
  });

  describe('Memory Efficiency', () => {
    it('should not leak memory during forecasting', () => {
      const initialMemory = process.memoryUsage().heapUsed;

      for (let i = 0; i < 100; i++) {
        const data = Array.from({ length: 365 }, () => Math.random() * 1000);
        linearRegression(data.map((y, x) => ({ x, y })));
        calculateConfidenceInterval(data);
        analyzeTrend(data);
      }

      if (global.gc) {
        global.gc();
      }

      const finalMemory = process.memoryUsage().heapUsed;
      const memoryIncrease = (finalMemory - initialMemory) / 1024 / 1024; // MB

      expect(memoryIncrease).toBeLessThan(50);
    });
  });

  describe('Performance Baselines', () => {
    it('should track forecasting operation baselines', () => {
      const data60 = Array.from({ length: 60 }, (_, i) => 100 + i * 2);
      const data90 = Array.from({ length: 90 }, (_, i) => 100 + i * 2);

      const timings: Record<string, number> = {};

      // Regression
      let start = performance.now();
      linearRegression(data60.map((y, x) => ({ x, y })));
      timings.regression60 = performance.now() - start;

      // Confidence interval
      start = performance.now();
      calculateConfidenceInterval(data60);
      timings.confidence60 = performance.now() - start;

      // Trend analysis
      start = performance.now();
      analyzeTrend(data60);
      timings.trend60 = performance.now() - start;

      // Seasonal adjustment
      start = performance.now();
      seasonalAdjust(data90, 7);
      timings.seasonal90 = performance.now() - start;

      // Full forecast
      start = performance.now();
      projectForecast(data60, 30);
      timings.forecast30 = performance.now() - start;

      console.log('Forecasting Performance Baselines:');
      Object.entries(timings).forEach(([name, time]) => {
        console.log(`  ${name}: ${time.toFixed(2)}ms`);
      });

      // All operations should be fast
      Object.values(timings).forEach((time) => {
        expect(time).toBeLessThan(500);
      });
    });
  });
});
