/**
 * Enhanced ETL Module
 *
 * Provides unified data transformation using the metric mapping registry.
 * Extracts all available dimensions (geo, device, ad_group) from provider data.
 *
 * @module lib/server/etl-enhanced
 */

import {
  getProviderMapping,
  extractDate,
  extractNumeric,
  extractField,
  extractGeoCode,
  extractDevice,
  type ProviderMetricMapping,
} from "./metric-mappings";
import type { UnifiedFact } from "./etl";

/**
 * Extended UnifiedFact with dimension fields
 */
export interface EnhancedFact extends UnifiedFact {
  adGroupId?: string | null;
  geoCode?: string | null;
  device?: string | null;
}

/**
 * Transform raw provider data to enhanced facts using metric mappings
 */
export function transformWithMappings(
  orgId: string,
  provider: string,
  rows: Array<Record<string, unknown>>
): EnhancedFact[] {
  const mapping = getProviderMapping(provider);
  const facts: EnhancedFact[] = [];

  for (const row of rows) {
    const date = extractDate(row, mapping.fields.date);
    if (!date) continue; // Skip rows without valid dates

    const fact: EnhancedFact = {
      orgId,
      date,
      source: provider,
      // Base metrics
      spend: extractSpend(row, mapping),
      impressions: extractNumeric(row, mapping.fields.impressions),
      clicks: extractNumeric(row, mapping.fields.clicks),
      leads: extractNumeric(row, mapping.fields.leads),
      conversions: extractConversions(row, mapping),
      revenue: extractRevenue(row, mapping),
      // Account/Campaign IDs
      accountId: extractNumeric(row, mapping.fields.accountId) ?? null,
      campaignId: extractNumeric(row, mapping.fields.campaignId) ?? null,
      // Dimension fields
      adGroupId: extractField<string>(row, mapping.fields.adGroupId) ?? null,
      geoCode: extractGeoCode(row, mapping.fields.geoCode),
      device: extractDevice(row, mapping.fields.device),
    };

    facts.push(fact);
  }

  return facts;
}

/**
 * Extract spend with optional divisor (e.g., micros → dollars)
 */
function extractSpend(
  row: Record<string, unknown>,
  mapping: ProviderMetricMapping
): number | null {
  return extractNumeric(
    row,
    mapping.fields.spend,
    mapping.transforms?.spendDivisor
  );
}

/**
 * Extract conversions, handling nested action arrays for Meta/etc.
 */
function extractConversions(
  row: Record<string, unknown>,
  mapping: ProviderMetricMapping
): number | null {
  // First try direct field extraction
  const direct = extractNumeric(row, mapping.fields.conversions);
  if (direct !== null) return direct;

  // Handle Meta-style actions array
  if (mapping.transforms?.conversionActionType) {
    const actions = row.actions as
      | Array<{ action_type: string; value: string }>
      | undefined;
    if (Array.isArray(actions)) {
      const action = actions.find(
        a => a.action_type === mapping.transforms!.conversionActionType
      );
      if (action) {
        return parseFloat(action.value) || null;
      }
    }
  }

  return null;
}

/**
 * Extract revenue, handling nested action_values arrays for Meta/etc.
 */
function extractRevenue(
  row: Record<string, unknown>,
  mapping: ProviderMetricMapping
): number | null {
  // First try direct field extraction
  const direct = extractNumeric(
    row,
    mapping.fields.revenue,
    mapping.transforms?.spendDivisor
  );
  if (direct !== null) return direct;

  // Handle Meta-style action_values array
  if (mapping.transforms?.revenueActionType) {
    const actionValues = row.action_values as
      | Array<{ action_type: string; value: string }>
      | undefined;
    if (Array.isArray(actionValues)) {
      const action = actionValues.find(
        a => a.action_type === mapping.transforms!.revenueActionType
      );
      if (action) {
        return parseFloat(action.value) || null;
      }
    }
  }

  return null;
}

/**
 * Batch transform with automatic provider detection from source field
 */
export function batchTransform(
  orgId: string,
  data: Array<{ provider: string; rows: Array<Record<string, unknown>> }>
): EnhancedFact[] {
  const allFacts: EnhancedFact[] = [];

  for (const { provider, rows } of data) {
    const facts = transformWithMappings(orgId, provider, rows);
    allFacts.push(...facts);
  }

  return allFacts;
}

/**
 * Aggregate enhanced facts by date and dimensions
 * (Reduces multiple rows for same date/campaign/adGroup/geo/device into one)
 */
