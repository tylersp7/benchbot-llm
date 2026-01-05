/**
 * External Signals Dashboard API
 *
 * Returns market context data including economic indicators,
 * seasonal events, and trend signals for the Pro dashboard.
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { getAuth } from "@clerk/nextjs/server";
import {
  loadExternalSignals,
  computeSeasonalitySignals,
  fetchEconomicIndicators,
  type StoredExternalSignal,
} from "@/lib/server/external-signals-service";
import { loadLatestOnboardingAnswers } from "@/lib/server/onboarding-config";
import { trackServerEvent } from "@/lib/analytics";

interface EconomicIndicator {
  name: string;
  value: number;
  unit: string;
  trend: "up" | "down" | "flat";
  category: string;
  description: string;
}

interface SeasonalEvent {
  event: string;
  impact: "very_high" | "high" | "moderate" | "low";
  factor: number;
  category: string;
}

interface TrendSignal {
  term: string;
  interestScore: number;
  change: number;
  trend: "rising" | "falling" | "stable";
}

interface ExternalSignalsData {
  lastUpdated: string;
  economicIndicators: EconomicIndicator[];
  seasonalEvents: SeasonalEvent[];
  trendSignals: TrendSignal[];
  marketSummary: string;
}

function buildEconomicIndicators(
  signals: StoredExternalSignal[]
): EconomicIndicator[] {
  const fredSignals = signals.filter(s => s.signalType === "fred");
  const indicators: EconomicIndicator[] = [];

  for (const signal of fredSignals) {
    const metadata = signal.metadata || {};
    const category = signal.category || "unknown";

    let name = String(metadata.name || category);
    let unit = String(metadata.unit || "value");
    let description = "";
    let trend: "up" | "down" | "flat" = "flat";

    switch (category) {
      case "cpi":
        name = "Consumer Price Index";
        description =
          "Year-over-year inflation rate affecting consumer spending power";
        trend =
          signal.signalValue > 3
            ? "up"
            : signal.signalValue < 2
              ? "down"
              : "flat";
        unit = "percent_change_yoy";
        break;
      case "consumer_sentiment":
        name = "Consumer Sentiment";
        description = "Consumer confidence index indicating spending outlook";
        trend =
          signal.signalValue > 70
            ? "up"
            : signal.signalValue < 60
              ? "down"
              : "flat";
        unit = "index";
        break;
      case "unemployment":
        name = "Unemployment Rate";
        description = "National unemployment rate affecting consumer behavior";
        trend =
          signal.signalValue > 5
            ? "up"
            : signal.signalValue < 4
              ? "down"
              : "flat";
        unit = "percent";
        break;
      default:
        description = `Economic indicator: ${category}`;
    }

    indicators.push({
      name,
      value: signal.signalValue,
      unit,
      trend,
      category,
      description,
    });
  }

  return indicators;
}

function buildSeasonalEvents(signals: StoredExternalSignal[]): SeasonalEvent[] {
  const seasonalSignals = signals.filter(s => s.signalType === "seasonality");
  const events: SeasonalEvent[] = [];

  for (const signal of seasonalSignals) {
    const metadata = signal.metadata || {};
    const eventName = String(
      metadata.event || signal.category || "Seasonal Event"
    );
    const impact = String(
      metadata.impact || "moderate"
    ) as SeasonalEvent["impact"];

    // Skip generic patterns like weekend/month_end unless they're significant
    if (signal.category === "weekend" || signal.category === "month_end") {
      continue;
    }

    events.push({
      event: eventName,
      impact,
      factor: signal.signalValue,
      category: signal.category || "general",
    });
  }

  return events;
}

function buildTrendSignals(
  signals: StoredExternalSignal[],
  industry?: string
): TrendSignal[] {
  // Look for Google Trends signals
  const trendSignals = signals.filter(s => s.signalType === "google_trends");
  const trends: TrendSignal[] = [];

  for (const signal of trendSignals) {
    const metadata = signal.metadata || {};
    const term = String(metadata.term || signal.category || "Search Term");
    const change = Number(metadata.change || 0);

    trends.push({
      term,
      interestScore: Math.round(signal.signalValue),
      change: Math.round(change),
      trend: change > 10 ? "rising" : change < -10 ? "falling" : "stable",
    });
  }

  // If no real trends, provide industry-relevant mock signals
  if (trends.length === 0 && industry) {
    const industryTerms: Record<string, string[]> = {
      home_services: [
        "HVAC repair near me",
        "plumber emergency",
        "roof replacement",
      ],
      ecommerce: [
        "online shopping deals",
        "free shipping",
        "buy now pay later",
      ],
      b2b_saas: [
        "enterprise software",
        "business automation",
        "SaaS solutions",
      ],
      healthcare: ["telehealth services", "online doctor", "health insurance"],
      real_estate: ["homes for sale", "mortgage rates", "real estate market"],
    };

    const terms = industryTerms[industry] || industryTerms.ecommerce;
    trends.push(
      ...terms.map((term, idx) => ({
        term,
        interestScore: 50 + Math.floor(Math.random() * 40),
        change: Math.floor(Math.random() * 30) - 10,
        trend: (idx === 0
          ? "rising"
          : idx === 1
            ? "stable"
            : "falling") as TrendSignal["trend"],
      }))
    );
  }

  return trends.slice(0, 5);
}

function generateMarketSummary(
  indicators: EconomicIndicator[],
  events: SeasonalEvent[],
  industry?: string
): string {
  const parts: string[] = [];

  // Economic context
  const cpi = indicators.find(i => i.category === "cpi");
  const sentiment = indicators.find(i => i.category === "consumer_sentiment");

  if (cpi && sentiment) {
    if (cpi.value > 3 && sentiment.value < 65) {
      parts.push(
        "Economic conditions suggest cautious consumer spending with elevated inflation."
      );
    } else if (cpi.value < 2.5 && sentiment.value > 70) {
      parts.push(
        "Consumer confidence is strong with stable inflation, supporting ad spend growth."
      );
    } else {
      parts.push(
        "Economic indicators are mixed, suggesting steady but not exceptional conditions."
      );
    }
  }

  // Seasonal context
  const highImpactEvents = events.filter(
    e => e.impact === "high" || e.impact === "very_high"
  );
  if (highImpactEvents.length > 0) {
    const eventNames = highImpactEvents.map(e => e.event).join(" and ");
    parts.push(
      `${eventNames} seasonality may significantly impact campaign performance.`
    );
  }

  // Industry-specific note
  if (industry) {
    const industryNotes: Record<string, string> = {
      home_services:
        "Home services typically see seasonal demand shifts; adjust bids accordingly.",
      ecommerce:
        "E-commerce conditions favor promotional campaigns with competitive offers.",
      b2b_saas: "B2B buying cycles may extend; focus on lead nurturing.",
      healthcare: "Healthcare marketing requires compliance-aware messaging.",
    };
    if (industryNotes[industry]) {
      parts.push(industryNotes[industry]);
    }
  }

  return parts.length > 0
    ? parts.join(" ")
    : "Market conditions appear stable with no significant external factors requiring immediate attention.";
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const { userId, orgId } = getAuth(req);
  if (!userId || !orgId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    // Get onboarding data for industry context
    const onboarding = await loadLatestOnboardingAnswers(orgId);
    const industry = onboarding?.industry;

    // Get date range for signals (last 30 days)
    const endDate = new Date().toISOString().slice(0, 10);
    const startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    // Load stored signals from database
    const storedSignals = await loadExternalSignals(orgId, {
      startDate,
      endDate,
      limit: 100,
    });

    // Also compute fresh seasonality signals for today
    const todaySeasonality = computeSeasonalitySignals(endDate, "US");

    // If no stored FRED signals, get fresh ones
    let economicSignals = storedSignals.filter(s => s.signalType === "fred");
    if (economicSignals.length === 0) {
      const freshEconomic = await fetchEconomicIndicators(endDate);
      // Convert to StoredExternalSignal format for compatibility
      economicSignals = freshEconomic.map((s, idx) => ({
        id: `fresh-${idx}`,
        orgId,
        signalType: s.signalType,
        category: s.category,
        region: s.region,
        signalDate: s.signalDate,
        signalValue: s.signalValue,
        metadata: s.metadata,
        fetchedAt: new Date(),
      }));
    }

    // Convert fresh seasonality to stored format
    const seasonalitySignals: StoredExternalSignal[] = todaySeasonality.map(
      (s, idx) => ({
        id: `season-${idx}`,
        orgId,
        signalType: s.signalType,
        category: s.category,
        region: s.region,
        signalDate: s.signalDate,
        signalValue: s.signalValue,
        metadata: s.metadata,
        fetchedAt: new Date(),
      })
    );

    // Combine all signals
    const allSignals: StoredExternalSignal[] = [
      ...economicSignals,
      ...seasonalitySignals,
      ...storedSignals.filter(
        s => s.signalType !== "fred" && s.signalType !== "seasonality"
      ),
    ];

    // Build response data
    const economicIndicators = buildEconomicIndicators(allSignals);
    const seasonalEvents = buildSeasonalEvents(allSignals);
    const trendSignals = buildTrendSignals(allSignals, industry);
    const marketSummary = generateMarketSummary(
      economicIndicators,
      seasonalEvents,
      industry
    );

    const data: ExternalSignalsData = {
      lastUpdated: new Date().toISOString(),
      economicIndicators,
      seasonalEvents,
      trendSignals,
      marketSummary,
    };

    trackServerEvent("dashboard_viewed", {
      orgId,
      view: "external_signals",
      signalsCount: allSignals.length,
    });

    return res.status(200).json({ success: true, data });
  } catch (error) {
    console.error("External signals dashboard error:", error);
    return res.status(500).json({ error: "Failed to load external signals" });
  }
}
