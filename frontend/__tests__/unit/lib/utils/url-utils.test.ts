/**
 * Tests for URL normalization utilities
 * @jest-environment node
 */
import {
  normalizeWebsiteUrl,
  isValidWebsiteUrl,
  extractDomain,
  formatUrlForPreview,
} from "../../../../lib/utils/url-utils";

describe("normalizeWebsiteUrl", () => {
  describe("valid inputs", () => {
    it("normalizes domain-only input", () => {
      const result = normalizeWebsiteUrl("lagraphia.com");
      expect(result.isValid).toBe(true);
      expect(result.canonical).toBe("https://lagraphia.com");
      expect(result.domain).toBe("lagraphia.com");
      expect(result.raw).toBe("lagraphia.com");
    });

    it("normalizes www prefix", () => {
      const result = normalizeWebsiteUrl("www.example.com");
      expect(result.isValid).toBe(true);
      expect(result.canonical).toBe("https://example.com");
      expect(result.domain).toBe("example.com");
    });

    it("normalizes https URL", () => {
      const result = normalizeWebsiteUrl("https://example.com/");
      expect(result.isValid).toBe(true);
      expect(result.canonical).toBe("https://example.com");
      expect(result.domain).toBe("example.com");
    });

    it("normalizes http URL to https", () => {
      const result = normalizeWebsiteUrl("http://example.com/path");
      expect(result.isValid).toBe(true);
      expect(result.canonical).toBe("https://example.com");
      expect(result.domain).toBe("example.com");
    });

    it("handles mixed case", () => {
      const result = normalizeWebsiteUrl("WWW.EXAMPLE.COM");
      expect(result.isValid).toBe(true);
      expect(result.canonical).toBe("https://example.com");
      expect(result.domain).toBe("example.com");
    });

    it("trims whitespace", () => {
      const result = normalizeWebsiteUrl("  example.com  ");
      expect(result.isValid).toBe(true);
      expect(result.canonical).toBe("https://example.com");
    });

    it("handles subdomains", () => {
      const result = normalizeWebsiteUrl("shop.example.com");
      expect(result.isValid).toBe(true);
      expect(result.canonical).toBe("https://shop.example.com");
      expect(result.domain).toBe("shop.example.com");
    });

    it("handles country TLDs", () => {
      const result = normalizeWebsiteUrl("example.co.uk");
      expect(result.isValid).toBe(true);
      expect(result.canonical).toBe("https://example.co.uk");
      expect(result.domain).toBe("example.co.uk");
    });
  });

  describe("invalid inputs", () => {
    it("rejects empty string", () => {
      const result = normalizeWebsiteUrl("");
      expect(result.isValid).toBe(false);
      expect(result.error).toBe("Please enter your website URL");
    });

    it("rejects whitespace-only", () => {
      const result = normalizeWebsiteUrl("   ");
      expect(result.isValid).toBe(false);
      expect(result.error).toBe("Please enter your website URL");
    });

    it("rejects single word without TLD", () => {
      const result = normalizeWebsiteUrl("example");
      expect(result.isValid).toBe(false);
      expect(result.error).toBe("Please enter a valid domain (e.g., example.com)");
    });

    it("rejects localhost", () => {
      const result = normalizeWebsiteUrl("localhost");
      expect(result.isValid).toBe(false);
      expect(result.error).toBeDefined();
    });

    it("rejects IP addresses", () => {
      const result = normalizeWebsiteUrl("192.168.1.1");
      expect(result.isValid).toBe(false);
      expect(result.error).toBeDefined();
    });

    it("rejects invalid TLD (single char)", () => {
      const result = normalizeWebsiteUrl("example.x");
      expect(result.isValid).toBe(false);
      expect(result.error).toContain("valid domain with a proper extension");
    });
  });
});

describe("isValidWebsiteUrl", () => {
  it("returns true for valid URLs", () => {
    expect(isValidWebsiteUrl("example.com")).toBe(true);
    expect(isValidWebsiteUrl("https://example.com")).toBe(true);
    expect(isValidWebsiteUrl("www.example.com")).toBe(true);
  });

  it("returns false for invalid URLs", () => {
    expect(isValidWebsiteUrl("")).toBe(false);
    expect(isValidWebsiteUrl("localhost")).toBe(false);
    expect(isValidWebsiteUrl("invalid")).toBe(false);
  });
});

describe("extractDomain", () => {
  it("extracts domain from various formats", () => {
    expect(extractDomain("https://example.com/path")).toBe("example.com");
    expect(extractDomain("www.example.com")).toBe("example.com");
    expect(extractDomain("example.com")).toBe("example.com");
  });

  it("returns empty string for invalid input", () => {
    expect(extractDomain("")).toBe("");
    expect(extractDomain("invalid")).toBe("");
  });
});

describe("formatUrlForPreview", () => {
  it("returns preview for valid input", () => {
    const result = formatUrlForPreview("example.com");
    expect(result.isValid).toBe(true);
    expect(result.preview).toBe("https://example.com");
  });

  it("returns empty preview for invalid input", () => {
    const result = formatUrlForPreview("");
    expect(result.isValid).toBe(false);
    expect(result.preview).toBe("");
  });

  it("returns empty preview for whitespace-only", () => {
    const result = formatUrlForPreview("   ");
    expect(result.isValid).toBe(false);
    expect(result.preview).toBe("");
  });
});
