import type { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "@/lib/server/auth";
import { requireAccess, logAudit } from "@/lib/server/authz";
import { saveExternalSignals } from "@/lib/external/signals-db";
import type { Source, SignalMetric } from "../../../lib/external/types";

interface SignalPayload {
  metric: SignalMetric;
  label: string;
  value: number | null;
  changeWk?: number | null;
  changeYr?: number | null;
  reliability?: "high" | "medium" | "low";
  raw?: Record<string, unknown>;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  // Authenticate and authorize
  let authContext;
  try {
    authContext = await authenticateApiRequest(req, [
      "ANALYST",
      "ADMIN",
      "OWNER",
    ]);
    await requireAccess(authContext, "external", "write", {
      fallbackRoles: ["ANALYST", "ADMIN", "OWNER"],
    });
  } catch (error) {
    const err = error as { status?: number; message?: string };
    return res
      .status(err.status ?? 401)
      .json({ error: err.message ?? "Unauthorized" });
  }

  const { orgId, userId } = authContext;

  const {
    source,
    weekEnd,
    termSet,
    params,
    rawSample,
    series,
    signals,
    annotations,
    reportId,
  } = (req.body ?? {}) as Record<string, unknown>;

  if (!source || typeof source !== "string") {
    return res.status(400).json({ error: "source is required" });
  }

  if (!weekEnd || typeof weekEnd !== "string") {
    return res.status(400).json({ error: "weekEnd is required" });
  }

  if (!Array.isArray(signals) || signals.length === 0) {
    return res.status(400).json({ error: "signals array is required" });
  }

  const termSetPayload =
    termSet && typeof termSet === "object"
      ? (() => {
          const {
            kind,
            terms,
            geo: termGeo,
            categoryLabel,
          } = termSet as {
            kind?: string;
            terms?: unknown;
            geo?: string;
            categoryLabel?: string;
          };
          if (kind !== "brand" && kind !== "category") {
            return undefined;
          }
          if (!Array.isArray(terms)) {
            return undefined;
          }
          const normalizedTerms = terms.map(t => String(t));
          return {
            kind: kind as "brand" | "category",
            terms: normalizedTerms,
            geo: termGeo,
            categoryLabel,
          };
        })()
      : undefined;

  const seriesPayload = Array.isArray(series)
    ? (series as Array<{ ts: unknown; value: unknown }>).map(point => ({
        ts: String(point.ts),
        value: Number(point.value),
      }))
    : undefined;

  const annotationsPayload = Array.isArray(annotations)
    ? (annotations as unknown[]).map(text => String(text))
    : undefined;

  try {
    const result = await saveExternalSignals({
      orgId,
      userId,
      source: source as Source,
      weekEnd,
      termSet: termSetPayload,
      params:
        params && typeof params === "object"
          ? (params as Record<string, unknown>)
          : undefined,
      rawSample:
        rawSample && typeof rawSample === "object"
          ? (rawSample as Record<string, unknown>)
          : undefined,
      series: seriesPayload,
      signals: (signals as SignalPayload[]).map(signal => ({
        metric: signal.metric,
        label: signal.label,
        value:
          signal.value === null ||
          signal.value === undefined ||
          Number.isNaN(signal.value)
            ? null
            : Number(signal.value),
        changeWk:
          signal.changeWk === null ||
          signal.changeWk === undefined ||
          Number.isNaN(signal.changeWk)
            ? null
            : Number(signal.changeWk),
        changeYr:
          signal.changeYr === null ||
          signal.changeYr === undefined ||
          Number.isNaN(signal.changeYr)
            ? null
            : Number(signal.changeYr),
        reliability: signal.reliability ?? null,
        raw: signal.raw ?? undefined,
      })),
      annotations: annotationsPayload,
      reportId: typeof reportId === "string" ? reportId : undefined,
    });

    // Audit log the signal ingestion
    await logAudit({
      orgId,
      userId,
      action: "external.signals.ingest",
      resource: "external",
      refId: `${source}:${weekEnd}`,
      meta: {
        source,
        signalsCount: signals.length,
        reportId: reportId ?? null,
      },
    });

    return res.status(200).json(result);
  } catch (error) {
    console.error("[BenchBot] external signals ingestion failed", error);
    return res
      .status(500)
      .json({ error: "Failed to persist external signals" });
  }
}
