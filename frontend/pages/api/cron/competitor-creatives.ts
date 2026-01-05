/**
 * Competitor Creative Monitoring Cron Job
 *
 * Scheduled job that scrapes competitor ad creatives and landing pages.
 * Runs daily to update the ext_competitor_creatives table.
 *
 * Sources:
 * 1. Meta Ad Library API (if configured) - Official Facebook/Instagram ads
 * 2. Landing page scraping - Homepage, pricing, features pages
 *
 * Schedule: Daily at 4:00 AM UTC (configured in vercel.json)
 *
 * @route POST /api/cron/competitor-creatives
 */

import type { NextApiRequest, NextApiResponse } from "next";
import { withPgClient } from "@/lib/server/db";
import {
  searchCompetitorAds,
  getMetaAdLibraryConfig,
  isMetaAdLibraryConfigured,
  type MetaAdCreative,
} from "@/lib/external/ad-libraries/meta-ad-library";
import {
  scrapePage,
  type ScrapedPage,
} from "@/lib/external/scraping/html-scraper";
import type { CompetitorCreative } from "@/lib/external/competitor-creatives";

interface CronResult {
  ok: boolean;
  orgsProcessed: number;
  competitorsProcessed: number;
  metaAdsFound: number;
  pagesScraped: number;
  errors: number;
  duration: number;
}

// Validate cron token
function validateCronToken(req: NextApiRequest): boolean {
  const cronToken =
    req.headers["x-cron-token"] ||
    req.headers.authorization?.replace("Bearer ", "");
  const expectedToken = process.env.X_CRON_TOKEN;

  if (!expectedToken) {
    console.warn("[cron/competitor-creatives] X_CRON_TOKEN not configured");
    return false;
  }

  return cronToken === expectedToken;
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<CronResult | { error: string }>
) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  if (!validateCronToken(req)) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const startTime = Date.now();
  let orgsProcessed = 0;
  let competitorsProcessed = 0;
  let metaAdsFound = 0;
  let pagesScraped = 0;
  let errors = 0;

  try {
    // Get all orgs with competitors configured
    const orgs = await getOrgsWithCompetitors();
    console.log(`[cron/competitor-creatives] Processing ${orgs.length} orgs`);

    for (const org of orgs) {
      try {
        const result = await processOrgCompetitors(org.orgId, org.competitors);
        competitorsProcessed += result.competitorsProcessed;
        metaAdsFound += result.metaAdsFound;
        pagesScraped += result.pagesScraped;
        errors += result.errors;
        orgsProcessed++;
      } catch (error) {
        console.error(
          `[cron/competitor-creatives] Error processing org ${org.orgId}:`,
          error
        );
        errors++;
      }
    }

    // Mark stale creatives (older than 30 days)
    await markStaleCreatives();

    const duration = Date.now() - startTime;

    console.log(
      `[cron/competitor-creatives] Complete: ${orgsProcessed} orgs, ${competitorsProcessed} competitors, ${metaAdsFound} ads, ${pagesScraped} pages in ${duration}ms`
    );

    return res.status(200).json({
      ok: true,
      orgsProcessed,
      competitorsProcessed,
      metaAdsFound,
      pagesScraped,
      errors,
      duration,
    });
  } catch (error) {
    console.error("[cron/competitor-creatives] Fatal error:", error);
    return res.status(500).json({
      ok: false,
      orgsProcessed,
      competitorsProcessed,
      metaAdsFound,
      pagesScraped,
      errors: errors + 1,
      duration: Date.now() - startTime,
    });
  }
}

interface OrgCompetitors {
  orgId: string;
  competitors: Array<{
    id: number;
    domain: string;
    label?: string;
    metaPageId?: string;
  }>;
}

async function getOrgsWithCompetitors(): Promise<OrgCompetitors[]> {
  return withPgClient(async client => {
    const result = await client.query<{
      org_id: string;
      competitors: Array<{
        id: number;
        domain: string;
        label?: string;
        meta_page_id?: string;
      }>;
    }>(`
      SELECT
        org_id,
        json_agg(
          json_build_object(
            'id', id,
            'domain', domain,
            'label', label,
            'meta_page_id', meta_page_id
          )
        ) as competitors
      FROM ext_competitors
      GROUP BY org_id
    `);

    return result.rows.map(row => ({
      orgId: row.org_id,
      competitors: row.competitors.map(c => ({
        id: c.id,
        domain: c.domain,
        label: c.label,
        metaPageId: c.meta_page_id,
      })),
    }));
  });
}

