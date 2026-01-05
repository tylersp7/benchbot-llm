/**
 * External Context Pack Builder (Central Orchestrator)
 *
 * STATUS: ACTIVE (Core Orchestrator)
 * This module is the central entry point for fetching external signals.
 * It coordinates all external adapters based on the configured mode.
 *
 * PURPOSE:
 * Orchestrates fetching signals from multiple external data sources,
 * aggregates them into a unified ExternalContextPack, persists to database,
 * and generates contextual annotations for LLM consumption.
 *
 * ARCHITECTURE:
 * ```
 * buildExternalContext(input)
 *   ├── resolveExternalMode() → stub | cheap | live
 *   ├── loadSignalsForWeek() → Check cache
 *   ├── Parallel fetch from enabled adapters:
 *   │   ├── Cheap mode: bls, fred, census, calendar, wikipedia, gdelt
 *   │   └── Live mode: + semrush, gtrends, moz, ahrefs, similarweb
 *   ├── fetchInternalSignals() → Always enabled
 *   ├── computeCalendarFlags() → Seasonality
 *   ├── saveExternalSignals() → Persist to DB
 *   ├── deriveAnnotationsForSignals() → Generate notes
 *   └── Return ExternalContextPack
 * ```
 *
 * MODE HIERARCHY:
 * - stub: All mocks, no external calls (development)
 * - cheap: Free APIs only (BLS, FRED, Census, Wikipedia, GDELT, Calendar)
 * - live: All sources enabled (includes paid: SEMrush, Ahrefs, Moz, SimilarWeb)
 *
 * DEFAULT_CHEAP_SOURCES:
 * - bls: Bureau of Labor Statistics (unemployment, CPI)
 * - fred: Federal Reserve Economic Data (retail, GDP)
 * - census: US Census Bureau (retail sales)
 * - calendar: Seasonality flags (holidays, events)
 * - wikipedia: Article pageviews (public interest)
 * - gdelt: News volume (media attention)
 *
 * LIVE_ONLY_SOURCES:
 * - semrush: Keyword demand and competition
 * - gtrends: Google search trends
 * - moz: Domain authority
 * - ahrefs: Domain rating, backlinks
 * - similarweb: Traffic share
 *
 * ALWAYS_ENABLED:
 * - internal: Org's own campaign data from facts_daily
 *
 * CACHING:
 * - Checks ext_fetch_runs for existing data before fetching
 * - Stores all fetched signals in ext_signals table
 * - Supports term set deduplication via hashing
 *
 * RETRY BEHAVIOR:
 * - Uses withExternalRetry() for transient error handling
 * - Exponential backoff on timeout/network errors
 *
 * ANNOTATIONS:
 * - Auto-generated notes for LLM prompts
 * - Highlights significant WoW/YoY changes
 * - Calls out competitive pressure changes
 *
 * OUTPUT (ExternalContextPack):
 * ```typescript
 * {
 *   weekEnd: string,
 *   geo?: string,
 *   category?: string,
 *   brandTerms: string[],
 *   categoryTerms: string[],
 *   signals: ExternalSignal[],
 *   annotations: string[],
 *   runs: ExternalRunRef[]
 * }
 * ```
 *
 * USED BY:
 * - Forecast generation pipeline
 * - Dashboard data refresh
 * - LLM context injection (via toLLMExternalContext)
 *
 * ENVIRONMENT VARIABLES:
 * - EXTERNAL_MODE: stub | cheap | live
 * - EXTERNAL_LIVE_FETCH: "1" to force live mode
 * - Per-source keys: SEMRUSH_API_KEY, FRED_API_KEY, etc.
 *
 * @module lib/external/buildContextPack
 * @status active
 * @mode orchestrator
 */

