/**
 * Audio Summary API
 *
 * Generates text-to-speech audio summaries of dashboard metrics.
 * Uses OpenAI TTS API for voice generation.
 *
 * POST: Generate new audio summary
 * GET: Fetch recent audio summaries for org
 */

import type { NextApiRequest, NextApiResponse } from "next";
import OpenAI from "openai";
import { requireAuthOrg } from "@/lib/server/auth";
import { withPgClient } from "@/lib/server/db";
import { createLogger } from "@/lib/logger";

type Voice = "alloy" | "echo" | "fable" | "onyx" | "nova" | "shimmer";

interface AudioSummaryRequest {
  voice?: Voice;
  speed?: number;
  dateRangeStart?: string;
  dateRangeEnd?: string;
}

interface DashboardMetrics {
  totalSpend: number;
  totalLeads: number;
  costPerLead: number;
  roas: number;
  weekOverWeekChange: {
    spend: number;
    leads: number;
  };
}

/**
 * Fetch dashboard metrics for the summary
 */
async function fetchDashboardMetrics(orgId: string): Promise<DashboardMetrics> {
  return withPgClient(async client => {
    // Current week metrics
    const currentWeek = await client.query(
      `SELECT
         COALESCE(SUM(CASE WHEN metric_type = 'spend' THEN metric_value ELSE 0 END), 0) as spend,
         COALESCE(SUM(CASE WHEN metric_type = 'leads' THEN metric_value ELSE 0 END), 0) as leads,
         COALESCE(AVG(CASE WHEN metric_type = 'cost_per_lead' THEN metric_value ELSE NULL END), 0) as cpl,
         COALESCE(AVG(CASE WHEN metric_type = 'roas' THEN metric_value ELSE NULL END), 0) as roas
       FROM normalized_metrics_unified
       WHERE org_id = $1 AND date >= NOW() - INTERVAL '7 days'`,
      [orgId]
    );

    // Previous week for comparison
    const previousWeek = await client.query(
      `SELECT
         COALESCE(SUM(CASE WHEN metric_type = 'spend' THEN metric_value ELSE 0 END), 0) as spend,
         COALESCE(SUM(CASE WHEN metric_type = 'leads' THEN metric_value ELSE 0 END), 0) as leads
       FROM normalized_metrics_unified
       WHERE org_id = $1
         AND date >= NOW() - INTERVAL '14 days'
         AND date < NOW() - INTERVAL '7 days'`,
      [orgId]
    );

    const curr = currentWeek.rows[0];
    const prev = previousWeek.rows[0];

    const calcChange = (current: number, previous: number): number => {
      if (previous === 0) return 0;
      return ((current - previous) / previous) * 100;
    };

    return {
      totalSpend: parseFloat(curr.spend) || 0,
      totalLeads: parseInt(curr.leads) || 0,
      costPerLead: parseFloat(curr.cpl) || 0,
      roas: parseFloat(curr.roas) || 0,
      weekOverWeekChange: {
        spend: calcChange(parseFloat(curr.spend), parseFloat(prev.spend)),
        leads: calcChange(parseInt(curr.leads), parseInt(prev.leads)),
      },
    };
  });
}

/**
 * Generate human-readable summary text from metrics
 */
