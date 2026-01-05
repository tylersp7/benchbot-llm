/**
 * A/B Testing Performance Tests
 *
 * REASONING:
 * Validates that A/B testing operations meet performance requirements.
 * Critical for real-time report generation with experiment assignment.
 *
 * DESIGN DECISIONS:
 * - Test variant assignment hash performance (called per request)
 * - Test guidance generation with accuracy gating
 * - Test full A/B pipeline end-to-end
 * - Measure scalability with different org counts
 *
 * PERFORMANCE TARGETS:
 * - Variant assignment: < 1ms per call (called per request)
 * - Enhanced guidance: < 10ms per call
 * - Accuracy gating: < 5ms per call
 * - Full pipeline: < 50ms total
 * - 1000 concurrent assignments: < 100ms
 */

import {
  assignGuidanceVariant,
  GUIDANCE_EXPERIMENT_KEY,
} from "../../lib/guidance-experiment";
import { buildEnhancedGuidance } from "../../lib/zero-lead-guidance";
import { applyAccuracyGating } from "../../lib/accuracy-gating";
import { buildAccuracyContext } from "../../lib/accuracy-context";
import type { PriorityAction } from "../../lib/priority-types";

describe("A/B Testing Performance Tests", () => {
  describe("Variant Assignment Performance", () => {
    it("should assign variant in < 1ms per call", () => {
      const iterations = 1000;
      const orgIds = Array.from(
        { length: iterations },
        (_, i) => `org_${i}_${Math.random().toString(36).slice(2)}`
      );

      const start = performance.now();

      for (const orgId of orgIds) {
        assignGuidanceVariant(orgId);
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(1);
    });

    it("should handle 10,000 assignments in < 100ms", () => {
      const orgIds = Array.from({ length: 10000 }, (_, i) => `stress_org_${i}`);

      const start = performance.now();

      for (const orgId of orgIds) {
        assignGuidanceVariant(orgId);
      }

      const end = performance.now();

      expect(end - start).toBeLessThan(100);
    });

    it("should produce deterministic results with no overhead", () => {
      const orgId = "perf_test_org_123";
      const iterations = 10000;

      const start = performance.now();

      let lastVariant: string | undefined;
      for (let i = 0; i < iterations; i++) {
        const variant = assignGuidanceVariant(orgId);
        if (lastVariant !== undefined && variant !== lastVariant) {
          throw new Error("Variant assignment not deterministic");
        }
        lastVariant = variant;
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      // Should be extremely fast since it's just hashing
      expect(avgTime).toBeLessThan(0.1);
    });

    it("should distribute variants evenly under load", () => {
      const orgCount = 3000;
      const orgIds = Array.from(
        { length: orgCount },
        (_, i) => `distribution_org_${i}`
      );

      const start = performance.now();

      const counts: Record<string, number> = {
        control: 0,
        actionable: 0,
        educational: 0,
      };

      for (const orgId of orgIds) {
        const variant = assignGuidanceVariant(orgId);
        counts[variant]++;
      }

      const end = performance.now();

      // Should be fast
      expect(end - start).toBeLessThan(50);

      // Distribution should be roughly even (within 20% of expected)
      const expected = orgCount / 3;
      const tolerance = expected * 0.2;

      expect(counts.control).toBeGreaterThan(expected - tolerance);
      expect(counts.control).toBeLessThan(expected + tolerance);
      expect(counts.actionable).toBeGreaterThan(expected - tolerance);
      expect(counts.actionable).toBeLessThan(expected + tolerance);
      expect(counts.educational).toBeGreaterThan(expected - tolerance);
      expect(counts.educational).toBeLessThan(expected + tolerance);
    });
  });

  describe("Enhanced Guidance Generation Performance", () => {
    it("should generate guidance in < 10ms per call", () => {
      const iterations = 100;

      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        buildEnhancedGuidance({
          kpis: {
            Leads: Math.floor(Math.random() * 10),
            Conversions: Math.floor(Math.random() * 5),
            Clicks: Math.floor(Math.random() * 500),
            Spend: Math.floor(Math.random() * 1000),
          },
          readiness: i % 2 === 0 ? "gathering" : "limited",
        });
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(10);
    });

    it("should handle guidance with accuracy context in < 15ms", () => {
      const iterations = 100;

      const accuracyContext = buildAccuracyContext({
        metric: "leads",
        currentSmape: 25,
        avgCoverage: 75,
        sampleCount: 50,
        windowDays: 30,
      });

      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        buildEnhancedGuidance({
          kpis: {
            Leads: 3,
            Conversions: 1,
            Clicks: 100,
            Spend: 200,
          },
          readiness: "limited",
          accuracyContext,
        });
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(15);
    });

    it("should handle reliability warnings efficiently", () => {
      const iterations = 100;

      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        buildEnhancedGuidance({
          kpis: { Leads: 0, Conversions: 0, Clicks: 50 },
          reliabilityWarnings: [
            { code: "TRACKING_SUSPECT", level: "critical", message: "Issue" },
            { code: "ANOMALY_DETECTED", level: "warning", message: "Anomaly" },
          ],
        });
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(10);
    });
  });

  describe("Accuracy Gating Performance", () => {
    const createMockAction = (
      tier: PriorityAction["tier"]
    ): PriorityAction => ({
      id: `action_${tier}`,
      tier,
      title: `Test ${tier} action`,
      description: `Description for ${tier} priority action`,
      signals: [
        { source: "leads_count", value: 5, impact: "neutral", weight: 1.0 },
      ],
      confidenceLevel: "medium",
      accuracyGated: false,
    });

    it("should apply gating in < 5ms per action", () => {
      const iterations = 1000;
      const action = createMockAction("HIGH");
      const context = buildAccuracyContext({
        metric: "leads",
        currentSmape: 35,
        avgCoverage: 65,
        sampleCount: 30,
        windowDays: 30,
      });

      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        applyAccuracyGating(action, context);
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(5);
    });

    it("should batch-gate multiple actions efficiently", () => {
      const actions: PriorityAction[] = [
        createMockAction("CRITICAL"),
        createMockAction("URGENT"),
        createMockAction("HIGH"),
        createMockAction("MEDIUM"),
        createMockAction("LOW"),
        createMockAction("INFORMATIONAL"),
      ];

      const context = buildAccuracyContext({
        metric: "leads",
        currentSmape: 40,
        avgCoverage: 60,
        sampleCount: 20,
        windowDays: 30,
      });

      const iterations = 100;
      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        actions.map(action => applyAccuracyGating(action, context));
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      // Should handle all 6 actions in < 10ms
      expect(avgTime).toBeLessThan(10);
    });
  });

  describe("Accuracy Context Building Performance", () => {
    it("should build context in < 5ms", () => {
      const iterations = 1000;

      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        buildAccuracyContext({
          metric: "leads",
          currentSmape: 20 + Math.random() * 30,
          avgCoverage: 50 + Math.random() * 40,
          sampleCount: Math.floor(10 + Math.random() * 90),
          windowDays: 30,
          smapeChange: Math.random() * 20 - 10,
        });
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(5);
    });
  });

  describe("Full A/B Testing Pipeline Performance", () => {
    it("should complete full pipeline in < 50ms", () => {
      const iterations = 50;

      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        const orgId = `pipeline_org_${i}`;

        // Step 1: Assign variant
        const variant = assignGuidanceVariant(orgId);

        // Step 2: Build accuracy context
        const accuracyContext = buildAccuracyContext({
          metric: "leads",
          currentSmape: 25,
          avgCoverage: 75,
          sampleCount: 50,
          windowDays: 30,
        });

        // Step 3: Generate enhanced guidance
        const { guidance, actions, confidenceAdjusted } = buildEnhancedGuidance(
          {
            kpis: {
              Leads: i % 10,
              Conversions: i % 5,
              Clicks: 100 + i * 10,
              Spend: 200 + i * 20,
            },
            readiness: i % 3 === 0 ? "gathering" : "limited",
            accuracyContext,
          }
        );

        // Validate pipeline output
        expect(variant).toBeDefined();
        expect(["control", "actionable", "educational"]).toContain(variant);
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(50);
    });

    it("should handle concurrent simulated requests efficiently", () => {
      const requestCount = 100;
      const requests = Array.from({ length: requestCount }, (_, i) => ({
        orgId: `concurrent_org_${i}`,
        kpis: {
          Leads: i % 15,
          Conversions: i % 8,
          Clicks: 50 + i * 5,
          Spend: 100 + i * 10,
        },
      }));

      const start = performance.now();

      // Simulate processing all requests
      const results = requests.map(req => {
        const variant = assignGuidanceVariant(req.orgId);
        const result = buildEnhancedGuidance({
          kpis: req.kpis,
          readiness: req.kpis.Leads === 0 ? "gathering" : "limited",
        });

        return {
          variant,
          hasGuidance: result.guidance !== null,
          actionCount: result.actions.length,
        };
      });

      const end = performance.now();

      // All 100 requests should complete in < 500ms
      expect(end - start).toBeLessThan(500);
      expect(results.length).toBe(requestCount);
    });
  });

  describe("Memory Efficiency", () => {
    it("should not leak memory during repeated operations", () => {
      const initialMemory = process.memoryUsage().heapUsed;

      for (let i = 0; i < 1000; i++) {
        const orgId = `memory_test_org_${i}`;
        assignGuidanceVariant(orgId);

        const context = buildAccuracyContext({
          metric: "leads",
          currentSmape: 30,
          avgCoverage: 70,
          sampleCount: 50,
          windowDays: 30,
        });

        buildEnhancedGuidance({
          kpis: { Leads: i % 10, Conversions: i % 5, Clicks: 100 },
          accuracyContext: context,
        });
      }

      if (global.gc) {
        global.gc();
      }

      const finalMemory = process.memoryUsage().heapUsed;
      const memoryIncrease = (finalMemory - initialMemory) / 1024 / 1024; // MB

      // Should not increase by more than 20MB
      expect(memoryIncrease).toBeLessThan(20);
    });
  });

  describe("Performance Baselines", () => {
    it("should track A/B testing operation baselines", () => {
      const timings: Record<string, number> = {};

      // Variant assignment
      let start = performance.now();
      for (let i = 0; i < 100; i++) {
        assignGuidanceVariant(`baseline_org_${i}`);
      }
      timings.variantAssignment100 = performance.now() - start;

      // Accuracy context building
      start = performance.now();
      for (let i = 0; i < 100; i++) {
        buildAccuracyContext({
          metric: "leads",
          currentSmape: 25,
          avgCoverage: 75,
          sampleCount: 50,
          windowDays: 30,
        });
      }
      timings.accuracyContext100 = performance.now() - start;

      // Enhanced guidance (gathering)
      start = performance.now();
      for (let i = 0; i < 100; i++) {
        buildEnhancedGuidance({
          kpis: { Leads: 0, Conversions: 0, Clicks: 100 },
          readiness: "gathering",
        });
      }
      timings.guidanceGathering100 = performance.now() - start;

      // Enhanced guidance (limited with context)
      const context = buildAccuracyContext({
        metric: "leads",
        currentSmape: 30,
        avgCoverage: 70,
        sampleCount: 50,
        windowDays: 30,
      });

      start = performance.now();
      for (let i = 0; i < 100; i++) {
        buildEnhancedGuidance({
          kpis: { Leads: 5, Conversions: 2, Clicks: 200 },
          readiness: "limited",
          accuracyContext: context,
        });
      }
      timings.guidanceLimitedWithContext100 = performance.now() - start;

      console.log("A/B Testing Performance Baselines:");
      Object.entries(timings).forEach(([name, time]) => {
        console.log(`  ${name}: ${time.toFixed(2)}ms`);
      });

      // All operations should be fast
      Object.values(timings).forEach(time => {
        expect(time).toBeLessThan(1000); // 100 iterations each
      });
    });
  });

  describe("Edge Case Performance", () => {
    it("should handle empty KPIs efficiently", () => {
      const iterations = 100;

      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        buildEnhancedGuidance({
          kpis: {},
          readiness: "gathering",
        });
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(10);
    });

    it("should handle many reliability warnings", () => {
      const warnings = Array.from({ length: 10 }, (_, i) => ({
        code: i % 2 === 0 ? "TRACKING_SUSPECT" : ("ANOMALY_DETECTED" as const),
        level: i % 3 === 0 ? "critical" : ("warning" as const),
        message: `Warning ${i}`,
      }));

      const iterations = 100;
      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        buildEnhancedGuidance({
          kpis: { Leads: 0, Conversions: 0, Clicks: 50 },
          reliabilityWarnings: warnings,
        });
      }

      const end = performance.now();
      const avgTime = (end - start) / iterations;

      expect(avgTime).toBeLessThan(15);
    });

    it("should handle extreme KPI values", () => {
      const extremeKpis = [
        { Leads: 0, Conversions: 0, Clicks: 0, Spend: 0 },
        {
          Leads: 1000000,
          Conversions: 500000,
          Clicks: 10000000,
          Spend: 5000000,
        },
        { Leads: -1, Conversions: -1, Clicks: -1, Spend: -1 }, // Invalid but should not crash
      ];

      const iterations = 100;
      const start = performance.now();

      for (let i = 0; i < iterations; i++) {
        for (const kpis of extremeKpis) {
          buildEnhancedGuidance({ kpis });
        }
      }

      const end = performance.now();
      const avgTime = (end - start) / (iterations * extremeKpis.length);

      expect(avgTime).toBeLessThan(10);
    });
  });
});
