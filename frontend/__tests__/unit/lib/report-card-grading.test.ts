/**
 * Report Card Grading Engine Tests
 *
 * Tests for the weekly performance grading algorithm.
 */

import {
  scoreToGrade,
  calculateEfficiencyScore,
  calculateVolumeScore,
  calculateWasteScore,
  calculateStabilityScore,
  calculateComponentScores,
  calculateOverallScore,
  generateWhatChanged,
  generateRecommendations,
  calculateWoWChanges,
  SCORE_WEIGHTS,
  GRADE_BOUNDARIES,
} from "@/lib/server/report-card-grading";
import type {
  WeekOverWeekChange,
  WeeklyMetrics,
} from "@/lib/server/report-card-grading";

describe("Report Card Grading Engine", () => {
  describe("scoreToGrade", () => {
    it("returns A for scores 90 and above", () => {
      expect(scoreToGrade(90)).toBe("A");
      expect(scoreToGrade(95)).toBe("A");
      expect(scoreToGrade(100)).toBe("A");
    });

    it("returns B for scores 80-89", () => {
      expect(scoreToGrade(80)).toBe("B");
      expect(scoreToGrade(85)).toBe("B");
      expect(scoreToGrade(89)).toBe("B");
    });

    it("returns C for scores 70-79", () => {
      expect(scoreToGrade(70)).toBe("C");
      expect(scoreToGrade(75)).toBe("C");
      expect(scoreToGrade(79)).toBe("C");
    });

    it("returns D for scores 60-69", () => {
      expect(scoreToGrade(60)).toBe("D");
      expect(scoreToGrade(65)).toBe("D");
      expect(scoreToGrade(69)).toBe("D");
    });

    it("returns F for scores below 60", () => {
      expect(scoreToGrade(59)).toBe("F");
      expect(scoreToGrade(30)).toBe("F");
      expect(scoreToGrade(0)).toBe("F");
    });
  });

  describe("calculateEfficiencyScore", () => {
    it("returns baseline score (70) when no changes", () => {
      const changes: WeekOverWeekChange = {
        spendChangePct: null,
        conversionsChangePct: null,
        cpaChangePct: null,
        roasChangePct: null,
      };
      expect(calculateEfficiencyScore(changes)).toBe(70);
    });

    it("increases score when CPA decreases", () => {
      const changes: WeekOverWeekChange = {
        spendChangePct: 0,
        conversionsChangePct: 0,
        cpaChangePct: -0.1, // 10% CPA decrease
        roasChangePct: null,
      };
      expect(calculateEfficiencyScore(changes)).toBeGreaterThan(70);
    });

    it("increases score when ROAS increases", () => {
      const changes: WeekOverWeekChange = {
        spendChangePct: 0,
        conversionsChangePct: 0,
        cpaChangePct: null,
        roasChangePct: 0.1, // 10% ROAS increase
      };
      expect(calculateEfficiencyScore(changes)).toBeGreaterThan(70);
    });

    it("decreases score when CPA increases", () => {
      const changes: WeekOverWeekChange = {
        spendChangePct: 0,
        conversionsChangePct: 0,
        cpaChangePct: 0.2, // 20% CPA increase
        roasChangePct: null,
      };
      expect(calculateEfficiencyScore(changes)).toBeLessThan(70);
    });

    it("decreases score when ROAS decreases", () => {
      const changes: WeekOverWeekChange = {
        spendChangePct: 0,
        conversionsChangePct: 0,
        cpaChangePct: null,
        roasChangePct: -0.2, // 20% ROAS decrease
      };
      expect(calculateEfficiencyScore(changes)).toBeLessThan(70);
    });

    it("caps score between 0 and 100", () => {
      const extremeGood: WeekOverWeekChange = {
        spendChangePct: 0,
        conversionsChangePct: 0,
        cpaChangePct: -0.5, // 50% CPA decrease
        roasChangePct: 0.5, // 50% ROAS increase
      };
      expect(calculateEfficiencyScore(extremeGood)).toBeLessThanOrEqual(100);

      const extremeBad: WeekOverWeekChange = {
        spendChangePct: 0,
        conversionsChangePct: 0,
        cpaChangePct: 0.5, // 50% CPA increase
        roasChangePct: -0.5, // 50% ROAS decrease
      };
      expect(calculateEfficiencyScore(extremeBad)).toBeGreaterThanOrEqual(0);
    });
  });

  describe("calculateVolumeScore", () => {
    it("returns baseline score (70) when no changes", () => {
      const changes: WeekOverWeekChange = {
        spendChangePct: null,
        conversionsChangePct: null,
        cpaChangePct: null,
        roasChangePct: null,
      };
      expect(calculateVolumeScore(changes)).toBe(70);
    });

    it("increases score when conversions grow", () => {
      const changes: WeekOverWeekChange = {
        spendChangePct: 0,
        conversionsChangePct: 0.15, // 15% conversion increase
        cpaChangePct: null,
        roasChangePct: null,
      };
      expect(calculateVolumeScore(changes)).toBeGreaterThan(70);
    });

    it("gives bonus when conversions grow without spend increase", () => {
      const changes: WeekOverWeekChange = {
        spendChangePct: -0.05, // Spend down 5%
        conversionsChangePct: 0.1, // Conversions up 10%
        cpaChangePct: null,
        roasChangePct: null,
      };
      expect(calculateVolumeScore(changes)).toBeGreaterThan(80);
    });

    it("reduces bonus when spend grows faster than conversions", () => {
      const efficientGrowth: WeekOverWeekChange = {
        spendChangePct: 0.05,
        conversionsChangePct: 0.1, // Conversions grow faster
        cpaChangePct: null,
        roasChangePct: null,
      };

      const inefficientGrowth: WeekOverWeekChange = {
        spendChangePct: 0.2, // Spend grows faster
        conversionsChangePct: 0.1,
        cpaChangePct: null,
        roasChangePct: null,
      };

      expect(calculateVolumeScore(efficientGrowth)).toBeGreaterThan(
        calculateVolumeScore(inefficientGrowth)
      );
    });
  });

  describe("calculateWasteScore", () => {
    it("returns baseline score (70) when no changes", () => {
      const changes: WeekOverWeekChange = {
        spendChangePct: null,
        conversionsChangePct: null,
        cpaChangePct: null,
        roasChangePct: null,
      };
      expect(calculateWasteScore(changes)).toBe(70);
    });

    it("decreases score when spend up but conversions flat", () => {
      const changes: WeekOverWeekChange = {
        spendChangePct: 0.2, // 20% spend increase
        conversionsChangePct: 0, // Flat conversions
        cpaChangePct: null,
        roasChangePct: null,
      };
      expect(calculateWasteScore(changes)).toBeLessThan(70);
    });

    it("increases score when spend down but conversions stable", () => {
      const changes: WeekOverWeekChange = {
        spendChangePct: -0.15, // 15% spend decrease
        conversionsChangePct: 0, // Stable conversions
        cpaChangePct: null,
        roasChangePct: null,
      };
      expect(calculateWasteScore(changes)).toBeGreaterThan(70);
    });

    it("heavily penalizes extreme waste", () => {
      const extremeWaste: WeekOverWeekChange = {
        spendChangePct: 0.35, // 35% spend increase
        conversionsChangePct: -0.1, // 10% conversion decline
        cpaChangePct: null,
        roasChangePct: null,
      };
      expect(calculateWasteScore(extremeWaste)).toBeLessThan(50);
    });
  });

  describe("calculateStabilityScore", () => {
    it("returns high baseline score (85) when no changes", () => {
      const changes: WeekOverWeekChange = {
        spendChangePct: null,
        conversionsChangePct: null,
        cpaChangePct: null,
        roasChangePct: null,
      };
      expect(calculateStabilityScore(changes)).toBe(85);
    });

    it("remains high for small changes", () => {
      const smallChanges: WeekOverWeekChange = {
        spendChangePct: 0.05, // 5% change
        conversionsChangePct: -0.03,
        cpaChangePct: 0.02,
        roasChangePct: -0.04,
      };
      expect(calculateStabilityScore(smallChanges)).toBeGreaterThan(80);
    });

    it("decreases for extreme changes", () => {
      const extremeChanges: WeekOverWeekChange = {
        spendChangePct: 0.4, // 40% change
        conversionsChangePct: -0.35,
        cpaChangePct: 0.5,
        roasChangePct: -0.45,
      };
      expect(calculateStabilityScore(extremeChanges)).toBeLessThan(60);
    });
  });

  describe("calculateOverallScore", () => {
    it("weights efficiency at 40%", () => {
      expect(SCORE_WEIGHTS.efficiency).toBe(0.4);
    });

    it("weights volume at 20%", () => {
      expect(SCORE_WEIGHTS.volume).toBe(0.2);
    });

    it("weights waste at 20%", () => {
      expect(SCORE_WEIGHTS.waste).toBe(0.2);
    });

    it("weights stability at 20%", () => {
      expect(SCORE_WEIGHTS.stability).toBe(0.2);
    });

    it("sums weights to 100%", () => {
      const totalWeight =
        SCORE_WEIGHTS.efficiency +
        SCORE_WEIGHTS.volume +
        SCORE_WEIGHTS.waste +
        SCORE_WEIGHTS.stability;
      expect(totalWeight).toBe(1);
    });

    it("calculates weighted average correctly", () => {
      const components = {
        efficiencyScore: 80,
        volumeScore: 70,
        wasteScore: 60,
        stabilityScore: 90,
      };

      const expected =
        80 * 0.4 + // efficiency
        70 * 0.2 + // volume
        60 * 0.2 + // waste
        90 * 0.2; // stability

      expect(calculateOverallScore(components)).toBe(Math.round(expected));
    });
  });

  describe("generateWhatChanged", () => {
    const baseMetrics: WeeklyMetrics = {
      totalSpend: 10000,
      totalConversions: 100,
      avgCpa: 100,
      avgRoas: 2.5,
      totalImpressions: 100000,
      totalClicks: 5000,
    };

    it("returns at most 3 items", () => {
      const changes: WeekOverWeekChange = {
        spendChangePct: 0.2,
        conversionsChangePct: 0.15,
        cpaChangePct: -0.1,
        roasChangePct: 0.2,
      };
      const items = generateWhatChanged(changes, baseMetrics);
      expect(items.length).toBeLessThanOrEqual(3);
    });

    it("prioritizes improvements first", () => {
      const changes: WeekOverWeekChange = {
        spendChangePct: 0.2, // neutral
        conversionsChangePct: 0.15, // improvement
        cpaChangePct: 0.25, // decline
        roasChangePct: 0.2, // improvement
      };
      const items = generateWhatChanged(changes, baseMetrics);

      const types = items.map(i => i.type);
      const improvementIndex = types.indexOf("improvement");
      const declineIndex = types.indexOf("decline");

      if (improvementIndex !== -1 && declineIndex !== -1) {
        expect(improvementIndex).toBeLessThan(declineIndex);
      }
    });

    it("returns neutral message when nothing changed significantly", () => {
      const changes: WeekOverWeekChange = {
        spendChangePct: 0.02,
        conversionsChangePct: -0.01,
        cpaChangePct: 0.03,
        roasChangePct: -0.02,
      };
      const items = generateWhatChanged(changes, baseMetrics);
      expect(items[0].type).toBe("neutral");
      expect(items[0].message).toContain("stable");
    });

    it("detects CPA improvements", () => {
      const changes: WeekOverWeekChange = {
        spendChangePct: 0,
        conversionsChangePct: 0,
        cpaChangePct: -0.15, // 15% CPA decrease
        roasChangePct: null,
      };
      const items = generateWhatChanged(changes, baseMetrics);
      const cpaItem = items.find(i => i.message.includes("CPA"));
      expect(cpaItem).toBeDefined();
      expect(cpaItem?.type).toBe("improvement");
    });

    it("detects ROAS declines", () => {
      const changes: WeekOverWeekChange = {
        spendChangePct: 0,
        conversionsChangePct: 0,
        cpaChangePct: null,
        roasChangePct: -0.2, // 20% ROAS decrease
      };
      const items = generateWhatChanged(changes, baseMetrics);
      const roasItem = items.find(i => i.message.includes("ROAS"));
      expect(roasItem).toBeDefined();
      expect(roasItem?.type).toBe("decline");
    });
  });

  describe("generateRecommendations", () => {
    const neutralChanges: WeekOverWeekChange = {
      spendChangePct: 0,
      conversionsChangePct: 0,
      cpaChangePct: 0,
      roasChangePct: 0,
    };

    it("returns at most 3 recommendations", () => {
      const lowScores = {
        efficiencyScore: 40,
        volumeScore: 40,
        wasteScore: 40,
        stabilityScore: 40,
      };
      const badChanges: WeekOverWeekChange = {
        spendChangePct: 0.3,
        conversionsChangePct: -0.2,
        cpaChangePct: 0.25,
        roasChangePct: -0.2,
      };

      const recs = generateRecommendations(lowScores, badChanges, "pro");
      expect(recs.length).toBeLessThanOrEqual(3);
    });

    it("recommends reviewing high-CPA campaigns when efficiency is low", () => {
      const lowEfficiency = {
        efficiencyScore: 50,
        volumeScore: 70,
        wasteScore: 70,
        stabilityScore: 70,
      };
      const badCpa: WeekOverWeekChange = {
        spendChangePct: 0,
        conversionsChangePct: 0,
        cpaChangePct: 0.2, // 20% CPA increase
        roasChangePct: null,
      };

      const recs = generateRecommendations(lowEfficiency, badCpa, "pro");
      const cpaRec = recs.find(r => r.title.toLowerCase().includes("cpa"));
      expect(cpaRec).toBeDefined();
    });

    it("recommends cutting waste when waste score is low", () => {
      const highWaste = {
        efficiencyScore: 70,
        volumeScore: 70,
        wasteScore: 45,
        stabilityScore: 70,
      };

      const recs = generateRecommendations(highWaste, neutralChanges, "pro");
      const wasteRec = recs.find(r => r.title.toLowerCase().includes("waste"));
      expect(wasteRec).toBeDefined();
    });

    it("locks recommendations for free tier", () => {
      const lowScores = {
        efficiencyScore: 50,
        volumeScore: 50,
        wasteScore: 50,
        stabilityScore: 50,
      };
      const badChanges: WeekOverWeekChange = {
        spendChangePct: 0.2,
        conversionsChangePct: -0.1,
        cpaChangePct: 0.15,
        roasChangePct: -0.15,
      };

      const freeRecs = generateRecommendations(lowScores, badChanges, "free");
      const proRecs = generateRecommendations(lowScores, badChanges, "pro");

      const freeLocked = freeRecs.filter(r => r.locked).length;
      const proLocked = proRecs.filter(r => r.locked).length;

      expect(freeLocked).toBeGreaterThan(proLocked);
    });

    it("suggests continuing when scores are good", () => {
      const goodScores = {
        efficiencyScore: 85,
        volumeScore: 85,
        wasteScore: 85,
        stabilityScore: 85,
      };

      const recs = generateRecommendations(goodScores, neutralChanges, "pro");
      const continueRec = recs.find(r =>
        r.title.toLowerCase().includes("continue")
      );
      expect(continueRec).toBeDefined();
    });
  });

  describe("calculateWoWChanges", () => {
    const currentMetrics: WeeklyMetrics = {
      totalSpend: 10000,
      totalConversions: 100,
      avgCpa: 100,
      avgRoas: 2.5,
      totalImpressions: 100000,
      totalClicks: 5000,
    };

    it("returns null changes when no previous data", () => {
      const changes = calculateWoWChanges(currentMetrics, null);
      expect(changes.spendChangePct).toBeNull();
      expect(changes.conversionsChangePct).toBeNull();
    });

    it("returns null changes when previous spend below threshold", () => {
      const lowPrevious: WeeklyMetrics = {
        totalSpend: 50, // Below 100 threshold
        totalConversions: 5,
        avgCpa: 10,
        avgRoas: 1.0,
        totalImpressions: 1000,
        totalClicks: 100,
      };

      const changes = calculateWoWChanges(currentMetrics, lowPrevious);
      expect(changes.spendChangePct).toBeNull();
    });

    it("calculates percentage changes correctly", () => {
      const previousMetrics: WeeklyMetrics = {
        totalSpend: 8000,
        totalConversions: 80,
        avgCpa: 100,
        avgRoas: 2.0,
        totalImpressions: 80000,
        totalClicks: 4000,
      };

      const changes = calculateWoWChanges(currentMetrics, previousMetrics);

      expect(changes.spendChangePct).toBeCloseTo(0.25); // 25% increase
      expect(changes.conversionsChangePct).toBeCloseTo(0.25); // 25% increase
      expect(changes.cpaChangePct).toBeCloseTo(0); // No change
      expect(changes.roasChangePct).toBeCloseTo(0.25); // 25% increase
    });
  });

  describe("Grade Boundaries", () => {
    it("has correct A boundary", () => {
      expect(GRADE_BOUNDARIES.A).toBe(90);
    });

    it("has correct B boundary", () => {
      expect(GRADE_BOUNDARIES.B).toBe(80);
    });

    it("has correct C boundary", () => {
      expect(GRADE_BOUNDARIES.C).toBe(70);
    });

    it("has correct D boundary", () => {
      expect(GRADE_BOUNDARIES.D).toBe(60);
    });

    it("has F starting at 0", () => {
      expect(GRADE_BOUNDARIES.F).toBe(0);
    });
  });
});
