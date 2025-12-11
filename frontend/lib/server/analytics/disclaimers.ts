import type { DataReadiness, DisclaimerBlock } from "./types";
import { DISCLAIMERS, getReadinessDisclaimer } from "../../copy";

/**
 * Build disclaimers array based on report state (Spec #4: Messaging & Sales Readiness)
 *
 * REASONING:
 * Server-side conditional logic decides which disclaimers to show based on:
 * - Data readiness state (gathering/limited/ready)
 * - Forecasting enablement
 * - Accuracy tracking availability
 * - External events detection
 *
 * DESIGN DECISIONS:
 * - Always show forecasts_are_projections when forecasting is enabled
 * - Show data_readiness disclaimer when not "ready"
 * - Show confidence_adjusts when accuracy data is available
 * - Always show methodology_summary for transparency
 */
export function buildDisclaimers(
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
      id: 'forecasts_are_projections',
      title: content.title,
      body: content.body,
      style: content.style,
      show: true,
    });
  }

  // Show data readiness disclaimer when not ready
  if (globalReadiness && globalReadiness !== 'ready') {
    const content = getReadinessDisclaimer(globalReadiness);
    disclaimers.push({
      id: 'data_readiness',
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
      id: 'confidence_adjusts',
      title: content.title,
      body: content.body,
      style: content.style,
      show: true,
    });
  }

  // Show external factors disclaimer when detected
  if (externalEvents && externalEvents.length > 0) {
    const content = DISCLAIMERS.external_factors;
    disclaimers.push({
      id: 'external_factors',
      title: content.title,
      body: content.body,
      style: content.style,
      show: true,
    });
  }

  // Always show methodology summary for transparency
  const methodologyContent = DISCLAIMERS.methodology_summary;
  disclaimers.push({
    id: 'methodology_summary',
    title: methodologyContent.title,
    body: methodologyContent.body,
    style: methodologyContent.style,
    show: true,
  });

  return disclaimers;
}
