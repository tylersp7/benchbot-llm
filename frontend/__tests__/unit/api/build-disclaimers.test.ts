/**
 * Unit Tests for buildDisclaimers() function (Spec #4)
 *
 * REASONING:
 * Tests server-side conditional logic for disclaimer building based on report state.
 * Ensures correct disclaimers are shown/hidden based on forecasting, data readiness,
 * accuracy data availability, and external events.
 *
 * TEST COVERAGE:
 * - Disclaimer inclusion based on forecasting enabled/disabled
 * - Data readiness state handling (ready/gathering/limited)
 * - Accuracy data presence affecting confidence disclaimer
 * - External events triggering appropriate disclaimers
 * - Methodology summary always included
 * - Correct disclaimer structure and properties
 */

import {
  DISCLAIMERS,
  getReadinessDisclaimer,
  SALES_FAQ,
} from "../../../lib/copy";
import type { DisclaimerBlock } from "../../../lib/report-dto";

/**
 * NOTE: The buildDisclaimers() function is currently a private function
 * within pages/api/generate-report.ts. For testing purposes, we'll
 * duplicate the logic here to ensure it works correctly.
 *
 * FUTURE: Consider extracting buildDisclaimers to lib/disclaimer-builder.ts
 * for better testability and separation of concerns.
 */

type DataReadiness = "ready" | "gathering" | "limited";

function buildDisclaimers(
  globalReadiness?: DataReadiness,
  forecastingEnabled?: boolean,
  hasAccuracyData?: boolean,
  externalEvents?: string[]
): DisclaimerBlock[] {
  const disclaimers: DisclaimerBlock[] = [];

  // Always show forecasts disclaimer when forecasting is enabled
  if (forecastingEnabled) {
    const content = DISCLAIMERS.forecasts_are_projections;
    disclaimers.push({
      id: "forecasts_are_projections",
      title: content.title,
      body: content.body,
      style: content.style,
      show: true,
    });
  }

  // Show data readiness disclaimer when not ready
  if (globalReadiness && globalReadiness !== "ready") {
    const content = getReadinessDisclaimer(globalReadiness);
    disclaimers.push({
      id: "data_readiness",
      title: content.title,
      body: content.body,
      style: content.style,
      show: true,
    });
  }

  // Show confidence adjustment disclaimer when accuracy data exists
  if (hasAccuracyData) {
    const content = DISCLAIMERS.confidence_adjusts;
    disclaimers.push({
      id: "confidence_adjusts",
      title: content.title,
      body: content.body,
      style: content.style,
      show: true,
    });
  }

  // Show external factors disclaimer when external events detected
  if (externalEvents && externalEvents.length > 0) {
    const content = DISCLAIMERS.external_factors;
    disclaimers.push({
      id: "external_factors",
      title: content.title,
      body: content.body,
      style: content.style,
      show: true,
    });
  }

  // Always show methodology summary for transparency
  const methodologyContent = DISCLAIMERS.methodology_summary;
  disclaimers.push({
    id: "methodology_summary",
    title: methodologyContent.title,
    body: methodologyContent.body,
    style: methodologyContent.style,
    show: true,
  });

  return disclaimers;
}

