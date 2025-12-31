/**
 * Health Check Types
 *
 * Types for the public ad spend health check tool.
 * This is a lead capture tool that provides instant value without authentication.
 */

// ============================================================================
// INPUT TYPES
// ============================================================================

export type Platform = 'google' | 'meta' | 'both';

export type Industry =
  | 'ecommerce'
  | 'local_services'
  | 'b2b'
  | 'saas'
  | 'healthcare'
  | 'finance'
  | 'education'
  | 'other';

export type PrimaryGoal =
  | 'leads'
  | 'purchases'
  | 'calls'
  | 'installs'
  | 'awareness';

export interface AdvancedMetrics {
  cpa?: number;
  roas?: number;
  ctr?: number;
  cvr?: number;
}

export interface HealthCheckInput {
  monthlyAdSpend: number;
  platforms: Platform[];
  industry: Industry;
  primaryGoal: PrimaryGoal;
  advancedMetrics?: AdvancedMetrics;
}

// ============================================================================
// OUTPUT TYPES
// ============================================================================

export type Confidence = 'low' | 'medium' | 'high';
export type Sentiment = 'positive' | 'neutral' | 'negative';
export type Priority = 'high' | 'medium' | 'low';

export interface Insight {
  category: 'spend_scale' | 'platform_mix' | 'efficiency' | 'goal_alignment';
  title: string;
  summary: string;
  details: string;
  sentiment: Sentiment;
}

export interface NextStep {
  action: string;
  priority: Priority;
}

export interface HealthCheckResult {
  id: string;
  score: number;
  confidence: Confidence;
  insights: Insight[];
  nextSteps: NextStep[];
  input: HealthCheckInput;
  createdAt: string;
}

// ============================================================================
// LEAD CAPTURE TYPES
// ============================================================================

export interface LeadCapture {
  email: string;
  subscribeWeekly: boolean;
  companyName?: string;
}

export interface UTMParams {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  referrer?: string;
}

// ============================================================================
// API TYPES
// ============================================================================

export interface HealthCheckSubmission extends HealthCheckInput {
  utm?: UTMParams;
}

export interface HealthCheckResponse {
  ok: boolean;
  result?: HealthCheckResult;
  error?: string;
}

export interface EmailCaptureRequest {
  healthCheckId: string;
  email: string;
  subscribeWeekly: boolean;
  companyName?: string;
}

export interface EmailCaptureResponse {
  ok: boolean;
  error?: string;
}

// ============================================================================
// BENCHMARK DATA TYPES (for scoring)
// ============================================================================

export interface IndustryBenchmarks {
  avgCpa: number;
  avgRoas: number;
  avgCtr: number;
  avgCvr: number;
  minEffectiveSpend: number;
  optimalSpendRange: [number, number];
}

export interface GoalPlatformFit {
  google: number; // 0-1 score
  meta: number;
  both: number;
}
