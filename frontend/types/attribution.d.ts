/**
 * Type definitions for cross-platform attribution
 *
 * Supports statistical attribution models for understanding
 * how different marketing platforms contribute to conversions.
 */

import type { Platform } from './platform-forecast';

/**
 * Available attribution model names
 */
export type AttributionModelName =
  | 'proportional_spend'      // Allocate by spend share
  | 'proportional_clicks'     // Allocate by click share
  | 'proportional_composite'  // Weighted combination
  | 'platform_reported'       // Use platform self-reported
  | 'linear';                 // Equal allocation

/**
 * Input parameters for calculating attribution
 */
export interface AttributionInput {
  orgId: string;
  dateRange: {
    start: string;  // YYYY-MM-DD
    end: string;    // YYYY-MM-DD
  };
  model: AttributionModelName;
  platforms?: Platform[];
  includeOverlapAdjustment?: boolean;
  totalConversionsSource?: 'analytics' | 'platform_sum' | 'custom';
  customTotalConversions?: number;
}

/**
 * Attribution data for a single platform
 */
export interface PlatformAttribution {
  platform: Platform | string;
  attributedConversions: number;
  attributionShare: number;           // 0-1, percentage of total attributed
  platformReportedConversions: number;
  overlapAdjustment: number;          // Amount adjusted for overlap
  spend: number;
  clicks?: number;
  impressions?: number;
  cpa: number;                        // Cost per attributed conversion
  roas: number;                       // Revenue / Spend
  confidence: number;                 // 0-1, model confidence for this platform
  methodologyNotes: string;
  trend?: 'improving' | 'stable' | 'declining';
}

/**
 * Complete attribution result
 */
export interface AttributionResult {
  orgId: string;
  modelName: AttributionModelName;
  dateRange: {
    start: string;
    end: string;
  };
  computedAt: string;
  totalConversions: number;
  totalRevenue: number;
  platforms: PlatformAttribution[];
  methodology: string;
  confidenceScore: number;
  warnings: string[];
  doubleCounting?: {
    estimated: number;
    percentage: number;
    explanation: string;
  };
}

/**
 * Overlap estimate between two platforms
 */
export interface OverlapEstimate {
  platformA: Platform | string;
  platformB: Platform | string;
  overlapCoefficient: number;  // 0-1
  method: 'statistical' | 'industry_average' | 'user_defined';
  confidence: number;
}

/**
 * Attribution model metadata
 */
export interface AttributionModelInfo {
  name: AttributionModelName;
  displayName: string;
  description: string;
  confidence: 'High' | 'Medium' | 'Medium-High' | 'Low-Medium' | 'Low';
  bestFor: string;
  warning?: string;
}

/**
 * Database row type for attribution_results table
 */
export interface AttributionResultRow {
  id: string;
  org_id: string;
  model_name: AttributionModelName;
  date_range_start: Date;
  date_range_end: Date;
  computed_at: Date;
  total_conversions: number;
  total_revenue: number;
  platforms_json: PlatformAttribution[];
  methodology: string;
  confidence_score: number;
  warnings: string[];
  created_at: Date;
}

/**
 * API response for attribution endpoints
 */
export interface AttributionApiResponse {
  success: boolean;
  data?: AttributionResult | AttributionResult[];
  error?: string;
}