import type {
  ContextPackInput,
  ExternalRunRef,
  ExternalSignal,
  Source,
  FetcherOpts,
} from "./types";
import { fetchSemrush } from "./semrush";
import { fetchGTrends } from "./gtrends";
import { fetchMoz } from "./moz";
import { fetchAhrefs } from "./ahrefs";
import { fetchSimilarweb } from "./similarweb";
import { fetchWikipedia } from "./wikipedia"; // Import new Wikipedia fetcher
import { fetchFred } from "./fred"; // Import new FRED fetcher
import { fetchBLS } from "./bls"; // Import new BLS fetcher
import { fetchCensus } from "./census"; // Import new Census fetcher
import { computeCalendarFlags } from "./calendar";
// Daily-granularity Wikipedia adapter - reserved for future high-resolution trend detection
// See cheap/wikipedia.ts header for activation instructions and use cases
import { fetchWikipediaSignals as _fetchWikipediaSignals } from "./cheap/wikipedia";
import { fetchGdeltSignals } from "./cheap/gdelt";
import { fetchInternalSignals } from "./internal-proxy";
import { withExternalRetry } from "./retry";
import {
  loadSignalsForWeek,
  saveExternalSignals,
  type StoredExternalRun,
  type TermSetDescriptor,
} from "./signals-db";
import type { Logger } from "../logger";
import { enabledCheapSources, resolveExternalMode } from "./mode";

export type ExternalContextPack = {
  weekEnd: string;
  geo?: string;
  category?: string;
  brandTerms: string[];
  categoryTerms: string[];
  signals: ExternalSignal[];
  annotations: string[];
  runs: ExternalRunRef[];
};

type ExternalContextLogger = Pick<Logger, "debug" | "info" | "warn" | "error">;

export interface BuildExternalContextOptions {
  logger?: ExternalContextLogger;
}

const SOURCE_LABELS: Record<Source, string> = {
  semrush: "SEMrush",
  gtrends: "Google Trends",
  moz: "Moz",
  ahrefs: "Ahrefs",
  similarweb: "Similarweb",
  calendar: "Calendar",
  curated: "Curated",
  wikipedia: "Wikipedia",
  gdelt: "GDELT",
  fred: "FRED",
  bls: "BLS",
  census: "Census",
  internal: "Internal",
};

const sanitizeTerms = (terms: string[]): string[] =>
  terms
    .map(term => (typeof term === "string" ? term.trim() : ""))
    .filter(Boolean);

const deriveAnnotationsForSignals = (signals: ExternalSignal[]): string[] => {
  const notes: string[] = [];
  const demand =
    signals.find(
      s => s.metric === "demand_index" || s.metric === "category_interest"
    ) ?? null;

  if (demand?.changeWk !== null && demand?.changeWk !== undefined) {
    if (demand.changeWk > 0.12) {
      notes.push("Category demand rising strongly WoW.");
    } else if (demand.changeWk < -0.12) {
      notes.push("Category demand fell notably WoW.");
    }
  }

  const competitiveness = signals.find(s => s.metric === "competitiveness");
  if ((competitiveness?.value ?? 0) > 0.7) {
    notes.push("Competitive pressure is high.");
  }

  if (signals.some(s => s.metric === "seasonality")) {
    notes.push("Seasonal event likely impacts performance.");
  }

  return notes;
};

const applyStoredRun = (
  run: StoredExternalRun,
  accumulator: {
    signals: ExternalSignal[];
    annotations: Set<string>;
    runs: ExternalRunRef[];
  }
) => {
  accumulator.signals.push(...run.signals);
  run.annotations.forEach(annotation =>
    accumulator.annotations.add(annotation)
  );
  accumulator.runs.push({
    source: run.source,
    runId: run.runId,
    termSetId: run.termSetId,
  });
};

