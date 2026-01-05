// TEMP FIX: Disabled server-only causing Vercel runtime errors
// import 'server-only';
/**
 * External Signals Database Layer
 *
 * STATUS: ACTIVE (Core Infrastructure)
 * This module provides database persistence for external signals,
 * enabling historical analysis and report generation.
 *
 * PURPOSE:
 * Manages storage and retrieval of external signals in PostgreSQL,
 * including term sets, fetch runs, time series data, and annotations.
 *
 * DATABASE SCHEMA:
 * - ext_term_sets: Brand/category term sets with SHA256 hash for deduplication
 * - ext_fetch_runs: Fetch execution records (source, week, status)
 * - ext_series_points: Time series data points per run
 * - ext_signals: Individual signal values (metric, label, value, changes)
 * - ext_annotations: Textual annotations attached to runs
 * - report_signal_links: Links signals to forecast reports
 *
 * KEY OPERATIONS:
 * - saveExternalSignals(): Upsert signals with term set and series data
 * - loadSignalsForWeek(): Load all signals for a specific week
 * - loadSignalsForRuns(): Load signals by run IDs
 * - linkRunsToReport(): Associate signals with forecast reports
 *
 * FEATURES:
 * - Term set deduplication via SHA256 hash
 * - Conflict resolution via upsert (ON CONFLICT DO UPDATE)
 * - Transaction support for atomic saves
 * - Annotation support for signal context
 * - Report linking for traceability
 *
 * TERM SET NORMALIZATION:
 * - Terms lowercased and trimmed
 * - Sorted alphabetically for consistent hashing
 * - Hash includes: kind, terms, geo, categoryLabel
 *
 * USED BY:
 * - buildContextPack.ts (for persisting fetched signals)
 * - API routes for signal retrieval
 * - Report generation for historical data
 *
 * @module lib/external/signals-db
 * @status active
 * @mode infrastructure
 */

import { createHash } from "crypto";
import type { PoolClient } from "pg";
import { withPgClient } from "@/lib/server/db";
import { ensureOrgAndUser } from "@/lib/server/identity";
import type {
  ExternalSignal,
  Reliability,
  SignalMetric,
  Source,
} from "./types";

export interface TermSetDescriptor {
  kind: "brand" | "category";
  terms: string[];
  geo?: string;
  categoryLabel?: string;
}

const normalizeTerms = (terms: string[]): string[] =>
  terms
    .map(term => term.trim().toLowerCase())
    .filter(Boolean)
    .sort();

const toISODateString = (date: Date): string => date.toISOString().slice(0, 10);

const computeTermSetHash = (descriptor: TermSetDescriptor) => {
  const normalizedTerms = normalizeTerms(descriptor.terms);
  const hashPayload = JSON.stringify({
    kind: descriptor.kind,
    terms: normalizedTerms,
    geo: descriptor.geo ?? null,
    category: descriptor.categoryLabel ?? null,
  });
  const hash = createHash("sha256").update(hashPayload).digest("hex");
  return { normalizedTerms, hash };
};

type Serializable = Record<string, unknown>;

export interface SaveExternalSignalsArgs {
  orgId: string;
  userId?: string;
  source: Source;
  weekEnd: string;
  termSet?: TermSetDescriptor | null;
  params?: Serializable;
  rawSample?: Serializable;
  series?: Array<{ ts: string; value: number }>;
  signals: Array<{
    metric: SignalMetric;
    label: string;
    value: number | null;
    changeWk?: number | null;
    changeYr?: number | null;
    reliability?: Reliability | null;
    raw?: Serializable;
  }>;
  annotations?: string[];
  reportId?: string;
}

export interface SaveExternalSignalsResult {
  runId: string;
  termSetId: string | null;
}

