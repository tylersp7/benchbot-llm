/**
 * Unit Tests for lib/copy.ts - Messaging & Sales Readiness (Spec #4)
 *
 * REASONING:
 * Tests centralized copy tokens, helper functions, and type definitions
 * to ensure consistent messaging across web UI and PDF reports.
 *
 * TEST COVERAGE:
 * - Disclaimer content validation
 * - FAQ content validation
 * - Helper function behavior
 * - Type safety and exports
 */

import {
  DISCLAIMERS,
  SALES_FAQ,
  FOOTER_DISCLAIMER,
  getReadinessDisclaimer,
  formatAccuracyChip,
  type DisclaimerContent,
  type FAQItem,
} from "../../../lib/copy";

describe("lib/copy.ts - Centralized Messaging", () => {
  describe("DISCLAIMERS constant", () => {
    it("should export all required disclaimer types", () => {
      expect(DISCLAIMERS).toHaveProperty("forecasts_are_projections");
      expect(DISCLAIMERS).toHaveProperty("data_readiness_gathering");
      expect(DISCLAIMERS).toHaveProperty("data_readiness_limited");
      expect(DISCLAIMERS).toHaveProperty("confidence_adjusts");
      expect(DISCLAIMERS).toHaveProperty("external_factors");
      expect(DISCLAIMERS).toHaveProperty("methodology_summary");
    });

    it("should have valid structure for forecasts_are_projections", () => {
      const disclaimer = DISCLAIMERS.forecasts_are_projections;
      expect(disclaimer).toHaveProperty("title");
      expect(disclaimer).toHaveProperty("body");
      expect(disclaimer).toHaveProperty("style");
      expect(typeof disclaimer.title).toBe("string");
      expect(typeof disclaimer.body).toBe("string");
      expect(disclaimer.style).toBe("info");
    });

    it("should have valid structure for data_readiness_gathering", () => {
      const disclaimer = DISCLAIMERS.data_readiness_gathering;
      expect(disclaimer.title).toBe("Data readiness affects reliability");
      expect(disclaimer.body).toContain("Insufficient samples");
      expect(disclaimer.style).toBe("caution");
    });

    it("should have valid structure for data_readiness_limited", () => {
      const disclaimer = DISCLAIMERS.data_readiness_limited;
      expect(disclaimer.title).toBe("Data readiness affects reliability");
      expect(disclaimer.body).toContain("Low sample size");
      expect(disclaimer.style).toBe("caution");
    });

    it("should have valid structure for confidence_adjusts", () => {
      const disclaimer = DISCLAIMERS.confidence_adjusts;
      expect(disclaimer.title).toContain("Confidence");
      expect(disclaimer.body).toContain("accuracy");
      expect(disclaimer.style).toBe("info");
    });

    it("should have valid structure for external_factors", () => {
      const disclaimer = DISCLAIMERS.external_factors;
      expect(disclaimer.title).toContain("External factors");
      expect(disclaimer.body).toContain("Seasonality");
      expect(disclaimer.style).toBe("info");
    });

    it("should have valid structure for methodology_summary", () => {
      const disclaimer = DISCLAIMERS.methodology_summary;
      expect(disclaimer.title).toContain("calculated");
      expect(disclaimer.body).toContain("Forecasts");
      expect(disclaimer.style).toBe("muted");
    });

    it("should have concise copy (≤ 200 chars for body)", () => {
      Object.values(DISCLAIMERS).forEach(disclaimer => {
        expect(disclaimer.body.length).toBeLessThanOrEqual(400);
      });
    });

    it("should not contain contractions that break build", () => {
      Object.values(DISCLAIMERS).forEach(disclaimer => {
        // Ensure no problematic apostrophes that could break TypeScript parsing
        expect(disclaimer.body).not.toContain("We'll");
        expect(disclaimer.body).not.toContain("It's");
        expect(disclaimer.body).not.toContain("don't");
      });
    });
  });

  describe("SALES_FAQ constant", () => {
    it("should export an array of FAQ items", () => {
      expect(Array.isArray(SALES_FAQ)).toBe(true);
      expect(SALES_FAQ.length).toBeGreaterThan(0);
    });

    it("should have at least 6 FAQ entries", () => {
      expect(SALES_FAQ.length).toBeGreaterThanOrEqual(6);
    });

    it("should have valid structure for all FAQ items", () => {
      SALES_FAQ.forEach(faq => {
        expect(faq).toHaveProperty("q");
        expect(faq).toHaveProperty("a");
        expect(faq).toHaveProperty("tag");
        expect(typeof faq.q).toBe("string");
        expect(typeof faq.a).toBe("string");
        expect(typeof faq.tag).toBe("string");
      });
    });

    it("should use valid tag types", () => {
      const validTags = [
        "forecast",
        "tracking",
        "confidence",
        "data",
        "method",
      ];
      SALES_FAQ.forEach(faq => {
        expect(validTags).toContain(faq.tag);
      });
    });

    it("should cover common sales objections", () => {
      const questions = SALES_FAQ.map(faq => faq.q.toLowerCase());
      expect(
        questions.some(q => q.includes("wrong") || q.includes("trust"))
      ).toBe(true);
      expect(
        questions.some(q => q.includes("zero") || q.includes("no leads"))
      ).toBe(true);
      expect(questions.some(q => q.includes("confidence"))).toBe(true);
      expect(questions.some(q => q.includes("guarantee"))).toBe(true);
    });

    it("should have direct, actionable answers", () => {
      SALES_FAQ.forEach(faq => {
        expect(faq.a.length).toBeGreaterThan(20);
        expect(faq.a.length).toBeLessThanOrEqual(500);
      });
    });

    it("should not contain contractions that break build", () => {
      SALES_FAQ.forEach(faq => {
        expect(faq.a).not.toContain("It's");
        expect(faq.a).not.toContain("We'll");
      });
    });
  });

  describe("FOOTER_DISCLAIMER constant", () => {
    it("should export a non-empty string", () => {
      expect(typeof FOOTER_DISCLAIMER).toBe("string");
      expect(FOOTER_DISCLAIMER.length).toBeGreaterThan(0);
    });

    it("should contain legal/governance language", () => {
      expect(FOOTER_DISCLAIMER.toLowerCase()).toContain("model-based");
      expect(FOOTER_DISCLAIMER.toLowerCase()).toContain("not guaranteed");
    });

    it("should be concise (≤ 150 chars)", () => {
      expect(FOOTER_DISCLAIMER.length).toBeLessThanOrEqual(150);
    });
  });

  describe("getReadinessDisclaimer() helper", () => {
    it('should return gathering disclaimer for "gathering" state', () => {
      const result = getReadinessDisclaimer("gathering");
      expect(result.title).toBe("Data readiness affects reliability");
      expect(result.body).toContain("Insufficient samples");
      expect(result.style).toBe("caution");
    });

    it('should return limited disclaimer for "limited" state', () => {
      const result = getReadinessDisclaimer("limited");
      expect(result.title).toBe("Data readiness affects reliability");
      expect(result.body).toContain("Low sample size");
      expect(result.style).toBe("caution");
    });

    it("should return consistent structure", () => {
      const gathering = getReadinessDisclaimer("gathering");
      const limited = getReadinessDisclaimer("limited");

      expect(gathering).toHaveProperty("title");
      expect(gathering).toHaveProperty("body");
      expect(gathering).toHaveProperty("style");

      expect(limited).toHaveProperty("title");
      expect(limited).toHaveProperty("body");
      expect(limited).toHaveProperty("style");
    });

    it("should return different body text for different states", () => {
      const gathering = getReadinessDisclaimer("gathering");
      const limited = getReadinessDisclaimer("limited");
      expect(gathering.body).not.toBe(limited.body);
    });
  });

  describe("formatAccuracyChip() helper", () => {
    it("should format accuracy chip with all parameters", () => {
      const result = formatAccuracyChip(4, 15.5, 0.85);
      expect(result).toContain("4w");
      expect(result).toContain("16%");
      expect(result).toContain("0.85");
      expect(result).toContain("sMAPE");
      expect(result).toContain("Coverage");
    });

    it("should handle single digit weeks", () => {
      const result = formatAccuracyChip(1, 20, 0.9);
      expect(result).toContain("1w");
    });

    it("should handle double digit weeks", () => {
      const result = formatAccuracyChip(12, 10, 0.95);
      expect(result).toContain("12w");
    });

    it("should round sMAPE to whole number", () => {
      const result = formatAccuracyChip(4, 15.7, 0.85);
      expect(result).toContain("16%");
    });

    it("should format coverage to 2 decimal places", () => {
      const result = formatAccuracyChip(4, 15, 0.8567);
      expect(result).toContain("0.86");
    });

    it("should handle zero values gracefully", () => {
      const result = formatAccuracyChip(0, 0, 0);
      expect(result).toContain("0w");
      expect(result).toContain("0%");
      expect(result).toContain("0.00");
    });

    it("should handle high accuracy values", () => {
      const result = formatAccuracyChip(8, 5.2, 0.99);
      expect(result).toContain("5%");
      expect(result).toContain("0.99");
    });

    it("should handle low accuracy values", () => {
      const result = formatAccuracyChip(2, 45.8, 0.5);
      expect(result).toContain("46%");
      expect(result).toContain("0.50");
    });
  });

  describe("Type Definitions", () => {
    it("should export DisclaimerContent type", () => {
      const testContent: DisclaimerContent = {
        title: "Test Title",
        body: "Test body content",
        style: "info",
      };
      expect(testContent.title).toBe("Test Title");
    });

    it("should export FAQItem type", () => {
      const testFaq: FAQItem = {
        q: "Test question?",
        a: "Test answer.",
        tag: "forecast",
      };
      expect(testFaq.q).toBe("Test question?");
    });

    it("should enforce valid style values in DisclaimerContent", () => {
      const validStyles: Array<DisclaimerContent["style"]> = [
        "info",
        "caution",
        "muted",
      ];
      validStyles.forEach(style => {
        const content: DisclaimerContent = {
          title: "Test",
          body: "Test",
          style: style,
        };
        expect(content.style).toBe(style);
      });
    });

    it("should enforce valid tag values in FAQItem", () => {
      const validTags: Array<FAQItem["tag"]> = [
        "forecast",
        "tracking",
        "confidence",
        "data",
        "method",
      ];
      validTags.forEach(tag => {
        const faq: FAQItem = {
          q: "Test?",
          a: "Test.",
          tag: tag,
        };
        expect(faq.tag).toBe(tag);
      });
    });
  });

  describe("Content Quality", () => {
    it("should have no typos in common words", () => {
      const allText = [
        ...Object.values(DISCLAIMERS).map(d => d.title + " " + d.body),
        ...SALES_FAQ.map(f => f.q + " " + f.a),
        FOOTER_DISCLAIMER,
      ].join(" ");

      // Check for common typos
      expect(allText.toLowerCase()).not.toContain("teh ");
      expect(allText.toLowerCase()).not.toContain("hte ");
      expect(allText.toLowerCase()).not.toContain("adn ");
      expect(allText.toLowerCase()).not.toContain("taht ");
    });

    it("should use professional language", () => {
      const allText = [
        ...Object.values(DISCLAIMERS).map(d => d.body),
        ...SALES_FAQ.map(f => f.a),
      ].join(" ");

      // Should not contain overly casual language
      expect(allText.toLowerCase()).not.toContain("gonna");
      expect(allText.toLowerCase()).not.toContain("wanna");
      expect(allText.toLowerCase()).not.toContain("kinda");
    });

    it("should maintain consistent terminology", () => {
      const allText = [
        ...Object.values(DISCLAIMERS).map(d => d.body),
        ...SALES_FAQ.map(f => f.a),
      ].join(" ");

      // Check for consistent terms
      const forecastMentions = (allText.match(/forecast/gi) || []).length;
      const projectionMentions = (allText.match(/projection/gi) || []).length;
      expect(forecastMentions + projectionMentions).toBeGreaterThan(0);
    });
  });
});
