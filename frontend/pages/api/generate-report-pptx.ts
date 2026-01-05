import type { NextApiRequest, NextApiResponse } from "next";
import { adaptReportToV2 } from "@/lib/report-dto";
import {
  buildPptxBuffer,
  BrandingSettings,
  PptxExportConfig,
} from "@/lib/pptx-export";
import {
  authenticateApiRequest,
  validateOrgScopedRequest,
} from "@/lib/server/auth";
import { requireAccess, logAudit } from "@/lib/server/authz";
import { withPgClient } from "@/lib/server/db";

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  let auth;
  try {
    auth = await authenticateApiRequest(req, ["VIEWER"]);
    await requireAccess(auth, "report", "download", {
      fallbackRoles: ["VIEWER", "ANALYST", "ADMIN", "OWNER"],
    });
  } catch (error) {
    const err = error as { status?: number; message?: string };
    return res
      .status(err.status ?? 401)
      .json({ error: err.message ?? "Unauthorized" });
  }

  try {
    const { report, slideConfig } = req.body || {};
    if (!report) {
      return res.status(400).json({ error: "Report data required" });
    }

    // Validate slideConfig if provided (optional - uses defaults if not provided)
    const pptxConfig: PptxExportConfig | undefined = slideConfig?.slides
      ? { slides: slideConfig.slides }
      : undefined;

    validateOrgScopedRequest(report, auth);

    const reportV2 = adaptReportToV2(report);

    // Fetch branding settings for the organization
    let brandingSettings: BrandingSettings = {
      logo_url: null,
      brand_primary_color: null,
    };

    try {
      await withPgClient(async client => {
        const result = await client.query(
          `SELECT logo_url, brand_primary_color FROM org_settings WHERE org_id = $1`,
          [auth.orgId]
        );
        if (result.rows.length > 0) {
          const orgSettings = result.rows[0];
          brandingSettings = {
            logo_url: orgSettings.logo_url,
            brand_primary_color: orgSettings.brand_primary_color,
          };
        }
      });
    } catch (dbError) {
      console.error("Failed to fetch org branding settings for PPTX:", dbError);
      // Continue without custom branding if fetching fails
    }

    const buffer = await buildPptxBuffer(
      reportV2,
      brandingSettings,
      pptxConfig
    );
    const filename = `${reportV2.client_slug ?? "funnellift"}_${new Date().toISOString().split("T")[0]}_Presentation.pptx`;

    await logAudit({
      orgId: auth.orgId,
      userId: auth.userId,
      action: "report.download",
      resource: "report",
      refId: reportV2.report_id ?? undefined,
      meta: {
        format: "pptx",
        filename,
        hasLogo: !!brandingSettings.logo_url,
        hasBrandColor: !!brandingSettings.brand_primary_color,
        customSlideConfig: !!pptxConfig,
        slideCount: pptxConfig?.slides?.filter(s => s.enabled).length ?? 10,
      },
    });

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.presentationml.presentation"
    );
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).send(buffer);
  } catch (error) {
    console.error("PPTX generation error:", error);
    return res
      .status(500)
      .json({ error: "Failed to generate PowerPoint report" });
  }
}
