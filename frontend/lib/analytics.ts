export type AnalyticsEvent =
  // Existing events
  | "csv_upload_started"
  | "csv_upload_failed"
  | "csv_upload_succeeded"
  | "ingest_committed"
  | "forecast_runs_issued"
  | "report_snapshot_succeeded"
  | "report_snapshot_failed"
  | "job_duration_observed"
  // Landing page events
  | "landing_page_viewed"
  | "landing_cta_clicked"
  | "sample_report_viewed"
  // Onboarding events
  | "onboarding_started"
  | "onboarding_step_viewed"
  | "onboarding_step_completed"
  | "onboarding_completed"
  | "onboarding_abandoned"
  // OAuth connection events
  | "oauth_connection_started"
  | "oauth_connection_succeeded"
  | "oauth_connection_failed"
  | "data_source_connected"
  | "data_source_disconnected"
  | "data_source_sync_started"
  | "data_source_sync_completed"
  | "data_source_sync_failed"
  // Dashboard events
  | "dashboard_viewed"
  | "simplified_dashboard_viewed"
  | "forecast_block_viewed"
  | "forecast_confidence_displayed"
  | "recommendation_viewed"
  | "recommendation_clicked"
  | "recommendation_explainability_viewed"
  | "context_chip_clicked"
  | "geo_map_viewed"
  | "geo_region_clicked"
  | "alert_onboarding_completed"
  // User engagement events
  | "feature_discovered"
  | "help_tooltip_viewed"
  | "error_displayed"
  // Survey events
  | "survey_displayed"
  | "survey_completed"
  | "survey_dismissed"
  // Turbo recommendation events
  | "turbo_recommendation_why_clicked"
  | "turbo_recommendation_action_clicked"
  | "turbo_recommendation_dismissed"
  | "turbo_recommendation_upgrade_clicked"
  // Recommendation upgrade events (V2)
  | "recommendation_upgrade_clicked"
  // Weekly tips events
  | "weekly_tips_viewed"
  | "weekly_tips_dismissed"
  | "weekly_tip_clicked"
  | "weekly_tip_why_clicked"
  // Ask analyst events
  | "ask_analyst_opened"
  | "ask_analyst_query_submitted"
  | "ask_analyst_response_received"
  // Pro sidebar events
  | "pro_sidebar_org_switched"
  // Modeling sandbox events
  | "sandbox_parameter_changed"
  | "sandbox_reset"
  | "sandbox_scenario_saved"
  | "sandbox_scenario_exported"
  // Report builder events
  | "report_builder_sections_reordered"
  | "report_builder_section_added"
  | "report_builder_section_removed"
  | "report_builder_logo_uploaded"
  | "report_builder_exported"
  // Tone settings events
  | "tone_settings_viewed"
  | "tone_settings_changed"
  | "tone_preset_selected"
  | "tone_settings_reset"
  // Anomaly dashboard events
  | "anomaly_dashboard_viewed"
  | "anomaly_detection_triggered"
  | "anomalies_viewed"
  | "anomaly_detection_run"
  // Platform comparison events
  | "platform_comparison_viewed"
  | "platform_comparison_sorted"
  | "platform_comparison_exported"
  // Platform recommendation events
  | "platform_recommendation_viewed"
  | "platform_recommendation_why_clicked"
  // Guidance A/B experiment events
  | "guidance_viewed"
  | "guidance_action_clicked"
  | "guidance_dismissed"
  | "guidance_feedback_submitted";

type AnalyticsPayload = Record<string, unknown>;

declare global {
  interface Window {
    analytics?: {
      track?: (event: AnalyticsEvent, props?: AnalyticsPayload) => void;
    };
  }
}

export const track = (
  event: AnalyticsEvent,
  props: AnalyticsPayload = {}
): void => {
  if (typeof window === "undefined") return;
  try {
    window.analytics?.track?.(event, props);
  } catch (error) {
    if (process.env.NODE_ENV !== "production") {
      // eslint-disable-next-line no-console
      console.warn("[analytics] client track failed", error);
    }
  }
};

export const trackServerEvent = (
  event: AnalyticsEvent,
  props: AnalyticsPayload = {}
): void => {
  try {
    const payload = {
      event,
      timestamp: new Date().toISOString(),
      props: {
        ...props,
        timestamp:
          (props.timestamp as string | undefined) ?? new Date().toISOString(),
      },
    };
    // eslint-disable-next-line no-console
    console.log(JSON.stringify({ analytics: payload }));
  } catch (error) {
    if (process.env.NODE_ENV !== "production") {
      // eslint-disable-next-line no-console
      console.warn("[analytics] server track failed", error);
    }
  }
};