export const saveExternalSignals = async (
  args: SaveExternalSignalsArgs
): Promise<SaveExternalSignalsResult> => {
  if (!args.signals?.length) {
    throw new Error(
      "[BenchBot] saveExternalSignals requires at least one signal"
    );
  }

  const weekEndDate = new Date(args.weekEnd);
  if (Number.isNaN(weekEndDate.getTime())) {
    throw new Error(`[BenchBot] Invalid weekEnd date: ${args.weekEnd}`);
  }

  return withPgClient(async client => {
    await client.query("BEGIN");
    try {
      if (args.userId) {
        await ensureOrgAndUser(client, args.orgId, args.userId);
      } else {
        await client.query(
          `INSERT INTO orgs (org_id)
           VALUES ($1)
           ON CONFLICT (org_id) DO NOTHING`,
          [args.orgId]
        );
      }

      let termSetId: string | null = null;

      if (args.termSet && args.termSet.terms.length > 0) {
        const { normalizedTerms, hash } = computeTermSetHash(args.termSet);
        const termInsert = await client.query<{
          id: string;
        }>(
          `INSERT INTO ext_term_sets (org_id, kind, terms, geo, category_label, hash)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (org_id, hash)
           DO UPDATE SET terms = EXCLUDED.terms
           RETURNING id`,
          [
            args.orgId,
            args.termSet.kind,
            normalizedTerms,
            args.termSet.geo ?? null,
            args.termSet.categoryLabel ?? null,
            hash,
          ]
        );

        termSetId = termInsert.rows[0]?.id ?? null;
      }

      const fetchRun = await client.query<{
        id: string;
        term_set_id: string | null;
      }>(
        `INSERT INTO ext_fetch_runs (
           org_id,
           source,
           week_end,
           term_set_id,
           params,
           status,
           fetched_at,
           raw_sample,
           error_message
         )
         VALUES ($1, $2, $3::date, $4, $5, 'success', now(), $6, NULL)
         ON CONFLICT (org_id, source, week_end, term_set_id)
         DO UPDATE SET
           params = EXCLUDED.params,
           status = 'success',
           fetched_at = now(),
           raw_sample = EXCLUDED.raw_sample,
           error_message = NULL
         RETURNING id, term_set_id`,
        [
          args.orgId,
          args.source,
          args.weekEnd,
          termSetId,
          args.params ?? {},
          args.rawSample ?? {},
        ]
      );

      const runId = fetchRun.rows[0]?.id;
      if (!runId) {
        throw new Error("[BenchBot] Failed to upsert ext_fetch_runs");
      }

      if (!termSetId) {
        termSetId = fetchRun.rows[0]?.term_set_id ?? null;
      }

      if (args.series?.length) {
        const seriesValues: string[] = [];
        const params: Array<string | number> = [runId];
        args.series.forEach((point, index) => {
          seriesValues.push(
            `($1, $${index * 2 + 2}::date, $${index * 2 + 3}::numeric)`
          );
          params.push(point.ts, point.value);
        });

        if (seriesValues.length > 0) {
          await client.query(
            `INSERT INTO ext_series_points (run_id, ts, value)
             VALUES ${seriesValues.join(",")}
             ON CONFLICT (run_id, ts) DO UPDATE SET value = EXCLUDED.value`,
            params
          );
        }
      }

      for (const signal of args.signals) {
        await client.query(
          `INSERT INTO ext_signals (
             org_id,
             run_id,
             metric,
             label,
             value,
             change_wk,
             change_yr,
             reliability,
             ts,
             raw
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::date, $10)
           ON CONFLICT (run_id, metric) DO UPDATE SET
             label = EXCLUDED.label,
             value = EXCLUDED.value,
             change_wk = EXCLUDED.change_wk,
             change_yr = EXCLUDED.change_yr,
             reliability = EXCLUDED.reliability,
             ts = EXCLUDED.ts,
             raw = EXCLUDED.raw`,
          [
            args.orgId,
            runId,
            signal.metric,
            signal.label,
            signal.value,
            signal.changeWk ?? null,
            signal.changeYr ?? null,
            signal.reliability ?? null,
            args.weekEnd,
            signal.raw ?? {},
          ]
        );
      }

      if (args.annotations?.length) {
        const annotationValues: string[] = [];
        const params: string[] = [args.orgId, runId];
        args.annotations.forEach((text, index) => {
          annotationValues.push(`($1, $2, $${index + 3})`);
          params.push(text);
        });

        await client.query(
          `INSERT INTO ext_annotations (org_id, run_id, text)
           VALUES ${annotationValues.join(",")}`,
          params
        );
      }

      if (args.reportId) {
        await client.query(
          `INSERT INTO report_signal_links (report_id, run_id)
           VALUES ($1, $2)
           ON CONFLICT (report_id, run_id) DO NOTHING`,
          [args.reportId, runId]
        );
      }

      await client.query("COMMIT");
      return { runId, termSetId };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    }
  });
};

export interface StoredExternalRun {
  runId: string;
  source: Source;
  weekEnd: string;
  termSetId: string | null;
  termSetKind: "brand" | "category" | null;
  terms: string[];
  signals: ExternalSignal[];
  annotations: string[];
}

type SignalRow = {
  run_id: string;
  source: Source;
  week_end: Date;
  term_set_id: string | null;
  term_set_kind: "brand" | "category" | null;
  term_set_terms: string[] | null;
  metric: SignalMetric;
  label: string;
  value: string | null;
  change_wk: string | null;
  change_yr: string | null;
  reliability: Reliability | null;
  ts: Date;
  raw: Record<string, unknown> | null;
};

