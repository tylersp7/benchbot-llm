// src/external/buildContextPack.ts  
import type {
  ContextPackInput,
  ExternalRunRef,
  ExternalSignal,
  Source,
} from "./types";
import { fetchSemrush } from "./semrush";
import { fetchGTrends } from "./gtrends";
import { fetchMoz } from "./moz";
import { fetchAhrefs } from "./ahrefs";
import { fetchSimilarweb } from "./similarweb";
import { computeCalendarFlags } from "./calendar";
import {
  loadSignalsForWeek,
  saveExternalSignals,
  type StoredExternalRun,
  type TermSetDescriptor,
} from "./signals-db";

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
  run.annotations.forEach(annotation => accumulator.annotations.add(annotation));
  accumulator.runs.push({
    source: run.source,
    runId: run.runId,
    termSetId: run.termSetId,
  });
};

export async function buildExternalContextPack(
  input: ContextPackInput
): Promise<ExternalContextPack> {
  const { weekEnd, geo, category, brandTerms, categoryTerms, domain, orgId, userId } =
    input;

  const accumulator = {
    signals: [] as ExternalSignal[],
    annotations: new Set<string>(),
    runs: [] as ExternalRunRef[],
  };

  const storedRuns = orgId
    ? await loadSignalsForWeek(orgId, weekEnd)
    : [];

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
      const saveResult = await saveExternalSignals({
        orgId,
        userId,
        source,
        weekEnd,
        termSet: options.termSet ?? null,
        params: options.params,
        signals: signals.map(signal => ({
          metric: signal.metric,
          label: signal.label,
          value: signal.value ?? null,
          changeWk: signal.changeWk ?? null,
          changeYr: signal.changeYr ?? null,
          reliability: signal.reliability ?? null,
          raw: signal.raw ?? undefined,
        })),
        annotations,
      });

      accumulator.runs.push({
        source,
        runId: saveResult.runId,
        termSetId: saveResult.termSetId,
      });
    }
  };

  const storedSemrush = runsBySource.get("semrush")?.[0];
  if (storedSemrush) {
    applyStoredRun(storedSemrush, accumulator);
  } else {
    const semSignals = await fetchSemrush({ categoryTerms, weekEnd });
    await processNewRun("semrush", semSignals, {
      termSet: {
        kind: "category",
        terms: categoryTerms,
        geo,
        categoryLabel: category,
      },
    });
  }

  const storedGtrends = runsBySource.get("gtrends") ?? [];
  const hasStoredCategory = storedGtrends.some(
    run => run.termSetKind === "category"
  );
  const hasStoredBrand = storedGtrends.some(run => run.termSetKind === "brand");

  if (storedGtrends.length) {
    storedGtrends.forEach(run => applyStoredRun(run, accumulator));
  }

  if (!hasStoredCategory || !hasStoredBrand || !storedGtrends.length) {
    const gtrSignals = await fetchGTrends({
      brandTerms,
      categoryTerms,
      weekEnd,
      geo,
    });

    if (!hasStoredCategory) {
      const categorySignals = gtrSignals.filter(
        signal => signal.metric === "category_interest"
      );
      await processNewRun("gtrends", categorySignals, {
        termSet: {
          kind: "category",
          terms: categoryTerms,
          geo,
          categoryLabel: category,
        },
      });
    }

    if (!hasStoredBrand) {
      const brandSignals = gtrSignals.filter(
        signal => signal.metric === "brand_interest"
      );
      await processNewRun("gtrends", brandSignals, {
        termSet: {
          kind: "brand",
          terms: brandTerms,
          geo,
        },
      });
    }
  }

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
    const freshSignals = await fetcher();
    await processNewRun(source, freshSignals, { termSet });
  };

  await processSimpleSource(
    "moz",
    () => fetchMoz({ domain, weekEnd }),
    null
  );
  await processSimpleSource(
    "ahrefs",
    () => fetchAhrefs({ domain, weekEnd }),
    null
  );
  await processSimpleSource(
    "similarweb",
    () => fetchSimilarweb({ category, weekEnd }),
    category
      ? {
          kind: "category",
          terms: categoryTerms,
          categoryLabel: category,
        }
      : null
  );

  const storedCalendar = runsBySource.get("calendar");
  if (storedCalendar?.length) {
    storedCalendar.forEach(run => applyStoredRun(run, accumulator));
  } else {
    const calendarSignals = computeCalendarFlags(weekEnd, geo);
    await processNewRun("calendar", calendarSignals);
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
    geo,
    category,
    brandTerms,
    categoryTerms,
    signals: accumulator.signals,
    annotations: Array.from(accumulator.annotations),
    runs: accumulator.runs,
  };
}
