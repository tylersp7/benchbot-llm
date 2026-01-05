// TEMP FIX: Disabled server-only causing Vercel runtime errors
// import 'server-only';
/**
 * Competitor Creative Monitoring Module
 *
 * STATUS: PLACEHOLDER (Requires Implementation)
 * This module provides the structure for competitor creative monitoring
 * but uses placeholder scraping logic. Production use requires:
 * - Headless browser (Puppeteer/Playwright) for JS-rendered content
 * - Ad library APIs (Meta Ad Library, Google Ads Transparency Center)
 * - Third-party scraping service (Apify, ScrapingBee)
 * - Proxy rotation for large-scale scraping
 *
 * PURPOSE:
 * Scrapes and monitors competitor ad creatives for competitive intelligence.
 * Extracts metadata like landing pages, ad copy, CTAs, and images to
 * inform advertising strategy and creative development.
 *
 * FEATURES:
 * - Competitor domain management (ext_competitors table)
 * - Landing page scraping with status tracking
 * - Creative metadata extraction (title, description, CTA, images)
 * - Stale content detection and re-scraping
 * - Error tracking per-creative for debugging
 *
 * FLOW:
 * 1. Fetch competitor domains from ext_competitors table
 * 2. Scrape landing pages and ad metadata (placeholder adapters)
 * 3. Extract structured creative data (title, description, CTA, images)
 * 4. Store in ext_competitor_creatives with status tracking
 * 5. Mark stale creatives for re-scraping after N days
 *
 * DATABASE TABLES REQUIRED:
 * - ext_competitors: List of competitor domains per org
 * - ext_competitor_creatives: Scraped creative data with status
 *
 * COST:
 * - FREE (placeholder): Current implementation uses basic fetch
 * - PAID (production): Headless browser hosting, scraping APIs
 *
 * LIMITATIONS:
 * - Current scraping is basic (no JS rendering)
 * - No actual metadata extraction implemented
 * - Rate limiting is minimal (1 req/second)
 * - No proxy support for avoiding blocks
 *
 * USED BY:
 * - Not called by buildContextPack.ts
 * - Intended for scheduled batch jobs
 * - Manual triggering via admin UI
 *
 * @module lib/external/competitor-creatives
 * @status placeholder
 * @mode batch
 * @cost free (placeholder) / paid (production)
 */

import { withPgClient } from "../../lib/server/db";

export type CreativeStatus = "pending" | "fetched" | "error" | "stale";

export interface CompetitorCreative {
  id?: number;
  orgId: string;
  competitorId?: number;
  domain: string;
  url: string;
  title?: string;
  description?: string;
  meta?: {
    images?: string[];
    cta_text?: string;
    cta_url?: string;
    platform?: string;
    ad_format?: string;
    [key: string]: unknown;
  };
  fetchedAt?: string;
  status: CreativeStatus;
  errorMessage?: string;
}

export interface Competitor {
  id: number;
  orgId: string;
  domain: string;
  label?: string;
  createdAt: string;
}

export interface ScrapedCreative {
  url: string;
  title: string;
  description: string;
  images: string[];
  cta_text?: string;
  cta_url?: string;
  platform?: string;
}

/**
 * Scrape a landing page for creative metadata
 *
 * NOTE: This is a placeholder implementation. In production, you would:
 * 1. Use a headless browser (Puppeteer/Playwright) for JavaScript-rendered content
 * 2. Use an ad library API (Meta Ad Library, Google Ads Transparency Center)
 * 3. Use a third-party scraping service (Apify, ScrapingBee)
 * 4. Implement rate limiting and retry logic
 * 5. Handle anti-scraping measures (proxies, user agents, delays)
 */
