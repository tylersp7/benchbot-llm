/**
 * Tests for HTML Scraper
 *
 * Tests the Cheerio-based HTML scraper for competitor landing pages.
 */

import {
  scrapePage,
  scrapePages,
  extractLandingPageInfo,
} from "@/lib/external/scraping/html-scraper";

// Mock fetch for testing
const mockFetch = jest.fn();
global.fetch = mockFetch;

describe("html-scraper", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("scrapePage", () => {
    it("should extract basic metadata from HTML", async () => {
      const mockHtml = `
        <!DOCTYPE html>
        <html>
        <head>
          <title>Test Page Title</title>
          <meta name="description" content="Test page description">
          <meta property="og:title" content="OG Title">
          <meta property="og:description" content="OG Description">
          <meta property="og:image" content="https://example.com/image.png">
          <link rel="canonical" href="https://example.com/page">
        </head>
        <body>
          <h1>Main Heading</h1>
          <img src="/image1.jpg" alt="Image 1">
          <img src="https://example.com/image2.png" alt="Image 2">
          <a href="/about" class="btn">Learn More</a>
          <button>Sign Up</button>
        </body>
        </html>
      `;

      mockFetch.mockResolvedValueOnce({
        ok: true,
        url: "https://example.com/page",
        text: async () => mockHtml,
      });

      const result = await scrapePage("https://example.com/page");

      expect(result.url).toBe("https://example.com/page");
      expect(result.title).toBe("Test Page Title");
      expect(result.description).toBe("Test page description");
      expect(result.ogTitle).toBe("OG Title");
      expect(result.ogDescription).toBe("OG Description");
      expect(result.ogImage).toBe("https://example.com/image.png");
      expect(result.canonicalUrl).toBe("https://example.com/page");
      expect(result.h1).toBe("Main Heading");
      expect(result.fetchedAt).toBeDefined();
    });

    it("should extract images with absolute URLs", async () => {
      const mockHtml = `
        <html>
        <head><title>Test</title></head>
        <body>
          <img src="/relative/image.jpg">
          <img src="https://cdn.example.com/absolute.png">
          <img src="//protocol-relative.com/image.gif">
        </body>
        </html>
      `;

      mockFetch.mockResolvedValueOnce({
        ok: true,
        url: "https://example.com",
        text: async () => mockHtml,
      });

      const result = await scrapePage("https://example.com", {
        extractImages: true,
      });

      expect(result.images).toContain("https://example.com/relative/image.jpg");
      expect(result.images).toContain("https://cdn.example.com/absolute.png");
    });

    it("should extract CTA buttons matching patterns", async () => {
      const mockHtml = `
        <html>
        <head><title>Test</title></head>
        <body>
          <button>Sign Up Now</button>
          <a href="/demo" class="btn">Book a Demo</a>
          <a href="/start">Get Started</a>
          <a href="/about">About Us</a>
          <button>Subscribe</button>
        </body>
        </html>
      `;

      mockFetch.mockResolvedValueOnce({
        ok: true,
        url: "https://example.com",
        text: async () => mockHtml,
      });

      const result = await scrapePage("https://example.com", {
        extractCTAs: true,
      });

      const ctaTexts = result.ctaButtons.map(c => c.text);
      expect(ctaTexts).toContain("Sign Up Now");
      expect(ctaTexts).toContain("Book a Demo");
      expect(ctaTexts).toContain("Get Started");
      expect(ctaTexts).toContain("Subscribe");
      // "About Us" should NOT be included (not a CTA pattern)
      expect(ctaTexts).not.toContain("About Us");
    });

    it("should extract structured data (JSON-LD)", async () => {
      const mockHtml = `
        <html>
        <head>
          <title>Test</title>
          <script type="application/ld+json">
            {
              "@context": "https://schema.org",
              "@type": "Organization",
              "name": "Example Corp"
            }
          </script>
        </head>
        <body></body>
        </html>
      `;

      mockFetch.mockResolvedValueOnce({
        ok: true,
        url: "https://example.com",
        text: async () => mockHtml,
      });

      const result = await scrapePage("https://example.com", {
        extractStructuredData: true,
      });

      expect(result.structuredData).toBeDefined();
      expect(result.structuredData).toHaveLength(1);
      expect(result.structuredData![0]).toMatchObject({
        "@type": "Organization",
        name: "Example Corp",
      });
    });

    it("should throw on HTTP errors", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 404,
        statusText: "Not Found",
      });

      await expect(scrapePage("https://example.com/notfound")).rejects.toThrow(
        "HTTP 404"
      );
    });

    it("should respect timeout option", async () => {
      mockFetch.mockImplementationOnce((_url, options) => {
        // Verify AbortSignal is passed
        expect(options?.signal).toBeDefined();
        return Promise.resolve({
          ok: true,
          url: "https://example.com",
          text: async () => "<html><head><title>Test</title></head></html>",
        });
      });

      await scrapePage("https://example.com", { timeout: 5000 });

      expect(mockFetch).toHaveBeenCalled();
    });

    it("should use custom user agent", async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        url: "https://example.com",
        text: async () => "<html><head><title>Test</title></head></html>",
      });

      await scrapePage("https://example.com", { userAgent: "CustomBot/1.0" });

      expect(mockFetch).toHaveBeenCalledWith(
        "https://example.com",
        expect.objectContaining({
          headers: expect.objectContaining({
            "User-Agent": "CustomBot/1.0",
          }),
        })
      );
    });
  });

  describe("scrapePages", () => {
    it("should scrape multiple URLs with rate limiting", async () => {
      const mockHtml = "<html><head><title>Test</title></head></html>";
      mockFetch.mockResolvedValue({
        ok: true,
        url: "https://example.com",
        text: async () => mockHtml,
      });

      const urls = [
        "https://example1.com",
        "https://example2.com",
        "https://example3.com",
      ];

      const startTime = Date.now();
      const results = await scrapePages(urls, { delayMs: 100 });
      const elapsed = Date.now() - startTime;

      expect(results.size).toBe(3);
      // Should have delays between requests (at least 2 delays of 100ms each)
      expect(elapsed).toBeGreaterThanOrEqual(150); // Some tolerance
    });

    it("should handle errors for individual URLs", async () => {
      mockFetch
        .mockResolvedValueOnce({
          ok: true,
          url: "https://success.com",
          text: async () => "<html><head><title>Success</title></head></html>",
        })
        .mockRejectedValueOnce(new Error("Network error"))
        .mockResolvedValueOnce({
          ok: true,
          url: "https://success2.com",
          text: async () =>
            "<html><head><title>Success 2</title></head></html>",
        });

      const results = await scrapePages(
        ["https://success.com", "https://error.com", "https://success2.com"],
        { delayMs: 0 }
      );

      expect(results.get("https://success.com")).toHaveProperty(
        "title",
        "Success"
      );
      expect(results.get("https://error.com")).toBeInstanceOf(Error);
      expect(results.get("https://success2.com")).toHaveProperty(
        "title",
        "Success 2"
      );
    });
  });

  describe("extractLandingPageInfo", () => {
    it("should extract key landing page elements", async () => {
      const mockHtml = `
        <html>
        <head>
          <title>Best Product Ever - Pricing</title>
          <meta name="description" content="Get started with our product today">
          <meta property="og:title" content="Best Product Ever">
        </head>
        <body>
          <h1>Transform Your Business</h1>
          <p>Trusted by 10000+ customers worldwide</p>
          <button>Start Free Trial</button>
          <a href="/pricing" class="btn">View Pricing</a>
        </body>
        </html>
      `;

      mockFetch.mockResolvedValueOnce({
        ok: true,
        url: "https://example.com",
        text: async () => mockHtml,
      });

      const result = await extractLandingPageInfo("https://example.com");

      expect(result.headline).toBe("Transform Your Business");
      expect(result.subheadline).toBe("Get started with our product today");
      expect(result.primaryCTA).toBe("Start Free Trial");
      expect(result.pricingMentioned).toBe(true);
    });

    it("should detect social proof patterns", async () => {
      const mockHtml = `
        <html>
        <head>
          <title>Product</title>
          <meta name="description" content="Trusted by 5000+ companies worldwide. Used by leading enterprises.">
        </head>
        <body><h1>Product</h1></body>
        </html>
      `;

      mockFetch.mockResolvedValueOnce({
        ok: true,
        url: "https://example.com",
        text: async () => mockHtml,
      });

      const result = await extractLandingPageInfo("https://example.com");

      expect(result.socialProof.length).toBeGreaterThan(0);
    });
  });
});
