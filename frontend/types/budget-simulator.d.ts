/**
 * Budget Simulator Types
 *
 * Types for the what-if budget reallocation simulator feature.
 * Enables users to model different budget allocation strategies
 * and see projected outcomes before making changes.
 *
 * @module types/budget-simulator
 */

import type { Platform } from './platform-forecast';

/**
 * Current or proposed budget allocation for a single platform
 */
export interface PlatformBudget {
  /** Platform identifier */
  platform: Platform | string;
  /** Budget amount in dollars */
  budget: number;
  /** Share of total budget (0-1) */
  budgetShare: number;
  /** Current/historical conversions */
  conversions: number;
  /** Cost per acquisition */
  cpa: number;
  /** Return on ad spend */
  roas: number;
  /** Revenue generated */
  revenue?: number;
}

/**
 * Simulator state combining current and proposed allocations
 */
export interface SimulatorState {
  /** Current actual allocation from historical data */
  currentAllocation: PlatformBudget[];
  /** User's proposed reallocation */
  proposedAllocation: PlatformBudget[];
  /** Total budget across all platforms */
  totalBudget: number;
  /** If true, total budget is fixed (reallocation only) */
  isZeroSum: boolean;
}

/**
 * Projected outcome for a single platform after reallocation
 */
export interface ProjectedOutcome {
  /** Platform identifier */
  platform: Platform | string;
  /** Projected conversions after reallocation */
  projectedConversions: number;
  /** Projected CPA after reallocation */
  projectedCPA: number;
  /** Projected ROAS after reallocation */
  projectedROAS: number;
  /** Projected revenue after reallocation */
  projectedRevenue: number;
  /** Confidence in projection (0-1) */
  confidence: number;
  /** Change in conversions vs current */
  deltaConversions: number;
  /** Change in CPA vs current (negative is better) */
  deltaCPA: number;
  /** Change in ROAS vs current (positive is better) */
  deltaROAS: number;
  /** Percentage change in conversions */
  deltaConversionsPercent: number;
  /** Warnings about this projection */
  warnings: string[];
}

/**
 * Available simulation models
 */
export type SimulationModel = 'linear' | 'efficiency_curve' | 'forecast_integrated';

/**
 * Full simulation result
 */
export interface SimulationResult {
  /** Per-platform projected outcomes */
  outcomes: ProjectedOutcome[];
  /** Total conversions comparison */
  totalConversions: {
    current: number;
    projected: number;
    delta: number;
    deltaPercent: number;
  };
  /** Total revenue comparison */
  totalRevenue: {
    current: number;
    projected: number;
    delta: number;
    deltaPercent: number;
  };
  /** Total spend comparison */
  totalSpend: {
    current: number;
    projected: number;
    delta: number;
    deltaPercent: number;
  };
  /** Blended CPA comparison */
  blendedCPA: {
    current: number;
    projected: number;
    delta: number;
    deltaPercent: number;
  };
  /** Blended ROAS comparison */
  blendedROAS: {
    current: number;
    projected: number;
    delta: number;
    deltaPercent: number;
  };
  /** Which simulation model was used */
  modelUsed: SimulationModel;
  /** Overall confidence in projections (0-1) */
  confidence: number;
  /** Global warnings about the simulation */
  warnings: string[];
  /** Timestamp of simulation */
  simulatedAt: string;
}

/**
 * Saved scenario for persistence
 */
export interface SavedScenario {
  /** Unique scenario ID */
  id: string;
  /** User-provided name */
  name: string;
  /** Optional description */
  description?: string;
  /** Snapshot of current allocation at save time */
  currentAllocation: PlatformBudget[];
  /** User's proposed allocation */
  proposedAllocation: PlatformBudget[];
  /** Projected outcomes from simulation */
  projectedOutcomes: ProjectedOutcome[];
  /** Full simulation result */
  simulationResult?: SimulationResult;
  /** Which model was used */
  simulationModel: SimulationModel;
  /** Date range the scenario was based on */
  dateRange: {
    start: string;
    end: string;
  };
  /** When scenario was created */
  createdAt: string;
  /** When scenario was last updated */
  updatedAt: string;
  /** Whether this scenario was actually applied */
  isApplied: boolean;
  /** When it was applied (if applicable) */
  appliedAt?: string;
}

/**
 * Input for running a simulation
 */
export interface SimulationInput {
  /** Organization ID */
  orgId: string;
  /** Current allocation (baseline) */
  currentAllocation: PlatformBudget[];
  /** Proposed allocation (what-if) */
  proposedAllocation: PlatformBudget[];
  /** Simulation model to use */
  model: SimulationModel;
  /** Date range for historical context */
  dateRange: {
    start: string;
    end: string;
  };
}

/**
 * API response for simulation endpoint
 */
export interface SimulationResponse {
  ok: boolean;
  result?: SimulationResult;
  error?: string;
}

/**
 * API response for current allocation endpoint
 */
export interface AllocationResponse {
  ok: boolean;
  allocation?: PlatformBudget[];
  totalBudget?: number;
  dateRange?: {
    start: string;
    end: string;
  };
  error?: string;
}

/**
 * API response for scenarios list
 */
export interface ScenariosListResponse {
  ok: boolean;
  scenarios?: SavedScenario[];
  error?: string;
}

/**
 * Platform-specific efficiency decay rates
 * Higher values = faster diminishing returns
 */
export interface PlatformDecayRates {
  [platform: string]: number;
}

/**
 * Simulator configuration options
 */
export interface SimulatorConfig {
  /** Default simulation model */
  defaultModel: SimulationModel;
  /** Maximum budget increase allowed (e.g., 3 = 300%) */
  maxBudgetMultiplier: number;
  /** Minimum budget allowed per platform */
  minPlatformBudget: number;
  /** Whether to show advanced options */
  showAdvancedOptions: boolean;
  /** Custom decay rates (overrides defaults) */
  customDecayRates?: PlatformDecayRates;
}