async function scrapeLandingPage(url: string): Promise<ScrapedCreative> {
  // PLACEHOLDER: Replace with actual scraping logic
  //
  // Example using headless browser:
  // const browser = await puppeteer.launch();
  // const page = await browser.newPage();
  // await page.goto(url);
  // const title = await page.$eval('h1', el => el.textContent);
  // const description = await page.$eval('meta[name="description"]', el => el.content);
  // const images = await page.$$eval('img', imgs => imgs.map(i => i.src));
  // await browser.close();
  //
  // For now, return mock data

  try {
    // Simple fetch to check if URL is valid
    const response = await fetch(url, {
      headers: {
        "User-Agent": "BenchBot/1.0 (Competitive Intelligence Bot)",
      },
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    // In production, parse HTML and extract metadata
    // For now, return placeholder data
    return {
      url,
      title: `Landing Page: ${new URL(url).hostname}`,
      description:
        "Placeholder creative description - implement actual scraping logic",
      images: [],
      platform: "web",
    };
  } catch (error) {
    throw new Error(
      `Scraping failed: ${error instanceof Error ? error.message : String(error)}`
    );
  }
}

/**
 * Store competitor creative in database
 */
async function storeCreative(creative: CompetitorCreative): Promise<number> {
  return withPgClient(async client => {
    const { rows } = await client.query<{ id: number }>(
      `INSERT INTO ext_competitor_creatives
       (org_id, competitor_id, domain, url, title, description, meta, fetched_at, status, error_message)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (org_id, url) DO UPDATE
       SET title = EXCLUDED.title,
           description = EXCLUDED.description,
           meta = EXCLUDED.meta,
           fetched_at = EXCLUDED.fetched_at,
           status = EXCLUDED.status,
           error_message = EXCLUDED.error_message
       RETURNING id`,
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
    const inserted = rows[0];
    if (!inserted) {
      throw new Error("Failed to upsert competitor creative");
    }
    return inserted.id;
  });
}

/**
 * Fetch competitors for an org
 */
export async function fetchCompetitors(orgId: string): Promise<Competitor[]> {
  return withPgClient(async client => {
    const { rows } = await client.query<Competitor>(
      `SELECT id, org_id AS "orgId", domain, label, created_at AS "createdAt"
       FROM ext_competitors
       WHERE org_id = $1
       ORDER BY created_at DESC`,
      [orgId]
    );
    return rows;
  });
}

/**
 * Fetch competitor creatives for an org
 */
export async function fetchCompetitorCreatives(
  orgId: string,
  options?: {
    competitorId?: number;
    status?: CreativeStatus;
    limit?: number;
  }
): Promise<CompetitorCreative[]> {
  return withPgClient(async client => {
    let query = `
      SELECT id, org_id AS "orgId", competitor_id AS "competitorId", domain, url,
             title, description, meta, fetched_at AS "fetchedAt", status, error_message AS "errorMessage"
      FROM ext_competitor_creatives
      WHERE org_id = $1
    `;
    const params: unknown[] = [orgId];

    if (options?.competitorId) {
      params.push(options.competitorId);
      query += ` AND competitor_id = $${params.length}`;
    }

    if (options?.status) {
      params.push(options.status);
      query += ` AND status = $${params.length}`;
    }

    query += ` ORDER BY fetched_at DESC`;

    if (options?.limit) {
      params.push(options.limit);
      query += ` LIMIT $${params.length}`;
    }

    const { rows } = await client.query<CompetitorCreative>(query, params);
    return rows;
  });
}

/**
 * Scrape competitor creatives
 *
 * Process:
 * 1. Fetch competitors for org
 * 2. For each competitor, scrape their landing page
 * 3. Extract creative metadata
 * 4. Store in database with status tracking
 */
export async function scrapeCompetitorCreatives(
  orgId: string,
  options?: {
    competitorIds?: number[];
    maxCreativesPerCompetitor?: number;
  }
): Promise<{
  creativesScraped: number;
  creativesErrored: number;
  creatives: CompetitorCreative[];
}> {
  const { competitorIds, maxCreativesPerCompetitor = 5 } = options || {};

  let creativesScraped = 0;
  let creativesErrored = 0;
  const creatives: CompetitorCreative[] = [];

  // 1. Fetch competitors
  const competitors = await fetchCompetitors(orgId);
  const targetCompetitors = competitorIds
    ? competitors.filter(c => competitorIds.includes(c.id))
    : competitors;

  // 2. Scrape each competitor
  for (const competitor of targetCompetitors) {
    try {
      // In production, you would:
      // - Fetch multiple landing pages (homepage, product pages, pricing, etc.)
      // - Use ad library APIs to get actual ad creatives
      // - Implement rate limiting to avoid being blocked
      // - Use proxy rotation for large-scale scraping

      // For now, just scrape the homepage
      const landingPages = [
        `https://${competitor.domain}`,
        `https://${competitor.domain}/pricing`,
        `https://${competitor.domain}/features`,
      ].slice(0, maxCreativesPerCompetitor);

      for (const url of landingPages) {
        try {
          const scraped = await scrapeLandingPage(url);

          const meta: NonNullable<CompetitorCreative["meta"]> = {
            images: scraped.images,
          };
          if (scraped.cta_text) {
            meta.cta_text = scraped.cta_text;
          }
          if (scraped.cta_url) {
            meta.cta_url = scraped.cta_url;
          }
          if (scraped.platform) {
            meta.platform = scraped.platform;
          }

          const creative: CompetitorCreative = {
            orgId,
            competitorId: competitor.id,
            domain: competitor.domain,
            url: scraped.url,
            title: scraped.title,
            description: scraped.description,
            meta,
            fetchedAt: new Date().toISOString(),
            status: "fetched",
          };

          await storeCreative(creative);
          creatives.push(creative);
          creativesScraped++;
        } catch (error) {
          // Store error for this specific creative
          const errorCreative: CompetitorCreative = {
            orgId,
            competitorId: competitor.id,
            domain: competitor.domain,
            url,
            status: "error",
            errorMessage:
              error instanceof Error ? error.message : String(error),
            fetchedAt: new Date().toISOString(),
          };

          await storeCreative(errorCreative);
          creativesErrored++;
        }

        // Rate limiting: Add delay between requests
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
    } catch (error) {
      console.error(`Error scraping competitor ${competitor.domain}:`, error);
      creativesErrored++;
    }
  }

  return {
    creativesScraped,
    creativesErrored,
    creatives,
  };
}

/**
 * Mark stale creatives for re-scraping
 *
 * Creatives older than `staleDays` are marked as stale and can be re-scraped.
 */
export async function markStaleCreatives(
  orgId: string,
  staleDays = 30
): Promise<number> {
  return withPgClient(async client => {
    const { rows } = await client.query<{ count: number }>(
      `UPDATE ext_competitor_creatives
       SET status = 'stale'
       WHERE org_id = $1
         AND status = 'fetched'
         AND fetched_at < NOW() - INTERVAL '1 day' * $2
       RETURNING count(*)`,
      [orgId, staleDays]
    );
    return rows[0]?.count || 0;
  });
}

/**
 * Delete creatives for a competitor
 */
export async function deleteCompetitorCreatives(
  orgId: string,
  competitorId: number
): Promise<number> {
  return withPgClient(async client => {
    const { rows } = await client.query<{ count: number }>(
      `DELETE FROM ext_competitor_creatives
       WHERE org_id = $1 AND competitor_id = $2
       RETURNING count(*)`,
      [orgId, competitorId]
    );
    return rows[0]?.count || 0;
  });
}