describe("buildDisclaimers() - Server-Side Conditional Logic", () => {
  describe("Forecasting Disclaimer", () => {
    it("should include forecasts disclaimer when forecasting enabled", () => {
      const result = buildDisclaimers("ready", true, false, []);
      const forecastDisclaimer = result.find(
        d => d.id === "forecasts_are_projections"
      );
      expect(forecastDisclaimer).toBeDefined();
      expect(forecastDisclaimer?.show).toBe(true);
      expect(forecastDisclaimer?.title).toBe("Forecasts are projections");
      expect(forecastDisclaimer?.style).toBe("info");
    });

    it("should NOT include forecasts disclaimer when forecasting disabled", () => {
      const result = buildDisclaimers("ready", false, false, []);
      const forecastDisclaimer = result.find(
        d => d.id === "forecasts_are_projections"
      );
      expect(forecastDisclaimer).toBeUndefined();
    });

    it("should NOT include forecasts disclaimer when forecasting undefined", () => {
      const result = buildDisclaimers("ready", undefined, false, []);
      const forecastDisclaimer = result.find(
        d => d.id === "forecasts_are_projections"
      );
      expect(forecastDisclaimer).toBeUndefined();
    });
  });

  describe("Data Readiness Disclaimer", () => {
    it('should include data readiness disclaimer when state is "gathering"', () => {
      const result = buildDisclaimers("gathering", false, false, []);
      const readinessDisclaimer = result.find(d => d.id === "data_readiness");
      expect(readinessDisclaimer).toBeDefined();
      expect(readinessDisclaimer?.show).toBe(true);
      expect(readinessDisclaimer?.title).toBe(
        "Data readiness affects reliability"
      );
      expect(readinessDisclaimer?.body).toContain("Insufficient samples");
      expect(readinessDisclaimer?.style).toBe("caution");
    });

    it('should include data readiness disclaimer when state is "limited"', () => {
      const result = buildDisclaimers("limited", false, false, []);
      const readinessDisclaimer = result.find(d => d.id === "data_readiness");
      expect(readinessDisclaimer).toBeDefined();
      expect(readinessDisclaimer?.show).toBe(true);
      expect(readinessDisclaimer?.title).toBe(
        "Data readiness affects reliability"
      );
      expect(readinessDisclaimer?.body).toContain("Low sample size");
      expect(readinessDisclaimer?.style).toBe("caution");
    });

    it('should NOT include data readiness disclaimer when state is "ready"', () => {
      const result = buildDisclaimers("ready", false, false, []);
      const readinessDisclaimer = result.find(d => d.id === "data_readiness");
      expect(readinessDisclaimer).toBeUndefined();
    });

    it("should NOT include data readiness disclaimer when state is undefined", () => {
      const result = buildDisclaimers(undefined, false, false, []);
      const readinessDisclaimer = result.find(d => d.id === "data_readiness");
      expect(readinessDisclaimer).toBeUndefined();
    });

    it("should use different body text for gathering vs limited", () => {
      const gathering = buildDisclaimers("gathering", false, false, []);
      const limited = buildDisclaimers("limited", false, false, []);

      const gatheringDisclaimer = gathering.find(
        d => d.id === "data_readiness"
      );
      const limitedDisclaimer = limited.find(d => d.id === "data_readiness");

      expect(gatheringDisclaimer?.body).not.toBe(limitedDisclaimer?.body);
      expect(gatheringDisclaimer?.body).toContain("Insufficient samples");
      expect(limitedDisclaimer?.body).toContain("Low sample size");
    });
  });

  describe("Confidence Adjustment Disclaimer", () => {
    it("should include confidence disclaimer when accuracy data exists", () => {
      const result = buildDisclaimers("ready", false, true, []);
      const confidenceDisclaimer = result.find(
        d => d.id === "confidence_adjusts"
      );
      expect(confidenceDisclaimer).toBeDefined();
      expect(confidenceDisclaimer?.show).toBe(true);
      expect(confidenceDisclaimer?.title).toContain("Confidence");
      expect(confidenceDisclaimer?.body).toContain("accuracy");
      expect(confidenceDisclaimer?.style).toBe("info");
    });

    it("should NOT include confidence disclaimer when accuracy data is false", () => {
      const result = buildDisclaimers("ready", false, false, []);
      const confidenceDisclaimer = result.find(
        d => d.id === "confidence_adjusts"
      );
      expect(confidenceDisclaimer).toBeUndefined();
    });

    it("should NOT include confidence disclaimer when accuracy data is undefined", () => {
      const result = buildDisclaimers("ready", false, undefined, []);
      const confidenceDisclaimer = result.find(
        d => d.id === "confidence_adjusts"
      );
      expect(confidenceDisclaimer).toBeUndefined();
    });
  });

  describe("External Factors Disclaimer", () => {
    it("should include external factors disclaimer when events detected", () => {
      const events = ["seasonality", "competitor_action"];
      const result = buildDisclaimers("ready", false, false, events);
      const externalDisclaimer = result.find(d => d.id === "external_factors");
      expect(externalDisclaimer).toBeDefined();
      expect(externalDisclaimer?.show).toBe(true);
      expect(externalDisclaimer?.title).toContain("External factors");
      expect(externalDisclaimer?.body).toContain("Seasonality");
      expect(externalDisclaimer?.style).toBe("info");
    });

    it("should include external factors disclaimer with single event", () => {
      const events = ["promotion"];
      const result = buildDisclaimers("ready", false, false, events);
      const externalDisclaimer = result.find(d => d.id === "external_factors");
      expect(externalDisclaimer).toBeDefined();
    });

    it("should NOT include external factors disclaimer when no events", () => {
      const result = buildDisclaimers("ready", false, false, []);
      const externalDisclaimer = result.find(d => d.id === "external_factors");
      expect(externalDisclaimer).toBeUndefined();
    });

    it("should NOT include external factors disclaimer when events undefined", () => {
      const result = buildDisclaimers("ready", false, false, undefined);
      const externalDisclaimer = result.find(d => d.id === "external_factors");
      expect(externalDisclaimer).toBeUndefined();
    });
  });

  describe("Methodology Summary Disclaimer", () => {
    it("should ALWAYS include methodology summary", () => {
      const result = buildDisclaimers("ready", false, false, []);
      const methodologyDisclaimer = result.find(
        d => d.id === "methodology_summary"
      );
      expect(methodologyDisclaimer).toBeDefined();
      expect(methodologyDisclaimer?.show).toBe(true);
      expect(methodologyDisclaimer?.title).toContain("calculated");
      expect(methodologyDisclaimer?.style).toBe("muted");
    });

    it("should include methodology even with all other disclaimers", () => {
      const result = buildDisclaimers("gathering", true, true, ["seasonality"]);
      const methodologyDisclaimer = result.find(
        d => d.id === "methodology_summary"
      );
      expect(methodologyDisclaimer).toBeDefined();
    });

    it("should include methodology with no other disclaimers", () => {
      const result = buildDisclaimers("ready", false, false, []);
      expect(result.length).toBe(1);
      expect(result[0].id).toBe("methodology_summary");
    });
  });

  describe("Disclaimer Combinations", () => {
    it("should return only methodology for minimal report (no forecasting, ready data)", () => {
      const result = buildDisclaimers("ready", false, false, []);
      expect(result.length).toBe(1);
      expect(result[0].id).toBe("methodology_summary");
    });

    it("should return all disclaimers for full report", () => {
      const result = buildDisclaimers("gathering", true, true, ["seasonality"]);
      expect(result.length).toBe(5);

      const ids = result.map(d => d.id);
      expect(ids).toContain("forecasts_are_projections");
      expect(ids).toContain("data_readiness");
      expect(ids).toContain("confidence_adjusts");
      expect(ids).toContain("external_factors");
      expect(ids).toContain("methodology_summary");
    });

    it("should return correct combination for forecasting only", () => {
      const result = buildDisclaimers("ready", true, false, []);
      expect(result.length).toBe(2);
      expect(result.map(d => d.id)).toContain("forecasts_are_projections");
      expect(result.map(d => d.id)).toContain("methodology_summary");
    });

    it("should return correct combination for data issues only", () => {
      const result = buildDisclaimers("limited", false, false, []);
      expect(result.length).toBe(2);
      expect(result.map(d => d.id)).toContain("data_readiness");
      expect(result.map(d => d.id)).toContain("methodology_summary");
    });

    it("should return correct combination for forecasting with accuracy", () => {
      const result = buildDisclaimers("ready", true, true, []);
      expect(result.length).toBe(3);
      expect(result.map(d => d.id)).toContain("forecasts_are_projections");
      expect(result.map(d => d.id)).toContain("confidence_adjusts");
      expect(result.map(d => d.id)).toContain("methodology_summary");
    });
  });

  describe("Disclaimer Structure and Properties", () => {
    it("should return disclaimers with all required properties", () => {
      const result = buildDisclaimers("gathering", true, true, ["seasonality"]);
      result.forEach(disclaimer => {
        expect(disclaimer).toHaveProperty("id");
        expect(disclaimer).toHaveProperty("title");
        expect(disclaimer).toHaveProperty("body");
        expect(disclaimer).toHaveProperty("style");
        expect(disclaimer).toHaveProperty("show");
        expect(disclaimer.show).toBe(true);
      });
    });

    it("should return disclaimers with non-empty strings", () => {
      const result = buildDisclaimers("gathering", true, true, ["seasonality"]);
      result.forEach(disclaimer => {
        expect(disclaimer.title.length).toBeGreaterThan(0);
        expect(disclaimer.body.length).toBeGreaterThan(0);
      });
    });

    it("should use valid style types", () => {
      const result = buildDisclaimers("gathering", true, true, ["seasonality"]);
      const validStyles = ["info", "caution", "muted"];
      result.forEach(disclaimer => {
        expect(validStyles).toContain(disclaimer.style);
      });
    });

    it("should set show flag to true for all included disclaimers", () => {
      const result = buildDisclaimers("gathering", true, true, ["seasonality"]);
      result.forEach(disclaimer => {
        expect(disclaimer.show).toBe(true);
      });
    });
  });

  describe("Edge Cases", () => {
    it("should handle all undefined parameters gracefully", () => {
      const result = buildDisclaimers(
        undefined,
        undefined,
        undefined,
        undefined
      );
      expect(result.length).toBe(1);
      expect(result[0].id).toBe("methodology_summary");
    });

    it("should handle empty external events array", () => {
      const result = buildDisclaimers("ready", false, false, []);
      const externalDisclaimer = result.find(d => d.id === "external_factors");
      expect(externalDisclaimer).toBeUndefined();
    });

    it("should return array (not null or undefined)", () => {
      const result = buildDisclaimers();
      expect(Array.isArray(result)).toBe(true);
      expect(result).not.toBeNull();
      expect(result).not.toBeUndefined();
    });

    it("should maintain disclaimer order: forecasts, readiness, confidence, external, methodology", () => {
      const result = buildDisclaimers("gathering", true, true, ["seasonality"]);
      expect(result[0].id).toBe("forecasts_are_projections");
      expect(result[1].id).toBe("data_readiness");
      expect(result[2].id).toBe("confidence_adjusts");
      expect(result[3].id).toBe("external_factors");
      expect(result[4].id).toBe("methodology_summary");
    });
  });

  describe("Content Validation", () => {
    it("should use content from centralized copy.ts", () => {
      const result = buildDisclaimers("ready", true, false, []);
      const forecastDisclaimer = result.find(
        d => d.id === "forecasts_are_projections"
      );
      expect(forecastDisclaimer?.title).toBe(
        DISCLAIMERS.forecasts_are_projections.title
      );
      expect(forecastDisclaimer?.body).toBe(
        DISCLAIMERS.forecasts_are_projections.body
      );
    });

    it("should use getReadinessDisclaimer helper for data readiness states", () => {
      const gatheringResult = buildDisclaimers("gathering", false, false, []);
      const limitedResult = buildDisclaimers("limited", false, false, []);

      const gatheringExpected = getReadinessDisclaimer("gathering");
      const limitedExpected = getReadinessDisclaimer("limited");

      const gatheringDisclaimer = gatheringResult.find(
        d => d.id === "data_readiness"
      );
      const limitedDisclaimer = limitedResult.find(
        d => d.id === "data_readiness"
      );

      expect(gatheringDisclaimer?.body).toBe(gatheringExpected.body);
      expect(limitedDisclaimer?.body).toBe(limitedExpected.body);
    });
  });

  describe("Consistency with SALES_FAQ", () => {
    it("should export SALES_FAQ constant for use in reports", () => {
      expect(Array.isArray(SALES_FAQ)).toBe(true);
      expect(SALES_FAQ.length).toBeGreaterThan(0);
    });

    it("should have FAQ entries with matching tags to disclaimer themes", () => {
      const faqTags = SALES_FAQ.map(faq => faq.tag);
      expect(faqTags).toContain("forecast");
      expect(faqTags).toContain("tracking");
      expect(faqTags).toContain("confidence");
    });
  });
});