function generateSummaryText(
  metrics: DashboardMetrics,
  orgName?: string
): string {
  const formatCurrency = (val: number) =>
    `$${val.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
  const formatChange = (val: number) => {
    const direction = val > 0 ? "up" : val < 0 ? "down" : "unchanged";
    const absVal = Math.abs(val).toFixed(1);
    if (direction === "unchanged") return "unchanged";
    return `${direction} ${absVal}%`;
  };

  const intro = orgName
    ? `Here's your weekly marketing performance summary for ${orgName}.`
    : `Here's your weekly marketing performance summary.`;

  const spendSection = `Total ad spend this week was ${formatCurrency(metrics.totalSpend)}, which is ${formatChange(metrics.weekOverWeekChange.spend)} compared to last week.`;

  const leadsSection = `You generated ${metrics.totalLeads.toLocaleString()} leads, ${formatChange(metrics.weekOverWeekChange.leads)} from the previous week.`;

  const efficiencySection =
    metrics.costPerLead > 0
      ? `Your cost per lead is ${formatCurrency(metrics.costPerLead)}.`
      : "";

  const roasSection =
    metrics.roas > 0
      ? `Your return on ad spend is ${metrics.roas.toFixed(2)}x.`
      : "";

  // Add insight based on trends
  let insight = "";
  if (
    metrics.weekOverWeekChange.leads > 10 &&
    metrics.weekOverWeekChange.spend < 5
  ) {
    insight =
      "Great news! You're generating more leads with similar spend, indicating improved campaign efficiency.";
  } else if (
    metrics.weekOverWeekChange.leads < -10 &&
    metrics.weekOverWeekChange.spend > 0
  ) {
    insight =
      "Note: Lead volume has decreased despite maintained spend. Consider reviewing campaign targeting or creative performance.";
  } else if (metrics.roas > 3) {
    insight =
      "Your ROAS is performing well above typical benchmarks. Keep up the good work!";
  }

  return [
    intro,
    spendSection,
    leadsSection,
    efficiencySection,
    roasSection,
    insight,
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * Generate TTS audio using OpenAI
 */
async function generateTTSAudio(
  text: string,
  voice: Voice,
  speed: number
): Promise<Buffer> {
  const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
  });

  const response = await openai.audio.speech.create({
    model: "tts-1",
    voice,
    input: text,
    speed,
    response_format: "mp3",
  });

  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  const logger = createLogger();
  logger.setContext("component", "api/audio-summary");

  try {
    const auth = await requireAuthOrg(req);
    const { orgId, userId } = auth;

    if (req.method === "GET") {
      // Fetch recent audio summaries for this org
      const summaries = await withPgClient(async client => {
        const result = await client.query(
          `SELECT id, summary_type, text_content, voice, speed, status, created_at, completed_at,
                  audio_duration_seconds
           FROM audio_summaries
           WHERE org_id = $1
           ORDER BY created_at DESC
           LIMIT 10`,
          [orgId]
        );
        return result.rows;
      });

      return res.status(200).json({ ok: true, summaries });
    }

    if (req.method === "POST") {
      const { voice = "nova", speed = 1.0 } = req.body as AudioSummaryRequest;

      // Validate voice
      const validVoices: Voice[] = [
        "alloy",
        "echo",
        "fable",
        "onyx",
        "nova",
        "shimmer",
      ];
      if (!validVoices.includes(voice)) {
        return res.status(400).json({
          error: `Invalid voice. Choose from: ${validVoices.join(", ")}`,
        });
      }

      // Validate speed
      if (speed < 0.25 || speed > 4.0) {
        return res.status(400).json({
          error: "Speed must be between 0.25 and 4.0",
        });
      }

      // Check OpenAI API key
      if (!process.env.OPENAI_API_KEY) {
        return res.status(500).json({
          error: "TTS service not configured",
        });
      }

      // Fetch org name for personalized summary
      const orgData = await withPgClient(async client => {
        const result = await client.query(
          `SELECT name as org_name FROM orgs WHERE org_id = $1`,
          [orgId]
        );
        return result.rows[0];
      });

      // Get dashboard metrics
      const metrics = await fetchDashboardMetrics(orgId);

      // Generate summary text
      const summaryText = generateSummaryText(metrics, orgData?.org_name);

      // Create pending record
      const summaryRecord = await withPgClient(async client => {
        const result = await client.query(
          `INSERT INTO audio_summaries (org_id, summary_type, text_content, voice, speed, status, created_by)
           VALUES ($1, 'dashboard', $2, $3, $4, 'generating', $5)
           RETURNING id`,
          [orgId, summaryText, voice, speed, userId]
        );
        return result.rows[0];
      });

      try {
        // Generate TTS audio
        const startTime = Date.now();
        const audioBuffer = await generateTTSAudio(summaryText, voice, speed);
        const durationMs = Date.now() - startTime;

        // Estimate audio duration (rough: ~150 words/min at 1x speed)
        const wordCount = summaryText.split(/\s+/).length;
        const estimatedDuration = Math.round(((wordCount / 150) * 60) / speed);

        // Update record with success
        await withPgClient(async client => {
          await client.query(
            `UPDATE audio_summaries
             SET status = 'ready',
                 completed_at = NOW(),
                 audio_duration_seconds = $1
             WHERE id = $2`,
            [estimatedDuration, summaryRecord.id]
          );
        });

        logger.info("Audio summary generated", {
          context: {
            orgId,
            durationMs,
            audioSizeBytes: audioBuffer.length,
            textLength: summaryText.length,
          },
        });

        // Return audio as base64 (for client-side playback)
        return res.status(200).json({
          ok: true,
          id: summaryRecord.id,
          text: summaryText,
          audio: audioBuffer.toString("base64"),
          mimeType: "audio/mpeg",
          durationSeconds: estimatedDuration,
          voice,
          speed,
        });
      } catch (ttsError) {
        // Update record with failure
        const errorMessage =
          ttsError instanceof Error
            ? ttsError.message
            : "TTS generation failed";
        await withPgClient(async client => {
          await client.query(
            `UPDATE audio_summaries
             SET status = 'failed', error_message = $1
             WHERE id = $2`,
            [errorMessage, summaryRecord.id]
          );
        });

        logger.error("TTS generation failed", ttsError as Error);
        return res.status(500).json({ error: errorMessage });
      }
    }

    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "Method not allowed" });
  } catch (error) {
    logger.error("Audio summary handler failed", error as Error);
    const status = (error as { status?: number }).status ?? 500;
    const message = (error as Error).message ?? "Unexpected error";
    return res.status(status).json({ error: message });
  }
}