export function aggregateEnhancedFacts(facts: EnhancedFact[]): EnhancedFact[] {
  const keyMap = new Map<string, EnhancedFact>();

  for (const fact of facts) {
    const key = [
      fact.orgId,
      fact.date,
      fact.source,
      fact.campaignId ?? "",
      fact.adGroupId ?? "",
      fact.geoCode ?? "",
      fact.device ?? "",
    ].join("|");

    const existing = keyMap.get(key);
    if (existing) {
      // Aggregate numeric fields
      existing.spend = (existing.spend ?? 0) + (fact.spend ?? 0);
      existing.impressions =
        (existing.impressions ?? 0) + (fact.impressions ?? 0);
      existing.clicks = (existing.clicks ?? 0) + (fact.clicks ?? 0);
      existing.leads = (existing.leads ?? 0) + (fact.leads ?? 0);
      existing.conversions =
        (existing.conversions ?? 0) + (fact.conversions ?? 0);
      existing.revenue = (existing.revenue ?? 0) + (fact.revenue ?? 0);
    } else {
      // Clone to avoid mutating original
      keyMap.set(key, { ...fact });
    }
  }

  return Array.from(keyMap.values());
}

/**
 * Filter facts to only include those with meaningful data
 */
export function filterEmptyFacts(facts: EnhancedFact[]): EnhancedFact[] {
  return facts.filter(fact => {
    // Must have at least one non-zero metric
    return (
      (fact.spend ?? 0) > 0 ||
      (fact.impressions ?? 0) > 0 ||
      (fact.clicks ?? 0) > 0 ||
      (fact.leads ?? 0) > 0 ||
      (fact.conversions ?? 0) > 0 ||
      (fact.revenue ?? 0) > 0
    );
  });
}

/**
 * Validate facts and return issues
 */
export interface FactValidationIssue {
  index: number;
  field: string;
  issue: string;
}

export function validateEnhancedFacts(
  facts: EnhancedFact[]
): FactValidationIssue[] {
  const issues: FactValidationIssue[] = [];

  facts.forEach((fact, index) => {
    // Date validation
    if (!fact.date || !/^\d{4}-\d{2}-\d{2}$/.test(fact.date)) {
      issues.push({
        index,
        field: "date",
        issue: "Invalid or missing date format",
      });
    }

    // Future date check
    const factDate = new Date(fact.date);
    if (factDate > new Date()) {
      issues.push({ index, field: "date", issue: "Date is in the future" });
    }

    // Negative value checks
    if ((fact.spend ?? 0) < 0) {
      issues.push({ index, field: "spend", issue: "Negative spend value" });
    }
    if ((fact.impressions ?? 0) < 0) {
      issues.push({
        index,
        field: "impressions",
        issue: "Negative impressions value",
      });
    }

    // Logical consistency
    if (
      (fact.clicks ?? 0) > (fact.impressions ?? 0) &&
      (fact.impressions ?? 0) > 0
    ) {
      issues.push({
        index,
        field: "clicks",
        issue: "Clicks exceed impressions",
      });
    }
    if (
      (fact.conversions ?? 0) > (fact.clicks ?? 0) &&
      (fact.clicks ?? 0) > 0
    ) {
      issues.push({
        index,
        field: "conversions",
        issue: "Conversions exceed clicks",
      });
    }
  });

  return issues;
}

/**
 * Create a summary of facts by provider
 */
export function summarizeByProvider(facts: EnhancedFact[]): Array<{
  provider: string;
  factCount: number;
  dateRange: { min: string; max: string };
  totals: {
    spend: number;
    impressions: number;
    clicks: number;
    leads: number;
    conversions: number;
    revenue: number;
  };
  dimensionCoverage: {
    hasGeo: number;
    hasDevice: number;
    hasAdGroup: number;
    hasCampaign: number;
  };
}> {
  const providerMap = new Map<
    string,
    {
      facts: EnhancedFact[];
      totals: {
        spend: number;
        impressions: number;
        clicks: number;
        leads: number;
        conversions: number;
        revenue: number;
      };
      coverage: {
        hasGeo: number;
        hasDevice: number;
        hasAdGroup: number;
        hasCampaign: number;
      };
    }
  >();

  for (const fact of facts) {
    const entry = providerMap.get(fact.source) ?? {
      facts: [],
      totals: {
        spend: 0,
        impressions: 0,
        clicks: 0,
        leads: 0,
        conversions: 0,
        revenue: 0,
      },
      coverage: { hasGeo: 0, hasDevice: 0, hasAdGroup: 0, hasCampaign: 0 },
    };

    entry.facts.push(fact);
    entry.totals.spend += fact.spend ?? 0;
    entry.totals.impressions += fact.impressions ?? 0;
    entry.totals.clicks += fact.clicks ?? 0;
    entry.totals.leads += fact.leads ?? 0;
    entry.totals.conversions += fact.conversions ?? 0;
    entry.totals.revenue += fact.revenue ?? 0;

    if (fact.geoCode) entry.coverage.hasGeo++;
    if (fact.device) entry.coverage.hasDevice++;
    if (fact.adGroupId) entry.coverage.hasAdGroup++;
    if (fact.campaignId) entry.coverage.hasCampaign++;

    providerMap.set(fact.source, entry);
  }

  return Array.from(providerMap.entries()).map(([provider, data]) => {
    const dates = data.facts.map(f => f.date).sort();
    return {
      provider,
      factCount: data.facts.length,
      dateRange: { min: dates[0], max: dates[dates.length - 1] },
      totals: data.totals,
      dimensionCoverage: data.coverage,
    };
  });
}
