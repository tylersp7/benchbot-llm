/**
 * @jest-environment jsdom
 */
import {
  track,
  trackServerEvent,
  AnalyticsEvent,
} from "../../../lib/analytics";

describe("Expanded analytics events", () => {
  beforeEach(() => {
    (window as any).analytics = { track: jest.fn() };
    jest.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    delete (window as any).analytics;
  });

  describe("Landing page events", () => {
    it("tracks landing_page_viewed", () => {
      track("landing_page_viewed", {});
      expect((window as any).analytics.track).toHaveBeenCalledWith(
        "landing_page_viewed",
        {}
      );
    });

    it("tracks landing_cta_clicked", () => {
      track("landing_cta_clicked", { cta: "get_started" });
      expect((window as any).analytics.track).toHaveBeenCalledWith(
        "landing_cta_clicked",
        expect.objectContaining({ cta: "get_started" })
      );
    });

    it("tracks sample_report_viewed", () => {
      track("sample_report_viewed", {});
      expect((window as any).analytics.track).toHaveBeenCalledWith(
        "sample_report_viewed",
        {}
      );
    });
  });

  describe("Onboarding events", () => {
    it("tracks onboarding_started", () => {
      track("onboarding_started", { source: "landing" });
      expect((window as any).analytics.track).toHaveBeenCalledWith(
        "onboarding_started",
        expect.objectContaining({ source: "landing" })
      );
    });

    it("tracks onboarding_step_viewed", () => {
      track("onboarding_step_viewed", { step: 1, stepName: "connect_ads" });
      expect((window as any).analytics.track).toHaveBeenCalledWith(
        "onboarding_step_viewed",
        expect.objectContaining({ step: 1, stepName: "connect_ads" })
      );
    });

    it("tracks onboarding_step_completed", () => {
      track("onboarding_step_completed", { step: 1, stepName: "connect_ads" });
      expect((window as any).analytics.track).toHaveBeenCalledWith(
        "onboarding_step_completed",
        expect.objectContaining({ step: 1 })
      );
    });

    it("tracks onboarding_completed", () => {
      track("onboarding_completed", { totalSteps: 5, duration: 120 });
      expect((window as any).analytics.track).toHaveBeenCalledWith(
        "onboarding_completed",
        expect.objectContaining({ totalSteps: 5 })
      );
    });

    it("tracks onboarding_abandoned", () => {
      track("onboarding_abandoned", { lastStep: 2, reason: "closed" });
      expect((window as any).analytics.track).toHaveBeenCalledWith(
        "onboarding_abandoned",
        expect.objectContaining({ lastStep: 2 })
      );
    });
  });

  describe("OAuth connection events", () => {
    it("tracks oauth_connection_started", () => {
      track("oauth_connection_started", { provider: "google_ads" });
      expect((window as any).analytics.track).toHaveBeenCalledWith(
        "oauth_connection_started",
        expect.objectContaining({ provider: "google_ads" })
      );
    });

    it("tracks oauth_connection_succeeded", () => {
      track("oauth_connection_succeeded", { provider: "meta_ads" });
      expect((window as any).analytics.track).toHaveBeenCalledWith(
        "oauth_connection_succeeded",
        expect.objectContaining({ provider: "meta_ads" })
      );
    });

    it("tracks oauth_connection_failed", () => {
      track("oauth_connection_failed", {
        provider: "linkedin_ads",
        error: "access_denied",
      });
      expect((window as any).analytics.track).toHaveBeenCalledWith(
        "oauth_connection_failed",
        expect.objectContaining({ provider: "linkedin_ads" })
      );
    });

    it("tracks data_source_connected", () => {
      track("data_source_connected", {
        source: "google_ads",
        accountId: "123",
      });
      expect((window as any).analytics.track).toHaveBeenCalledWith(
        "data_source_connected",
        expect.objectContaining({ source: "google_ads" })
      );
    });

    it("tracks data_source_disconnected", () => {
      track("data_source_disconnected", { source: "meta_ads" });
      expect((window as any).analytics.track).toHaveBeenCalledWith(
        "data_source_disconnected",
        expect.objectContaining({ source: "meta_ads" })
      );
    });

    it("tracks data_source_sync_started", () => {
      track("data_source_sync_started", { source: "google_ads" });
      expect((window as any).analytics.track).toHaveBeenCalled();
    });

    it("tracks data_source_sync_completed", () => {
      track("data_source_sync_completed", {
        source: "google_ads",
        recordCount: 500,
      });
      expect((window as any).analytics.track).toHaveBeenCalled();
    });

    it("tracks data_source_sync_failed", () => {
      track("data_source_sync_failed", {
        source: "google_ads",
        error: "rate_limit",
      });
      expect((window as any).analytics.track).toHaveBeenCalled();
    });
  });

  describe("Dashboard events", () => {
    it("tracks dashboard_viewed", () => {
      track("dashboard_viewed", {});
      expect((window as any).analytics.track).toHaveBeenCalledWith(
        "dashboard_viewed",
        {}
      );
    });

    it("tracks simplified_dashboard_viewed", () => {
      track("simplified_dashboard_viewed", {
        widgetCount: 3,
        hasForecasts: true,
      });
      expect((window as any).analytics.track).toHaveBeenCalledWith(
        "simplified_dashboard_viewed",
        expect.objectContaining({ widgetCount: 3 })
      );
    });

    it("tracks forecast_block_viewed", () => {
      track("forecast_block_viewed", {
        sevenDayTrend: "up",
        thirtyDayTrend: "neutral",
      });
      expect((window as any).analytics.track).toHaveBeenCalled();
    });

    it("tracks forecast_confidence_displayed", () => {
      track("forecast_confidence_displayed", { confidence: 85 });
      expect((window as any).analytics.track).toHaveBeenCalled();
    });

    it("tracks recommendation_viewed", () => {
      track("recommendation_viewed", { count: 3, layout: "cards" });
      expect((window as any).analytics.track).toHaveBeenCalledWith(
        "recommendation_viewed",
        expect.objectContaining({ count: 3 })
      );
    });

    it("tracks recommendation_clicked", () => {
      track("recommendation_clicked", {
        recommendationId: 1,
        title: "Increase budget",
      });
      expect((window as any).analytics.track).toHaveBeenCalled();
    });

    it("tracks recommendation_explainability_viewed", () => {
      track("recommendation_explainability_viewed", {
        recommendationId: 1,
        category: "budget",
      });
      expect((window as any).analytics.track).toHaveBeenCalled();
    });

    it("tracks context_chip_clicked", () => {
      track("context_chip_clicked", {
        type: "seasonality",
        label: "Holiday season",
      });
      expect((window as any).analytics.track).toHaveBeenCalledWith(
        "context_chip_clicked",
        expect.objectContaining({ type: "seasonality" })
      );
    });

    it("tracks geo_map_viewed", () => {
      track("geo_map_viewed", { regionCount: 10, metric: "leads" });
      expect((window as any).analytics.track).toHaveBeenCalledWith(
        "geo_map_viewed",
        expect.objectContaining({ regionCount: 10 })
      );
    });

    it("tracks geo_region_clicked", () => {
      track("geo_region_clicked", {
        regionCode: "CA",
        regionName: "California",
      });
      expect((window as any).analytics.track).toHaveBeenCalledWith(
        "geo_region_clicked",
        expect.objectContaining({ regionCode: "CA" })
      );
    });

    it("tracks alert_onboarding_completed", () => {
      track("alert_onboarding_completed", { alertsConfigured: 3 });
      expect((window as any).analytics.track).toHaveBeenCalled();
    });
  });

  describe("User engagement events", () => {
    it("tracks feature_discovered", () => {
      track("feature_discovered", { feature: "geo_map" });
      expect((window as any).analytics.track).toHaveBeenCalled();
    });

    it("tracks help_tooltip_viewed", () => {
      track("help_tooltip_viewed", { topic: "roas" });
      expect((window as any).analytics.track).toHaveBeenCalled();
    });

    it("tracks error_displayed", () => {
      track("error_displayed", {
        errorType: "api_error",
        message: "Failed to load data",
      });
      expect((window as any).analytics.track).toHaveBeenCalled();
    });
  });

  describe("Survey events", () => {
    it("tracks survey_displayed", () => {
      track("survey_displayed", { surveyId: "nps-v1", type: "nps" });
      expect((window as any).analytics.track).toHaveBeenCalledWith(
        "survey_displayed",
        expect.objectContaining({ surveyId: "nps-v1" })
      );
    });

    it("tracks survey_completed", () => {
      track("survey_completed", { surveyId: "nps-v1", rating: 9, type: "nps" });
      expect((window as any).analytics.track).toHaveBeenCalledWith(
        "survey_completed",
        expect.objectContaining({ rating: 9 })
      );
    });

    it("tracks survey_dismissed", () => {
      track("survey_dismissed", { surveyId: "nps-v1" });
      expect((window as any).analytics.track).toHaveBeenCalledWith(
        "survey_dismissed",
        expect.objectContaining({ surveyId: "nps-v1" })
      );
    });
  });

  describe("Server-side events", () => {
    it("logs structured events with timestamp", () => {
      trackServerEvent("geo_map_viewed", { regionCount: 5 });
      expect(console.log).toHaveBeenCalledWith(
        expect.stringContaining("geo_map_viewed")
      );
    });
  });

  describe("Error handling", () => {
    it("does not throw when analytics is unavailable", () => {
      delete (window as any).analytics;
      expect(() => track("dashboard_viewed", {})).not.toThrow();
    });

    it("does not throw when analytics.track is undefined", () => {
      (window as any).analytics = {};
      expect(() => track("dashboard_viewed", {})).not.toThrow();
    });
  });
});
