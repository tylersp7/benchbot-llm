import {
  SimplifyReportContent,
  MetricsData,
  RecommendationContext,
  // V2 Enhancement functions
  calculateImpactScore,
  calculateConfidenceScore,
  inferUrgency,
  inferRiskLevel,
  generateExpectedOutcome,
  generateEvidence,
  applyRecommendationLocking,
  enhanceRecommendationsV2,
  getTopRecommendations,
  filterRecommendationsByCategory,
  filterRecommendationsByUrgency,
} from "@/lib/server/simplify-content";
import type { SimplifiedRecommendation } from "@/types/simplified-dashboard";

// Mock OpenAI
jest.mock("openai", () => {
  return jest.fn().mockImplementation(() => ({
    chat: {
      completions: {
        create: jest.fn(),
      },
    },
  }));
});

describe("SimplifyReportContent", () => {
  let service: SimplifyReportContent;

  beforeEach(() => {
    service = new SimplifyReportContent();
    jest.clearAllMocks();
  });

  describe("generateRecommendationsWithExplainability", () => {
    describe("fallback recommendations", () => {
      it("generates high CPA recommendation when CPA exceeds threshold", async () => {
        const metrics: MetricsData = {
          spend: 1000,
          conversions: 10,
          cpa: 100, // High CPA
          clicks: 500,
          impressions: 10000,
        };

        // Force fallback by making OpenAI return empty
        const openaiMock = require("openai");
        openaiMock.mockImplementation(() => ({
          chat: {
            completions: {
              create: jest.fn().mockResolvedValue({
                choices: [{ message: { content: null } }],
              }),
            },
          },
        }));

        const recommendations =
          await service.generateRecommendationsWithExplainability(metrics);

        expect(recommendations.length).toBeGreaterThan(0);
        const cpaRec = recommendations.find(r =>
          r.title.toLowerCase().includes("cost per acquisition")
        );
        expect(cpaRec).toBeDefined();
        expect(cpaRec?.category).toBe("budget");
        expect(cpaRec?.priority).toBe(1);
        expect(cpaRec?.explainability).toBeDefined();
        expect(cpaRec?.explainability?.dataSignal).toContain("$100.00");
        expect(cpaRec?.explainability?.confidence).toBeGreaterThan(0);
      });

      it("generates low CTR recommendation when CTR is below 1%", async () => {
        const metrics: MetricsData = {
          spend: 500,
          clicks: 50,
          impressions: 10000,
          ctr: 0.5, // Low CTR
        };

        const openaiMock = require("openai");
        openaiMock.mockImplementation(() => ({
          chat: {
            completions: {
              create: jest.fn().mockResolvedValue({
                choices: [{ message: { content: null } }],
              }),
            },
          },
        }));

        const recommendations =
          await service.generateRecommendationsWithExplainability(metrics);

        const ctrRec = recommendations.find(r =>
          r.title.toLowerCase().includes("click-through rate")
        );
        expect(ctrRec).toBeDefined();
        expect(ctrRec?.category).toBe("creative");
        expect(ctrRec?.explainability?.dataSignal).toContain("0.50%");
      });

      it("generates scaling recommendation when ROAS is high", async () => {
        const metrics: MetricsData = {
          spend: 1000,
          revenue: 5000,
          roas: 5, // High ROAS
        };

        const openaiMock = require("openai");
        openaiMock.mockImplementation(() => ({
          chat: {
            completions: {
              create: jest.fn().mockResolvedValue({
                choices: [{ message: { content: null } }],
              }),
            },
          },
        }));

        const recommendations =
          await service.generateRecommendationsWithExplainability(metrics);

        const roasRec = recommendations.find(r =>
          r.title.toLowerCase().includes("scale")
        );
        expect(roasRec).toBeDefined();
        expect(roasRec?.category).toBe("budget");
        expect(roasRec?.explainability?.confidence).toBeGreaterThanOrEqual(85);
      });

      it("generates default monitoring recommendation when no issues detected", async () => {
        const metrics: MetricsData = {
          spend: 500,
          clicks: 100,
          impressions: 5000,
          ctr: 2, // Good CTR
          cpa: 25, // Reasonable CPA
          roas: 2, // OK ROAS
        };

        const openaiMock = require("openai");
        openaiMock.mockImplementation(() => ({
          chat: {
            completions: {
              create: jest.fn().mockResolvedValue({
                choices: [{ message: { content: null } }],
              }),
            },
          },
        }));

        const recommendations =
          await service.generateRecommendationsWithExplainability(metrics);

        expect(recommendations.length).toBe(1);
        expect(recommendations[0].title.toLowerCase()).toContain("monitor");
        expect(recommendations[0].category).toBe("general");
      });
    });

    describe("AI-generated recommendations", () => {
      it("parses valid AI response with explainability", async () => {
        const mockResponse = JSON.stringify([
          {
            id: 1,
            title: "Increase Meta budget by 15%",
            reason: "Your Meta campaigns are outperforming Google Ads",
            estimatedImpact: "High",
            priority: 1,
            category: "budget",
            explainability: {
              dataSignal: "Meta ROAS is 4.2x vs Google Ads at 2.1x",
              methodology: "Compared ROAS across platforms over 14 days",
              confidence: 88,
              supportingMetrics: [
                { name: "Meta ROAS", value: "4.2x", trend: "up" },
                { name: "Google ROAS", value: "2.1x", trend: "stable" },
              ],
            },
          },
        ]);

        const openaiMock = require("openai");
        openaiMock.mockImplementation(() => ({
          chat: {
            completions: {
              create: jest.fn().mockResolvedValue({
                choices: [{ message: { content: mockResponse } }],
              }),
            },
          },
        }));

        // Create new instance to pick up the mock
        const testService = new SimplifyReportContent();
        const recommendations =
          await testService.generateRecommendationsWithExplainability({
            spend: 1000,
            roas: 3.5,
          });

        expect(recommendations.length).toBe(1);
        expect(recommendations[0].title).toBe("Increase Meta budget by 15%");
        expect(recommendations[0].explainability?.confidence).toBe(88);
        expect(
          recommendations[0].explainability?.supportingMetrics
        ).toHaveLength(2);
      });

      it("handles markdown code blocks in AI response", async () => {
        const mockResponse =
          '```json\n[{"id": 1, "title": "Test recommendation", "reason": "Test reason", "estimatedImpact": "Medium", "priority": 1, "category": "general"}]\n```';

        const openaiMock = require("openai");
        openaiMock.mockImplementation(() => ({
          chat: {
            completions: {
              create: jest.fn().mockResolvedValue({
                choices: [{ message: { content: mockResponse } }],
              }),
            },
          },
        }));

        const testService = new SimplifyReportContent();
        const recommendations =
          await testService.generateRecommendationsWithExplainability({
            spend: 500,
          });

        expect(recommendations.length).toBe(1);
        expect(recommendations[0].title).toBe("Test recommendation");
      });

      it("includes industry context from onboarding", async () => {
        const mockResponse = JSON.stringify([
          {
            id: 1,
            title: "Focus on local service area ads",
            reason: "Home services businesses benefit from local targeting",
            estimatedImpact: "High",
            priority: 1,
            category: "targeting",
          },
        ]);

        const openaiMock = require("openai");
        const createMock = jest.fn().mockResolvedValue({
          choices: [{ message: { content: mockResponse } }],
        });
        openaiMock.mockImplementation(() => ({
          chat: {
            completions: {
              create: createMock,
            },
          },
        }));

        const context: RecommendationContext = {
          industry: "home_services",
          goal: "leads",
          userExperienceLevel: "beginner",
        };

        const testService = new SimplifyReportContent();
        await testService.generateRecommendationsWithExplainability(
          { spend: 500 },
          context
        );

        // Verify context was passed to the prompt
        const callArgs = createMock.mock.calls[0][0];
        const userMessage = callArgs.messages.find(
          (m: { role: string }) => m.role === "user"
        );
        expect(userMessage.content).toContain("home_services");
        expect(userMessage.content).toContain("leads");
      });
    });

    describe("validation helpers", () => {
      it("validates category values", async () => {
        const mockResponse = JSON.stringify([
          {
            id: 1,
            title: "Test",
            reason: "Test",
            estimatedImpact: "Medium",
            priority: 1,
            category: "invalid_category",
          },
          {
            id: 2,
            title: "Test2",
            reason: "Test2",
            estimatedImpact: "High",
            priority: 2,
            category: "budget",
          },
        ]);

        const openaiMock = require("openai");
        openaiMock.mockImplementation(() => ({
          chat: {
            completions: {
              create: jest.fn().mockResolvedValue({
                choices: [{ message: { content: mockResponse } }],
              }),
            },
          },
        }));

        const testService = new SimplifyReportContent();
        const recommendations =
          await testService.generateRecommendationsWithExplainability({
            spend: 500,
          });

        expect(recommendations[0].category).toBe("general"); // Invalid category defaults to 'general'
        expect(recommendations[1].category).toBe("budget"); // Valid category preserved
      });

      it("validates trend values in supporting metrics", async () => {
        const mockResponse = JSON.stringify([
          {
            id: 1,
            title: "Test",
            reason: "Test",
            estimatedImpact: "Medium",
            priority: 1,
            category: "budget",
            explainability: {
              dataSignal: "Test signal",
              methodology: "Test method",
              confidence: 80,
              supportingMetrics: [
                { name: "Metric1", value: "100", trend: "invalid" },
                { name: "Metric2", value: "200", trend: "up" },
              ],
            },
          },
        ]);

        const openaiMock = require("openai");
        openaiMock.mockImplementation(() => ({
          chat: {
            completions: {
              create: jest.fn().mockResolvedValue({
                choices: [{ message: { content: mockResponse } }],
              }),
            },
          },
        }));

        const testService = new SimplifyReportContent();
        const recommendations =
          await testService.generateRecommendationsWithExplainability({
            spend: 500,
          });

        const metrics = recommendations[0].explainability?.supportingMetrics;
        expect(metrics?.[0].trend).toBe("stable"); // Invalid trend defaults to 'stable'
        expect(metrics?.[1].trend).toBe("up"); // Valid trend preserved
      });

      it("clamps confidence to 0-100 range", async () => {
        const mockResponse = JSON.stringify([
          {
            id: 1,
            title: "Test",
            reason: "Test",
            estimatedImpact: "Medium",
            priority: 1,
            category: "budget",
            explainability: {
              dataSignal: "Test",
              methodology: "Test",
              confidence: 150, // Over 100
            },
          },
          {
            id: 2,
            title: "Test2",
            reason: "Test2",
            estimatedImpact: "Medium",
            priority: 2,
            category: "budget",
            explainability: {
              dataSignal: "Test",
              methodology: "Test",
              confidence: -20, // Below 0
            },
          },
        ]);

        const openaiMock = require("openai");
        openaiMock.mockImplementation(() => ({
          chat: {
            completions: {
              create: jest.fn().mockResolvedValue({
                choices: [{ message: { content: mockResponse } }],
              }),
            },
          },
        }));

        const testService = new SimplifyReportContent();
        const recommendations =
          await testService.generateRecommendationsWithExplainability({
            spend: 500,
          });

        expect(recommendations[0].explainability?.confidence).toBe(100); // Clamped to 100
        expect(recommendations[1].explainability?.confidence).toBe(0); // Clamped to 0
      });
    });

    describe("error handling", () => {
      it("falls back to rule-based recommendations on API error", async () => {
        const openaiMock = require("openai");
        openaiMock.mockImplementation(() => ({
          chat: {
            completions: {
              create: jest.fn().mockRejectedValue(new Error("API Error")),
            },
          },
        }));

        const testService = new SimplifyReportContent();
        const recommendations =
          await testService.generateRecommendationsWithExplainability({
            spend: 1000,
            cpa: 75, // High CPA to trigger fallback rec
          });

        expect(recommendations.length).toBeGreaterThan(0);
        // Should get the fallback CPA recommendation
        expect(
          recommendations.some(r =>
            r.title.toLowerCase().includes("cost per acquisition")
          )
        ).toBe(true);
      });

      it("falls back on invalid JSON response", async () => {
        const openaiMock = require("openai");
        openaiMock.mockImplementation(() => ({
          chat: {
            completions: {
              create: jest.fn().mockResolvedValue({
                choices: [{ message: { content: "This is not valid JSON" } }],
              }),
            },
          },
        }));

        const testService = new SimplifyReportContent();
        const recommendations =
          await testService.generateRecommendationsWithExplainability({
            spend: 500,
            roas: 4, // High ROAS to trigger fallback rec
          });

        expect(recommendations.length).toBeGreaterThan(0);
      });
    });
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// V2 Recommendation Enhancement Tests (Phase 3)
// ─────────────────────────────────────────────────────────────────────────────

describe("V2 Recommendation Enhancement", () => {
  const createBaseRecommendation = (
    overrides?: Partial<SimplifiedRecommendation>
  ): SimplifiedRecommendation => ({
    id: 1,
    title: "Test Recommendation",
    estimatedImpact: "Medium impact",
    reason: "Test reason",
    priority: 1,
    category: "budget",
    ...overrides,
  });

  describe("calculateImpactScore", () => {
    it("returns 5 for very high impact", () => {
      expect(calculateImpactScore("Very high impact expected")).toBe(5);
      expect(calculateImpactScore("Significant improvement")).toBe(5);
      expect(calculateImpactScore("Major gains")).toBe(5);
    });

    it("returns 4 for high impact", () => {
      expect(calculateImpactScore("High impact")).toBe(4);
    });

    it("returns 3 for medium impact", () => {
      expect(calculateImpactScore("Medium impact")).toBe(3);
      expect(calculateImpactScore("Moderate improvement")).toBe(3);
    });

    it("returns 2 for low impact", () => {
      expect(calculateImpactScore("Low impact")).toBe(2);
      expect(calculateImpactScore("Minor improvement")).toBe(2);
    });

    it("returns 1 for unrecognized impact", () => {
      expect(calculateImpactScore("Unknown")).toBe(1);
      expect(calculateImpactScore("")).toBe(1);
    });
  });

  describe("calculateConfidenceScore", () => {
    it("returns 5 for 90%+ confidence", () => {
      expect(calculateConfidenceScore(90)).toBe(5);
      expect(calculateConfidenceScore(95)).toBe(5);
      expect(calculateConfidenceScore(100)).toBe(5);
    });

    it("returns 4 for 75-89% confidence", () => {
      expect(calculateConfidenceScore(75)).toBe(4);
      expect(calculateConfidenceScore(89)).toBe(4);
    });

    it("returns 3 for 60-74% confidence", () => {
      expect(calculateConfidenceScore(60)).toBe(3);
      expect(calculateConfidenceScore(74)).toBe(3);
    });

    it("returns 2 for 40-59% confidence", () => {
      expect(calculateConfidenceScore(40)).toBe(2);
      expect(calculateConfidenceScore(59)).toBe(2);
    });

    it("returns 1 for below 40% confidence", () => {
      expect(calculateConfidenceScore(39)).toBe(1);
      expect(calculateConfidenceScore(0)).toBe(1);
    });
  });

  describe("inferUrgency", () => {
    it("returns high urgency for budget recommendations with low ROAS", () => {
      const rec = createBaseRecommendation({ category: "budget" });
      const metrics: MetricsData = { spend: 1000, roas: 0.5 };
      expect(inferUrgency(rec, metrics)).toBe("high");
    });

    it("returns high urgency for budget/bidding with high CPA", () => {
      const rec = createBaseRecommendation({ category: "bidding" });
      const metrics: MetricsData = { spend: 1000, cpa: 150 };
      expect(inferUrgency(rec, metrics)).toBe("high");
    });

    it("returns medium urgency for targeting recommendations", () => {
      const rec = createBaseRecommendation({ category: "targeting" });
      expect(inferUrgency(rec)).toBe("medium");
    });

    it("returns medium urgency for creative recommendations", () => {
      const rec = createBaseRecommendation({ category: "creative" });
      expect(inferUrgency(rec)).toBe("medium");
    });

    it("returns low urgency for timing recommendations", () => {
      const rec = createBaseRecommendation({ category: "timing" });
      expect(inferUrgency(rec)).toBe("low");
    });

    it("returns low urgency for general recommendations", () => {
      const rec = createBaseRecommendation({ category: "general" });
      expect(inferUrgency(rec)).toBe("low");
    });

    it("returns urgency based on priority when no specific rule applies", () => {
      const highPriority = createBaseRecommendation({
        priority: 1,
        category: undefined,
      });
      const medPriority = createBaseRecommendation({
        priority: 2,
        category: undefined,
      });
      const lowPriority = createBaseRecommendation({
        priority: 5,
        category: undefined,
      });

      expect(inferUrgency(highPriority)).toBe("high");
      expect(inferUrgency(medPriority)).toBe("medium");
      expect(inferUrgency(lowPriority)).toBe("low");
    });
  });

  describe("inferRiskLevel", () => {
    it("returns medium for budget recommendations", () => {
      const rec = createBaseRecommendation({ category: "budget" });
      expect(inferRiskLevel(rec)).toBe("medium");
    });

    it("returns medium for bidding recommendations", () => {
      const rec = createBaseRecommendation({ category: "bidding" });
      expect(inferRiskLevel(rec)).toBe("medium");
    });

    it("returns medium for targeting recommendations", () => {
      const rec = createBaseRecommendation({ category: "targeting" });
      expect(inferRiskLevel(rec)).toBe("medium");
    });

    it("returns low for creative recommendations", () => {
      const rec = createBaseRecommendation({ category: "creative" });
      expect(inferRiskLevel(rec)).toBe("low");
    });

    it("returns low for timing recommendations", () => {
      const rec = createBaseRecommendation({ category: "timing" });
      expect(inferRiskLevel(rec)).toBe("low");
    });

    it("returns low by default", () => {
      const rec = createBaseRecommendation({ category: "general" });
      expect(inferRiskLevel(rec)).toBe("low");
    });
  });

  describe("generateExpectedOutcome", () => {
    it("returns CPA improvement for budget recommendations", () => {
      const rec = createBaseRecommendation({
        category: "budget",
        estimatedImpact: "Medium",
      });
      const outcome = generateExpectedOutcome(rec);
      expect(outcome?.metric).toBe("CPA");
      expect(outcome?.direction).toBe("improve");
    });

    it("returns Conversions increase for scaling recommendations", () => {
      const rec = createBaseRecommendation({
        category: "budget",
        estimatedImpact: "Scale campaigns for growth",
      });
      const outcome = generateExpectedOutcome(rec);
      expect(outcome?.metric).toBe("Conversions");
      expect(outcome?.direction).toBe("increase");
    });

    it("returns Spend reduction for waste recommendations", () => {
      const rec = createBaseRecommendation({
        category: "budget",
        estimatedImpact: "Cut wasted spend",
      });
      const outcome = generateExpectedOutcome(rec);
      expect(outcome?.metric).toBe("Spend");
      expect(outcome?.direction).toBe("reduce_waste");
    });

    it("returns CTR improvement for targeting recommendations", () => {
      const rec = createBaseRecommendation({ category: "targeting" });
      const outcome = generateExpectedOutcome(rec);
      expect(outcome?.metric).toBe("CTR");
      expect(outcome?.direction).toBe("improve");
    });

    it("returns CTR improvement for creative recommendations", () => {
      const rec = createBaseRecommendation({ category: "creative" });
      const outcome = generateExpectedOutcome(rec);
      expect(outcome?.metric).toBe("CTR");
      expect(outcome?.direction).toBe("improve");
    });

    it("returns ROAS improvement for timing recommendations", () => {
      const rec = createBaseRecommendation({ category: "timing" });
      const outcome = generateExpectedOutcome(rec);
      expect(outcome?.metric).toBe("ROAS");
      expect(outcome?.direction).toBe("improve");
    });

    it("parses range from impact text", () => {
      const rec = createBaseRecommendation({
        estimatedImpact: "Improve 10-25%",
      });
      const outcome = generateExpectedOutcome(rec);
      expect(outcome?.rangePct).toEqual([10, 25]);
    });

    it("uses high range for high impact", () => {
      const rec = createBaseRecommendation({ estimatedImpact: "High impact" });
      const outcome = generateExpectedOutcome(rec);
      expect(outcome?.rangePct).toEqual([15, 30]);
    });

    it("uses medium range for medium impact", () => {
      const rec = createBaseRecommendation({
        estimatedImpact: "Medium impact",
      });
      const outcome = generateExpectedOutcome(rec);
      expect(outcome?.rangePct).toEqual([8, 20]);
    });

    it("uses low range for low impact", () => {
      const rec = createBaseRecommendation({ estimatedImpact: "Low impact" });
      const outcome = generateExpectedOutcome(rec);
      expect(outcome?.rangePct).toEqual([2, 10]);
    });
  });

  describe("generateEvidence", () => {
    it("includes data signal from explainability", () => {
      const rec = createBaseRecommendation({
        explainability: {
          dataSignal: "CPA increased 30% this week",
          methodology: "Test",
          confidence: 80,
        },
      });
      const evidence = generateEvidence(rec);
      expect(evidence).toContain("CPA increased 30% this week");
    });

    it("includes supporting metrics with trend indicators", () => {
      const rec = createBaseRecommendation({
        explainability: {
          dataSignal: "Test signal",
          methodology: "Test",
          confidence: 80,
          supportingMetrics: [
            { name: "CPA", value: "$50", trend: "up" },
            { name: "ROAS", value: "2.5x", trend: "down" },
          ],
        },
      });
      const evidence = generateEvidence(rec);
      expect(evidence).toContain("Test signal");
      expect(evidence).toContain("CPA: $50 ↑");
      expect(evidence).toContain("ROAS: 2.5x ↓");
    });

    it("includes stable trend indicator", () => {
      const rec = createBaseRecommendation({
        explainability: {
          dataSignal: "Analysis",
          methodology: "Test",
          confidence: 80,
          supportingMetrics: [{ name: "CTR", value: "3%", trend: "stable" }],
        },
      });
      const evidence = generateEvidence(rec);
      expect(evidence).toContain("CTR: 3% →");
    });

    it("provides default evidence when no explainability", () => {
      const rec = createBaseRecommendation();
      const evidence = generateEvidence(rec);
      expect(evidence).toContain("Based on performance analysis");
    });

    it("limits evidence to 3 items", () => {
      const rec = createBaseRecommendation({
        explainability: {
          dataSignal: "Signal 1",
          methodology: "Test",
          confidence: 80,
          supportingMetrics: [
            { name: "M1", value: "1", trend: "up" },
            { name: "M2", value: "2", trend: "up" },
            { name: "M3", value: "3", trend: "up" },
            { name: "M4", value: "4", trend: "up" },
          ],
        },
      });
      const evidence = generateEvidence(rec);
      expect(evidence.length).toBe(3);
    });
  });

  describe("applyRecommendationLocking", () => {
    const recs = [
      createBaseRecommendation({ id: 1 }),
      createBaseRecommendation({ id: 2 }),
      createBaseRecommendation({ id: 3 }),
    ];

    it("unlocks all recommendations for pro tier", () => {
      const locked = applyRecommendationLocking(recs, "pro");
      expect(locked.every(r => r.locked === false)).toBe(true);
    });

    it("locks all but first for essentials tier", () => {
      const locked = applyRecommendationLocking(recs, "essentials");
      expect(locked[0].locked).toBe(false);
      expect(locked[1].locked).toBe(true);
      expect(locked[2].locked).toBe(true);
    });

    it("locks all but first for free tier", () => {
      const locked = applyRecommendationLocking(recs, "free");
      expect(locked[0].locked).toBe(false);
      expect(locked[1].locked).toBe(true);
      expect(locked[2].locked).toBe(true);
    });
  });

  describe("enhanceRecommendationsV2", () => {
    it("adds V2 fields to recommendations", () => {
      const recs = [createBaseRecommendation()];
      const enhanced = enhanceRecommendationsV2(recs);

      expect(enhanced[0].impactScore).toBeDefined();
      expect(enhanced[0].confidenceScore).toBeDefined();
      expect(enhanced[0].urgency).toBeDefined();
      expect(enhanced[0].riskLevel).toBeDefined();
      expect(enhanced[0].evidence).toBeDefined();
      expect(enhanced[0].expectedOutcome).toBeDefined();
      expect(enhanced[0].rankScore).toBeDefined();
    });

    it("sorts recommendations by rank score", () => {
      const recs = [
        createBaseRecommendation({ id: 1, estimatedImpact: "Low" }),
        createBaseRecommendation({ id: 2, estimatedImpact: "Very high" }),
        createBaseRecommendation({ id: 3, estimatedImpact: "Medium" }),
      ];
      const enhanced = enhanceRecommendationsV2(recs);

      // Very high impact should be first
      expect(enhanced[0].id).toBe(2);
    });

    it("updates priority based on new ranking", () => {
      const recs = [
        createBaseRecommendation({
          id: 1,
          priority: 3,
          estimatedImpact: "Low",
        }),
        createBaseRecommendation({
          id: 2,
          priority: 1,
          estimatedImpact: "Very high",
        }),
      ];
      const enhanced = enhanceRecommendationsV2(recs);

      // First recommendation (highest rank) should have priority 1
      expect(enhanced[0].priority).toBe(1);
      expect(enhanced[1].priority).toBe(2);
    });

    it("applies locking based on tier", () => {
      const recs = [
        createBaseRecommendation({ id: 1 }),
        createBaseRecommendation({ id: 2 }),
      ];

      const freeEnhanced = enhanceRecommendationsV2(recs, "free");
      expect(freeEnhanced[1].locked).toBe(true);

      const proEnhanced = enhanceRecommendationsV2(recs, "pro");
      expect(proEnhanced[1].locked).toBe(false);
    });
  });

  describe("getTopRecommendations", () => {
    const recs = [
      createBaseRecommendation({ id: 1, estimatedImpact: "Low" }),
      createBaseRecommendation({ id: 2, estimatedImpact: "High" }),
      createBaseRecommendation({ id: 3, estimatedImpact: "Very high" }),
      createBaseRecommendation({ id: 4, estimatedImpact: "Medium" }),
    ];

    it("returns top 3 by default", () => {
      const top = getTopRecommendations(recs);
      expect(top.length).toBe(3);
    });

    it("returns specified number of recommendations", () => {
      const top = getTopRecommendations(recs, "free", undefined, 2);
      expect(top.length).toBe(2);
    });

    it("returns recommendations sorted by rank", () => {
      const top = getTopRecommendations(recs);
      // Very high impact should be first
      expect(top[0].id).toBe(3);
    });
  });

  describe("filterRecommendationsByCategory", () => {
    const recs = [
      createBaseRecommendation({ id: 1, category: "budget" }),
      createBaseRecommendation({ id: 2, category: "targeting" }),
      createBaseRecommendation({ id: 3, category: "budget" }),
    ];

    it("filters by category", () => {
      const budgetRecs = filterRecommendationsByCategory(recs, "budget");
      expect(budgetRecs.length).toBe(2);
      expect(budgetRecs.every(r => r.category === "budget")).toBe(true);
    });

    it("returns empty array for non-matching category", () => {
      const timingRecs = filterRecommendationsByCategory(recs, "timing");
      expect(timingRecs.length).toBe(0);
    });
  });

  describe("filterRecommendationsByUrgency", () => {
    it("filters by urgency", () => {
      const recs = [
        createBaseRecommendation({ id: 1, category: "budget" }), // becomes high urgency
        createBaseRecommendation({ id: 2, category: "timing" }), // becomes low urgency
        createBaseRecommendation({ id: 3, category: "creative" }), // becomes medium urgency
      ];

      // First enhance to add urgency field
      const enhanced = enhanceRecommendationsV2(recs, "free", {
        spend: 1000,
        roas: 0.5,
      });

      const highUrgency = filterRecommendationsByUrgency(enhanced, "high");
      expect(highUrgency.length).toBe(1);
      expect(highUrgency[0].urgency).toBe("high");
    });
  });
});
