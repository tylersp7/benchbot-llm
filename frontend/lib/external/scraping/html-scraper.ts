/**
 * Lightweight HTML Scraper
 *
 * Extracts structured data from HTML pages without requiring a headless browser.
 * Uses Cheerio for HTML parsing - much lighter than Playwright/Puppeteer.
 *
 * Limitations:
 * - Cannot execute JavaScript (won't work on SPA/React sites)
 * - Cannot interact with pages (no clicks, forms, etc.)
 * - Some sites may block non-browser requests
 *
 * For JS-rendered content, consider:
 * - Using external services (ScrapingBee, Apify, Browserless)
 * - Scheduled Playwright jobs on dedicated infrastructure
 *
 * @module lib/external/scraping/html-scraper
 */

import * as cheerio from "cheerio";
import type { Element as CheerioElement } from "domhandler";

export interface ScrapedPage {
  url: string;
  title: string;
  description: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  canonicalUrl?: string;
  h1?: string;
  images: string[];
  links: Array<{ href: string; text: string }>;
  ctaButtons: Array<{ text: string; href?: string }>;
  structuredData?: Record<string, unknown>[];
  fetchedAt: string;
}

export interface ScrapeOptions {
  timeout?: number;
  userAgent?: string;
  followRedirects?: boolean;
  extractImages?: boolean;
  extractLinks?: boolean;
  extractCTAs?: boolean;
  extractStructuredData?: boolean;
}

const DEFAULT_OPTIONS: ScrapeOptions = {
  timeout: 10000,
  userAgent:
    "FunnelLift/1.0 (Competitive Intelligence; +https://funnellift.ai)",
  followRedirects: true,
  extractImages: true,
  extractLinks: false,
  extractCTAs: true,
  extractStructuredData: true,
};

// Common CTA patterns
const CTA_PATTERNS = [
  /sign\s*up/i,
  /get\s*started/i,
  /start\s*free/i,
  /try\s*(it\s*)?free/i,
  /book\s*(a\s*)?demo/i,
  /request\s*(a\s*)?demo/i,
  /schedule/i,
  /contact\s*us/i,
  /learn\s*more/i,
  /buy\s*now/i,
  /shop\s*now/i,
  /add\s*to\s*cart/i,
  /subscribe/i,
  /download/i,
  /free\s*trial/i,
];

/**
 * Scrape a URL and extract structured data
 */
