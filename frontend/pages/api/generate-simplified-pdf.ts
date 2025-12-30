/**
 * Simplified PDF Generation API
 *
 * Generates a 1-page TL;DR PDF report with:
 * - Metrics-first layout with 6 KPI cards
 * - AI-simplified executive summary (optional)
 * - Mini trend chart
 * - Top 3 recommendations
 * - Branded header/footer
 *
 * SECURITY:
 * - Requires authenticated Clerk user session
 * - Validates organization access
 */

import type { NextApiRequest, NextApiResponse } from 'next';
import { readFileSync, existsSync } from 'fs';
import path from 'path';
import jsPDF from 'jspdf';
import { authenticateApiRequest } from '../../lib/server/auth';
import { requireAccess, logAudit } from '../../lib/server/authz';
import { withPgClient } from '../../lib/server/db';
import { generateSimplifiedPdf } from '../../lib/pdf/simplified-report';
import { SimplifyReportContent } from '../../lib/server/simplify-content';
import type { ClientReportV2 } from '../../lib/report-dto';

// Font paths for PDF rendering
const FONT_REGULAR_PATH = '@fontsource/noto-sans/files/noto-sans-latin-400-normal.ttf';
const FONT_BOLD_PATH = '@fontsource/noto-sans/files/noto-sans-latin-700-normal.ttf';
const FONT_REGULAR_PUBLIC = path.join(process.cwd(), 'public', 'fonts', 'NotoSans-Regular.ttf');
const FONT_BOLD_PUBLIC = path.join(process.cwd(), 'public', 'fonts', 'NotoSans-Bold.ttf');

// Font loading with fallback
function loadFontSource(candidates: string[]): string {
  for (const candidate of candidates) {
    try {
      if (candidate.endsWith('.ttf') && existsSync(candidate)) {
        return readFileSync(candidate, 'base64');
      }
      const resolved = require.resolve(candidate);
      return readFileSync(path.resolve(resolved), 'base64');
    } catch {
      // try next candidate
    }
  }
  throw new Error(`Unable to load font from candidates: ${candidates.join(', ')}`);
}

const cachedFonts: { regular?: string; bold?: string } = {};

function registerNotoSans(doc: jsPDF) {
  if (!cachedFonts.regular) {
    cachedFonts.regular = loadFontSource([FONT_REGULAR_PATH, FONT_REGULAR_PUBLIC]);
  }
  if (!cachedFonts.bold) {
    cachedFonts.bold = loadFontSource([FONT_BOLD_PATH, FONT_BOLD_PUBLIC]);
  }

  doc.addFileToVFS('NotoSans-Regular.ttf', cachedFonts.regular);
  doc.addFileToVFS('NotoSans-Bold.ttf', cachedFonts.bold);
  doc.addFont('NotoSans-Regular.ttf', 'NotoSans', 'normal');
  doc.addFont('NotoSans-Bold.ttf', 'NotoSans', 'bold');
  doc.setFont('NotoSans', 'normal');
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    // Authenticate request
    const auth = await authenticateApiRequest(req);
    if (!auth.userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Validate access - requireAccess throws if denied
    await requireAccess(auth, "report", "download", {
      fallbackRoles: ["VIEWER", "ANALYST", "ADMIN", "OWNER"],
    });

    const {
      report,
      reportId,
      useAiSimplification = true,
      branding,
    } = req.body as {
      report?: ClientReportV2;
      reportId?: string;
      useAiSimplification?: boolean;
      branding?: {
        primaryColor?: string;
        logoUrl?: string;
        companyName?: string;
      };
    };

    // Get report data
    let reportData: ClientReportV2;

    if (report) {
      // Use provided report
      reportData = report;
    } else if (reportId) {
      // Fetch report from database
      reportData = await withPgClient(async (client) => {
        const result = await client.query(
          `SELECT report_data FROM generated_reports
           WHERE id = $1 AND org_id = $2`,
          [reportId, auth.orgId]
        );

        if (result.rows.length === 0) {
          throw new Error('Report not found');
        }

        return result.rows[0].report_data as ClientReportV2;
      });
    } else {
      return res.status(400).json({ error: 'Either report or reportId is required' });
    }

    // Optional: Use AI to simplify content
    let simplifiedSummary: string | undefined;
    let simplifiedRecommendations: Array<{
      title: string;
      reason: string;
      emoji?: string;
    }> | undefined;

    if (useAiSimplification) {
      try {
        const simplifier = new SimplifyReportContent();

        // Generate simplified summary (serialize report to string for LLM)
        const summaryResult = await simplifier.simplifyReportSummary(
          JSON.stringify(reportData),
          { userExperienceLevel: 'beginner' }
        );
        if (summaryResult) {
          simplifiedSummary = summaryResult;
        }

        // Generate friendly recommendations (convert metrics array to record)
        const metricsRecord: Record<string, string | number> = {};
        for (const metric of reportData.high_level) {
          metricsRecord[metric.label] = metric.current ?? 0;
        }
        const recsResult = await simplifier.generateFriendlyRecommendations(
          metricsRecord,
          { userExperienceLevel: 'beginner' }
        );
        if (recsResult && recsResult.length > 0) {
          simplifiedRecommendations = recsResult.slice(0, 3).map(rec => ({
            title: rec.recommendation,
            reason: rec.impact || '',
            emoji: rec.emoji,
          }));
        }
      } catch (aiError) {
        console.warn('AI simplification failed, using fallback:', aiError);
        // Continue without AI simplification
      }
    }

    // Get branding from org settings if not provided
    let finalBranding = branding;
    if (!finalBranding && auth.orgId) {
      try {
        const brandingData = await withPgClient(async (client) => {
          const result = await client.query(
            `SELECT brand_primary_color, logo_url, company_name
             FROM org_branding WHERE org_id = $1`,
            [auth.orgId]
          );
          return result.rows[0];
        });

        if (brandingData) {
          finalBranding = {
            primaryColor: brandingData.brand_primary_color,
            logoUrl: brandingData.logo_url,
            companyName: brandingData.company_name,
          };
        }
      } catch {
        // Continue without org branding
      }
    }

    // Generate the simplified PDF
    const pdfBuffer = await generateSimplifiedPdf(
      reportData,
      finalBranding,
      simplifiedSummary,
      simplifiedRecommendations
    );

    // Log the export (orgId is required, so provide fallback)
    await logAudit({
      userId: auth.userId,
      orgId: auth.orgId ?? 'unknown',
      action: 'EXPORT_SIMPLIFIED_PDF',
      resource: 'report',
      refId: reportId || reportData.report_id,
      meta: {
        format: 'simplified-pdf',
        aiSimplification: useAiSimplification,
        fileSize: pdfBuffer.byteLength,
      },
    });

    // Generate filename
    const clientSlug = reportData.client_slug || reportData.client_name.toLowerCase().replace(/\s+/g, '-');
    const dateStr = new Date().toISOString().split('T')[0];
    const filename = `${clientSlug}-summary-${dateStr}.pdf`;

    // Return PDF
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', pdfBuffer.byteLength);

    return res.send(Buffer.from(pdfBuffer));
  } catch (error) {
    console.error('Simplified PDF generation error:', error);

    if (error instanceof Error && error.message === 'Report not found') {
      return res.status(404).json({ error: 'Report not found' });
    }

    return res.status(500).json({
      error: 'Failed to generate simplified PDF',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
}

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '10mb',
    },
  },
};