export async function buildExternalContextPack(
  input: ContextPackInput,
  options: BuildExternalContextOptions = {}
): Promise<ExternalContextPack> {
  const {
    weekEnd,
    geo,
    category,
    brandTerms,
    categoryTerms,
    domain,
    orgId,
    userId,
  } = input;
  const logger = options.logger;

  const safeBrandTerms = sanitizeTerms(brandTerms ?? []);
  const safeCategoryTerms = sanitizeTerms(categoryTerms ?? []);
  const normalizedDomain =
    typeof domain === "string" && domain.trim().length > 0
      ? domain.trim()
      : undefined;

  const mode = resolveExternalMode();
  const cheapSources = mode === "cheap" ? enabledCheapSources() : [];
  const wantsLiveVendors = mode === "live";
  const vendorFetchOpts: FetcherOpts = wantsLiveVendors
    ? { forceLive: true }
    : {};

  const wantsSource = (source: string): boolean => {
    if (mode !== "cheap") {
      return true;
    }
    return cheapSources.includes(source);
  };

  const accumulator = {
    signals: [] as ExternalSignal[],
    annotations: new Set<string>(),
    runs: [] as ExternalRunRef[],
  };

  const friendlySourceName = (source: Source) =>
    SOURCE_LABELS[source] ?? source;

  const failureSources = new Set<Source>();

  const recordFailure = (
    source: Source,
    error: unknown,
    {
      stage = "fetch",
      annotation,
    }: {
      stage?: "fetch" | "persist" | "cache";
      annotation?: string | null;
    } = {}
  ) => {
    const message =
      error instanceof Error
        ? error instanceof Error
          ? error.message
          : "An unexpected error occurred"
        : typeof error === "string"
          ? error
          : "unknown error";

    logger?.warn(
      `External context ${stage} failure for ${friendlySourceName(source)}`,
      {
        context: {
          source,
          stage,
          message,
        },
      }
    );

    if (!failureSources.has(source) && annotation !== null) {
      failureSources.add(source);
      accumulator.annotations.add(
        annotation ??
          `${friendlySourceName(source)} data unavailable this week; continuing with remaining signals.`
      );
    }
  };

  let storedRuns: StoredExternalRun[] = [];
  if (orgId) {
    try {
      storedRuns = await loadSignalsForWeek(orgId, weekEnd);
      if (storedRuns.length) {
        logger?.debug("Loaded cached external signals", {
          context: {
            orgId,
            weekEnd,
            sources: Array.from(new Set(storedRuns.map(run => run.source))),
          },
        });
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : String(error ?? "unknown");
      logger?.warn("Unable to load cached external signals", {
        context: { orgId, weekEnd, message },
      });
      accumulator.annotations.add(
        "External signal cache unavailable; using live lookups."
      );
      storedRuns = [];
    }
  }

  const runsBySource = new Map<string, StoredExternalRun[]>();
  storedRuns.forEach(run => {
    const list = runsBySource.get(run.source) ?? [];
    list.push(run);
    runsBySource.set(run.source, list);
  });

  const processNewRun = async (
    source: Source,
    signals: ExternalSignal[],
    options: {
      termSet?: TermSetDescriptor | null;
      annotationsHint?: string[];
      params?: Record<string, unknown>;
    } = {}
  ) => {
    if (!signals.length) {
      return;
    }

    accumulator.signals.push(...signals);

    const annotations =
      options.annotationsHint ?? deriveAnnotationsForSignals(signals);
    annotations.forEach(note => accumulator.annotations.add(note));

    if (orgId) {
      try {
        const mappedSignals = signals.map(signal => {
          const base = {
            metric: signal.metric,
            label: signal.label,
            value: signal.value ?? null,
            changeWk: signal.changeWk ?? null,
            changeYr: signal.changeYr ?? null,
            reliability: signal.reliability ?? null,
          };

          if (signal.raw !== undefined) {
            return { ...base, raw: signal.raw };
          }

          return base;
        });

        const saveArgs = {
          orgId,
          source,
          weekEnd,
          signals: mappedSignals,
          annotations,
          ...(typeof userId === "string" ? { userId } : {}),
          ...(options.termSet !== undefined
            ? { termSet: options.termSet }
            : {}),
          ...(options.params !== undefined ? { params: options.params } : {}),
        };

        const saveResult = await saveExternalSignals(saveArgs);

        accumulator.runs.push({
          source,
          runId: saveResult.runId,
          termSetId: saveResult.termSetId,
        });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : String(error ?? "unknown");
        logger?.warn("Failed to persist external signals", {
          context: { source, orgId, weekEnd, message },
        });
      }
    }
  };

  const processSimpleSource = async (
    source: Source,
    fetcher: () => Promise<ExternalSignal[]>,
    termSet?: TermSetDescriptor | null
  ) => {
    const stored = runsBySource.get(source);
    if (stored?.length) {
      stored.forEach(run => applyStoredRun(run, accumulator));
      return;
    }

    try {
      const freshSignals = await withExternalRetry(fetcher, {
        onRetry: meta => {
          logger?.warn(
            `Retrying external fetch for ${friendlySourceName(source)}`,
            {
              context: {
                source,
                attempt: meta.attempt,
                retriesLeft: meta.retriesLeft,
                message: meta.message ?? null,
              },
            }
          );
        },
      });
      const newRunOptions: { termSet?: TermSetDescriptor | null } = {};
      if (termSet !== undefined) {
        newRunOptions.termSet = termSet;
      }
      await processNewRun(source, freshSignals, newRunOptions);
    } catch (error) {
      recordFailure(source, error);
    }
  };

  try {
    if (mode !== "cheap") {
      const storedSemrush = runsBySource.get("semrush")?.[0];
      if (storedSemrush) {
        applyStoredRun(storedSemrush, accumulator);
      } else if (safeCategoryTerms.length > 0) {
        try {
          const semSignals = await withExternalRetry(
            () =>
              fetchSemrush(
                { categoryTerms: safeCategoryTerms, weekEnd },
                vendorFetchOpts
              ),
            {
              onRetry: meta => {
                logger?.warn(
                  `Retrying external fetch for ${friendlySourceName("semrush")}`,
                  {
                    context: {
                      source: "semrush",
                      attempt: meta.attempt,
                      retriesLeft: meta.retriesLeft,
                      message: meta.message ?? null,
                    },
                  }
                );
              },
            }
          );
          const termSet: TermSetDescriptor = {
            kind: "category",
            terms: safeCategoryTerms,
            ...(geo ? { geo } : {}),
            ...(category ? { categoryLabel: category } : {}),
          };
          await processNewRun("semrush", semSignals, { termSet });
        } catch (error) {
          recordFailure("semrush", error);
        }
      } else {
        logger?.debug("Skipping SEMrush fetch; no category terms provided", {
          context: { weekEnd },
        });
      }
    }

    const storedGtrends = runsBySource.get("gtrends") ?? [];
    const hasStoredCategory = storedGtrends.some(
      run => run.termSetKind === "category"
    );
    const hasStoredBrand = storedGtrends.some(
      run => run.termSetKind === "brand"
    );

    if (storedGtrends.length) {
      storedGtrends.forEach(run => applyStoredRun(run, accumulator));
    }

    const needsGtrendsFetch =
      (!hasStoredCategory && safeCategoryTerms.length > 0) ||
      (!hasStoredBrand && safeBrandTerms.length > 0) ||
      storedGtrends.length === 0;

    if (needsGtrendsFetch && wantsSource("gtrends")) {
      try {
        const gtrSignals = await withExternalRetry(
          () =>
            fetchGTrends(
              {
                brandTerms: safeBrandTerms,
                categoryTerms: safeCategoryTerms,
                weekEnd,
                ...(geo ? { geo } : {}),
              },
              vendorFetchOpts
            ),
          {
            onRetry: meta => {
              logger?.warn(
                `Retrying external fetch for ${friendlySourceName("gtrends")}`,
                {
                  context: {
                    source: "gtrends",
                    attempt: meta.attempt,
                    retriesLeft: meta.retriesLeft,
                    message: meta.message ?? null,
                  },
                }
              );
            },
          }
        );

        if (!hasStoredCategory && safeCategoryTerms.length > 0) {
          const categorySignals = gtrSignals.filter(
            signal => signal.metric === "category_interest"
          );
          const termSet: TermSetDescriptor = {
            kind: "category",
            terms: safeCategoryTerms,
            ...(geo ? { geo } : {}),
            ...(category ? { categoryLabel: category } : {}),
          };
          await processNewRun("gtrends", categorySignals, { termSet });
        }

        if (!hasStoredBrand && safeBrandTerms.length > 0) {
          const brandSignals = gtrSignals.filter(
            signal => signal.metric === "brand_interest"
          );
          const termSet: TermSetDescriptor = {
            kind: "brand",
            terms: safeBrandTerms,
            ...(geo ? { geo } : {}),
          };
          await processNewRun("gtrends", brandSignals, { termSet });
        }
      } catch (error) {
        recordFailure("gtrends", error);
      }
    }

    if (mode !== "cheap") {
      await processSimpleSource(
        "moz",
        () =>
          fetchMoz(
            normalizedDomain
              ? { domain: normalizedDomain, weekEnd }
              : { weekEnd },
            vendorFetchOpts
          ),
        null
      );

      await processSimpleSource(
        "ahrefs",
        () =>
          fetchAhrefs(
            normalizedDomain
              ? { domain: normalizedDomain, weekEnd }
              : { weekEnd },
            vendorFetchOpts
          ),
        null
      );

      await processSimpleSource(
        "similarweb",
        () =>
          fetchSimilarweb(
            { category, weekEnd, domain: normalizedDomain },
            vendorFetchOpts
          ),
        category
          ? {
              kind: "category",
              terms: safeCategoryTerms,
              ...(category ? { categoryLabel: category } : {}),
            }
          : null
      );
    }

    if (wantsSource("calendar")) {
      const storedCalendar = runsBySource.get("calendar");
      if (storedCalendar?.length) {
        storedCalendar.forEach(run => applyStoredRun(run, accumulator));
      } else {
        try {
          const calendarSignals = computeCalendarFlags(weekEnd, geo);
          await processNewRun("calendar", calendarSignals);
        } catch (error) {
          recordFailure("calendar", error);
        }
      }
    }

    if (mode === "cheap") {
      if (cheapSources.includes("wikipedia")) {
        await processSimpleSource("wikipedia", () =>
          fetchWikipedia({
            categoryTerms: safeCategoryTerms,
            weekEnd,
          })
        );
      }

      if (cheapSources.includes("fred")) {
        await processSimpleSource("fred", () =>
          fetchFred({
            weekEnd,
          })
        );
      }

      if (cheapSources.includes("bls")) {
        await processSimpleSource("bls", () =>
          fetchBLS({
            weekEnd,
            geo,
          })
        );
      }

      if (cheapSources.includes("census")) {
        await processSimpleSource("census", () =>
          fetchCensus({
            weekEnd,
            category,
          })
        );
      }

      if (cheapSources.includes("gdelt")) {
        await processSimpleSource("gdelt", () =>
          fetchGdeltSignals({
            categoryTerms: safeCategoryTerms,
            weekEnd,
          })
        );
      }

      if (cheapSources.includes("internal") && orgId) {
        await processSimpleSource("internal", () =>
          fetchInternalSignals({
            orgId,
            weekEnd,
          })
        );
      }
    }
  } catch (error) {
    logger?.error(
      "Unexpected error while building external context pack",
      error instanceof Error ? error : undefined,
      {
        context: {
          weekEnd,
          orgId,
          message:
            error instanceof Error ? error.message : String(error ?? "unknown"),
        },
      }
    );
    accumulator.annotations.add(
      "External signals unavailable; continuing without supplemental context."
    );
  }

  const allSignals = accumulator.signals;
  const catDemand = allSignals.find(
    signal =>
      signal.metric === "demand_index" || signal.metric === "category_interest"
  );
  if (catDemand?.changeWk !== null && catDemand?.changeWk !== undefined) {
    if (catDemand.changeWk > 0.12) {
      accumulator.annotations.add("Category demand rising strongly WoW.");
    } else if (catDemand.changeWk < -0.12) {
      accumulator.annotations.add("Category demand fell notably WoW.");
    }
  }

  const competitive = allSignals.find(
    signal => signal.metric === "competitiveness"
  );
  if ((competitive?.value ?? 0) > 0.7) {
    accumulator.annotations.add("Competitive pressure is high.");
  }

  if (allSignals.some(signal => signal.metric === "seasonality")) {
    accumulator.annotations.add("Seasonal event likely impacts performance.");
  }

  return {
    weekEnd,
    brandTerms: safeBrandTerms,
    categoryTerms: safeCategoryTerms,
    signals: accumulator.signals,
    annotations: Array.from(accumulator.annotations),
    runs: accumulator.runs,
    ...(geo ? { geo } : {}),
    ...(category ? { category } : {}),
  };
}

/**
 * Converts an ExternalContextPack to a simpler format for LLM consumption.
 * @param pack The ExternalContextPack to convert.
 * @returns A simplified object with external context for the LLM.
 */
export function toLLMExternalContext(pack: ExternalContextPack): {
  external_signals: Array<
    Pick<
      ExternalSignal,
      "metric" | "label" | "value" | "changeWk" | "changeYr" | "reliability"
    >
  >;
  events: string[];
  sources_queried: string[];
} {
  return {
    external_signals: pack.signals
      .map(s => ({
        metric: s.metric,
        label: s.label,
        value: s.value,
        changeWk: s.changeWk,
        changeYr: s.changeYr,
        reliability: s.reliability,
      }))
      .slice(0, 10), // Limit to top 10 relevant signals
    events: pack.annotations.slice(0, 5), // Limit to top 5 annotations
    sources_queried: Array.from(new Set(pack.runs.map(r => r.source))).slice(
      0,
      3
    ), // Limit to top 3 sources
  };
}