export async function scrapePage(
  url: string,
  options: ScrapeOptions = {}
): Promise<ScrapedPage> {
  const opts = { ...DEFAULT_OPTIONS, ...options };

  // Fetch the page
  const response = await fetch(url, {
    headers: {
      "User-Agent": opts.userAgent!,
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.5",
    },
    redirect: opts.followRedirects ? "follow" : "manual",
    signal: AbortSignal.timeout(opts.timeout!),
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
  }

  const html = await response.text();
  const $ = cheerio.load(html);

  // Extract basic metadata
  const title =
    $("title").text().trim() ||
    $('meta[property="og:title"]').attr("content") ||
    "";

  const description =
    $('meta[name="description"]').attr("content") ||
    $('meta[property="og:description"]').attr("content") ||
    "";

  const ogTitle = $('meta[property="og:title"]').attr("content");
  const ogDescription = $('meta[property="og:description"]').attr("content");
  const ogImage = $('meta[property="og:image"]').attr("content");
  const canonicalUrl = $('link[rel="canonical"]').attr("href") || response.url;

  const h1 = $("h1").first().text().trim();

  // Extract images
  const images: string[] = [];
  if (opts.extractImages) {
    $("img").each((_: number, el: CheerioElement) => {
      const src = $(el).attr("src");
      if (src) {
        try {
          const absoluteUrl = new URL(src, url).href;
          if (!images.includes(absoluteUrl)) {
            images.push(absoluteUrl);
          }
        } catch {
          // Invalid URL, skip
        }
      }
    });
  }

  // Extract links
  const links: Array<{ href: string; text: string }> = [];
  if (opts.extractLinks) {
    $("a[href]").each((_: number, el: CheerioElement) => {
      const href = $(el).attr("href");
      const text = $(el).text().trim();
      if (
        href &&
        text &&
        !href.startsWith("#") &&
        !href.startsWith("javascript:")
      ) {
        try {
          const absoluteUrl = new URL(href, url).href;
          links.push({ href: absoluteUrl, text });
        } catch {
          // Invalid URL, skip
        }
      }
    });
  }

  // Extract CTA buttons
  const ctaButtons: Array<{ text: string; href?: string }> = [];
  if (opts.extractCTAs) {
    // Check buttons
    $("button, a.btn, a.button, [role='button'], .cta, [class*='cta']").each(
      (_: number, el: CheerioElement) => {
        const text = $(el).text().trim();
        const href = $(el).attr("href");

        if (text && CTA_PATTERNS.some(pattern => pattern.test(text))) {
          const absoluteHref = href
            ? (() => {
                try {
                  return new URL(href, url).href;
                } catch {
                  return undefined;
                }
              })()
            : undefined;

          ctaButtons.push({ text, href: absoluteHref });
        }
      }
    );

    // Also check links with CTA-like text
    $("a").each((_: number, el: CheerioElement) => {
      const text = $(el).text().trim();
      const href = $(el).attr("href");

      if (
        text &&
        href &&
        CTA_PATTERNS.some(pattern => pattern.test(text)) &&
        !ctaButtons.some(cta => cta.text === text)
      ) {
        try {
          const absoluteHref = new URL(href, url).href;
          ctaButtons.push({ text, href: absoluteHref });
        } catch {
          // Invalid URL, skip
        }
      }
    });
  }

  // Extract structured data (JSON-LD)
  const structuredData: Record<string, unknown>[] = [];
  if (opts.extractStructuredData) {
    $('script[type="application/ld+json"]').each(
      (_: number, el: CheerioElement) => {
        try {
          const json = JSON.parse($(el).html() || "");
          if (Array.isArray(json)) {
            structuredData.push(...json);
          } else {
            structuredData.push(json);
          }
        } catch {
          // Invalid JSON, skip
        }
      }
    );
  }

  return {
    url: response.url,
    title,
    description,
    ogTitle,
    ogDescription,
    ogImage,
    canonicalUrl,
    h1,
    images: images.slice(0, 20), // Limit to 20 images
    links: links.slice(0, 50), // Limit to 50 links
    ctaButtons: ctaButtons.slice(0, 10), // Limit to 10 CTAs
    structuredData: structuredData.length > 0 ? structuredData : undefined,
    fetchedAt: new Date().toISOString(),
  };
}

/**
 * Scrape multiple URLs with rate limiting
 */
export async function scrapePages(
  urls: string[],
  options: ScrapeOptions & { delayMs?: number } = {}
): Promise<Map<string, ScrapedPage | Error>> {
  const results = new Map<string, ScrapedPage | Error>();
  const delayMs = options.delayMs ?? 1000;

  for (const url of urls) {
    try {
      const page = await scrapePage(url, options);
      results.set(url, page);
    } catch (error) {
      results.set(
        url,
        error instanceof Error ? error : new Error(String(error))
      );
    }

    // Rate limiting delay
    if (urls.indexOf(url) < urls.length - 1) {
      await new Promise(resolve => setTimeout(resolve, delayMs));
    }
  }

  return results;
}

/**
 * Extract landing page key info for competitive analysis
 */
export async function extractLandingPageInfo(url: string): Promise<{
  headline: string;
  subheadline?: string;
  primaryCTA?: string;
  valuePropositions: string[];
  pricingMentioned: boolean;
  socialProof: string[];
}> {
  const page = await scrapePage(url, {
    extractCTAs: true,
    extractStructuredData: true,
  });

  // Get headline (h1 or og:title)
  const headline = page.h1 || page.ogTitle || page.title;

  // Try to find subheadline (first h2 or description)
  const subheadline = page.description;

  // Primary CTA is the first one found
  const primaryCTA = page.ctaButtons[0]?.text;

  // Extract value propositions from list items near the top
  const valuePropositions: string[] = [];

  // Check for pricing keywords
  const pricingMentioned =
    page.title.toLowerCase().includes("pricing") ||
    page.description.toLowerCase().includes("pricing") ||
    page.ctaButtons.some(cta => /pricing|plans|subscribe/i.test(cta.text));

  // Extract social proof indicators
  const socialProof: string[] = [];
  const socialProofPatterns = [
    /trusted by \d+/i,
    /\d+[k+]? customers/i,
    /used by .* companies/i,
    /featured in/i,
    /as seen in/i,
    /\d+[k+]? users/i,
  ];

  const pageText = `${page.title} ${page.description}`;
  socialProofPatterns.forEach(pattern => {
    const match = pageText.match(pattern);
    if (match) {
      socialProof.push(match[0]);
    }
  });

  return {
    headline,
    subheadline,
    primaryCTA,
    valuePropositions,
    pricingMentioned,
    socialProof,
  };
}