async function processOrgCompetitors(
  orgId: string,
  competitors: OrgCompetitors["competitors"]
): Promise<{
  competitorsProcessed: number;
  metaAdsFound: number;
  pagesScraped: number;
  errors: number;
}> {
  let competitorsProcessed = 0;
  let metaAdsFound = 0;
  let pagesScraped = 0;
  let errors = 0;

  const metaConfig = getMetaAdLibraryConfig();

  for (const competitor of competitors) {
    try {
      // 1. Fetch Meta ads if configured and we have a page ID
      if (metaConfig && competitor.metaPageId) {
        try {
          const ads = await searchCompetitorAds(
            metaConfig,
            competitor.label || competitor.domain,
            {
              limit: 10,
            }
          );

          for (const ad of ads) {
            await storeMetaAdAsCreative(
              orgId,
              competitor.id,
              competitor.domain,
              ad
            );
            metaAdsFound++;
          }
        } catch (error) {
          console.warn(
            `[cron/competitor-creatives] Meta API error for ${competitor.domain}:`,
            error
          );
          // Continue with landing page scraping
        }
      }

      // 2. Scrape landing pages
      const pagesToScrape = [
        `https://${competitor.domain}`,
        `https://${competitor.domain}/pricing`,
        `https://${competitor.domain}/features`,
        `https://www.${competitor.domain}`,
      ];

      for (const url of pagesToScrape) {
        try {
          const page = await scrapePage(url, {
            timeout: 10000,
            extractCTAs: true,
            extractImages: true,
          });

          await storeScrapedPageAsCreative(
            orgId,
            competitor.id,
            competitor.domain,
            page
          );
          pagesScraped++;
        } catch (error) {
          // Expected for some URLs (404, timeout, etc.)
          // Only count as error if it's the main domain
          if (url === `https://${competitor.domain}`) {
            await storeErrorCreative(
              orgId,
              competitor.id,
              competitor.domain,
              url,
              error instanceof Error ? error.message : String(error)
            );
            errors++;
          }
        }

        // Rate limiting
        await new Promise(resolve => setTimeout(resolve, 1000));
      }

      competitorsProcessed++;
    } catch (error) {
      console.error(
        `[cron/competitor-creatives] Error processing ${competitor.domain}:`,
        error
      );
      errors++;
    }
  }

  return { competitorsProcessed, metaAdsFound, pagesScraped, errors };
}

async function storeMetaAdAsCreative(
  orgId: string,
  competitorId: number,
  domain: string,
  ad: MetaAdCreative
): Promise<void> {
  const creative: CompetitorCreative = {
    orgId,
    competitorId,
    domain,
    url: ad.adSnapshotUrl || `meta://ad/${ad.adArchiveId}`,
    title: ad.adCreativeLinkTitle || ad.pageName,
    description: ad.adCreativeBody || ad.adCreativeLinkDescription,
    meta: {
      platform: "meta",
      ad_format: "ad",
      ad_id: ad.adArchiveId,
      page_id: ad.pageId,
      page_name: ad.pageName,
      cta_text: ad.adCreativeLinkCaption,
      impressions_lower: ad.impressionsLowerBound,
      impressions_upper: ad.impressionsUpperBound,
      spend_lower: ad.spendLowerBound,
      spend_upper: ad.spendUpperBound,
      start_date: ad.adDeliveryStartTime,
      end_date: ad.adDeliveryStopTime,
      platforms: ad.publisherPlatforms,
    },
    fetchedAt: new Date().toISOString(),
    status: "fetched",
  };

  await storeCreative(creative);
}

async function storeScrapedPageAsCreative(
  orgId: string,
  competitorId: number,
  domain: string,
  page: ScrapedPage
): Promise<void> {
  const creative: CompetitorCreative = {
    orgId,
    competitorId,
    domain,
    url: page.url,
    title: page.title,
    description: page.description,
    meta: {
      platform: "web",
      ad_format: "landing_page",
      og_title: page.ogTitle,
      og_description: page.ogDescription,
      og_image: page.ogImage,
      h1: page.h1,
      images: page.images.slice(0, 5),
      cta_text: page.ctaButtons[0]?.text,
      cta_url: page.ctaButtons[0]?.href,
      all_ctas: page.ctaButtons,
    },
    fetchedAt: page.fetchedAt,
    status: "fetched",
  };

  await storeCreative(creative);
}

async function storeErrorCreative(
  orgId: string,
  competitorId: number,
  domain: string,
  url: string,
  errorMessage: string
): Promise<void> {
  const creative: CompetitorCreative = {
    orgId,
    competitorId,
    domain,
    url,
    status: "error",
    errorMessage,
    fetchedAt: new Date().toISOString(),
  };

  await storeCreative(creative);
}

async function storeCreative(creative: CompetitorCreative): Promise<void> {
  await withPgClient(async client => {
    await client.query(
      `INSERT INTO ext_competitor_creatives
       (org_id, competitor_id, domain, url, title, description, meta, fetched_at, status, error_message)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (org_id, url) DO UPDATE
       SET title = EXCLUDED.title,
           description = EXCLUDED.description,
           meta = EXCLUDED.meta,
           fetched_at = EXCLUDED.fetched_at,
           status = EXCLUDED.status,
           error_message = EXCLUDED.error_message`,
      [
        creative.orgId,
        creative.competitorId || null,
        creative.domain,
        creative.url,
        creative.title || null,
        creative.description || null,
        creative.meta ? JSON.stringify(creative.meta) : null,
        creative.fetchedAt || new Date().toISOString(),
        creative.status,
        creative.errorMessage || null,
      ]
    );
  });
}

async function markStaleCreatives(): Promise<number> {
  return withPgClient(async client => {
    const result = await client.query<{ count: string }>(
      `UPDATE ext_competitor_creatives
       SET status = 'stale'
       WHERE status = 'fetched'
         AND fetched_at < NOW() - INTERVAL '30 days'
       RETURNING 1`
    );
    return result.rowCount || 0;
  });
}