const mapSignalRowsToRuns = (
  rows: SignalRow[]
): Map<string, StoredExternalRun> => {
  const runs = new Map<string, StoredExternalRun>();

  rows.forEach(row => {
    const signal: ExternalSignal = {
      source: row.source,
      metric: row.metric,
      label: row.label,
      value:
        row.value !== null && row.value !== undefined
          ? Number(row.value)
          : null,
      changeWk:
        row.change_wk !== null && row.change_wk !== undefined
          ? Number(row.change_wk)
          : null,
      changeYr:
        row.change_yr !== null && row.change_yr !== undefined
          ? Number(row.change_yr)
          : null,
      ts: toISODateString(row.ts),
    };
    if (row.reliability !== null) {
      signal.reliability = row.reliability;
    }
    if (row.raw) {
      signal.raw = row.raw;
    }

    const existing = runs.get(row.run_id);
    if (existing) {
      existing.signals.push(signal);
      if (!existing.weekEnd) {
        existing.weekEnd = toISODateString(row.week_end);
      }
    } else {
      runs.set(row.run_id, {
        runId: row.run_id,
        source: row.source,
        weekEnd: toISODateString(row.week_end),
        termSetId: row.term_set_id,
        termSetKind: row.term_set_kind,
        terms: row.term_set_terms ?? [],
        signals: [signal],
        annotations: [],
      });
    }
  });

  return runs;
};

const attachAnnotationsToRuns = async (
  client: PoolClient,
  runIds: string[],
  runMap: Map<string, StoredExternalRun>
) => {
  if (runIds.length === 0) return;

  const annotationRows = await client.query<{
    run_id: string;
    text: string;
  }>(
    `SELECT run_id, text
     FROM ext_annotations
     WHERE run_id = ANY($1::uuid[])`,
    [runIds]
  );

  annotationRows.rows.forEach(row => {
    const entry = runMap.get(row.run_id);
    if (entry) {
      entry.annotations.push(row.text);
    }
  });
};

export const loadSignalsForWeek = async (
  orgId: string,
  weekEnd: string,
  sources?: Source[]
): Promise<StoredExternalRun[]> => {
  return withPgClient(async client => {
    const params: unknown[] = [orgId, weekEnd];
    let sourceFilter = "";
    if (sources && sources.length > 0) {
      params.push(sources);
      sourceFilter = " AND fr.source = ANY($3::text[])";
    }

    const signalRows = await client.query<SignalRow>(
      `SELECT
         fr.id AS run_id,
         fr.source,
         fr.week_end,
         fr.term_set_id,
         ts.kind AS term_set_kind,
         ts.terms AS term_set_terms,
         s.metric,
         s.label,
         s.value,
         s.change_wk,
         s.change_yr,
         s.reliability,
         s.ts,
         s.raw
       FROM ext_fetch_runs fr
       JOIN ext_signals s ON s.run_id = fr.id
       LEFT JOIN ext_term_sets ts ON ts.id = fr.term_set_id
       WHERE fr.org_id = $1
         AND fr.week_end = $2::date
         ${sourceFilter}
       ORDER BY fr.source, s.metric`,
      params
    );

    const runs = mapSignalRowsToRuns(signalRows.rows);
    const runIds = Array.from(runs.keys());
    await attachAnnotationsToRuns(client, runIds, runs);

    return Array.from(runs.values());
  });
};

export const loadSignalsForRuns = async (
  orgId: string,
  runIds: string[]
): Promise<StoredExternalRun[]> => {
  if (runIds.length === 0) {
    return [];
  }

  return withPgClient(async client => {
    const signalRows = await client.query<SignalRow>(
      `SELECT
         fr.id AS run_id,
         fr.source,
         fr.week_end,
         fr.term_set_id,
         ts.kind AS term_set_kind,
         ts.terms AS term_set_terms,
         s.metric,
         s.label,
         s.value,
         s.change_wk,
         s.change_yr,
         s.reliability,
         s.ts,
         s.raw
       FROM ext_fetch_runs fr
       JOIN ext_signals s ON s.run_id = fr.id
       LEFT JOIN ext_term_sets ts ON ts.id = fr.term_set_id
       WHERE fr.org_id = $1
         AND fr.id = ANY($2::uuid[])
       ORDER BY fr.source, s.metric`,
      [orgId, runIds]
    );

    const runs = mapSignalRowsToRuns(signalRows.rows);
    const ids = Array.from(runs.keys());
    await attachAnnotationsToRuns(client, ids, runs);

    return Array.from(runs.values());
  });
};

export const linkRunsToReport = async (
  reportId: string,
  runIds: string[]
): Promise<void> => {
  if (!runIds.length) return;

  await withPgClient(async client => {
    await client.query(
      `INSERT INTO report_signal_links (report_id, run_id)
       SELECT $1::uuid, link_id
       FROM UNNEST($2::uuid[]) AS link_id
       ON CONFLICT (report_id, run_id) DO NOTHING`,
      [reportId, runIds]
    );
  });
};
