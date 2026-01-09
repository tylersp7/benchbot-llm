import { normalizeWebsiteUrl } from "@/lib/server/onboarding-config";

describe("normalizeWebsiteUrl", () => {
  it("returns null for empty input", () => {
    expect(normalizeWebsiteUrl("")).toBeNull();
    expect(normalizeWebsiteUrl(null)).toBeNull();
    expect(normalizeWebsiteUrl(undefined)).toBeNull();
    expect(normalizeWebsiteUrl("   ")).toBeNull();
  });

  it("normalizes simple domain", () => {
    const result = normalizeWebsiteUrl("example.com");
    expect(result).toEqual({
      raw: "example.com",
      canonical: "https://example.com",
      domain: "example.com",
    });
  });

  it("removes www prefix", () => {
    const result = normalizeWebsiteUrl("www.example.com");
    expect(result?.domain).toBe("example.com");
    expect(result?.canonical).toBe("https://example.com");
  });

  it("removes WWW prefix (case insensitive)", () => {
    const result = normalizeWebsiteUrl("WWW.EXAMPLE.COM");
    expect(result?.domain).toBe("example.com");
  });

  it("handles https:// prefix", () => {
    const result = normalizeWebsiteUrl("https://example.com");
    expect(result?.domain).toBe("example.com");
    expect(result?.raw).toBe("https://example.com");
  });

  it("handles http:// prefix", () => {
    const result = normalizeWebsiteUrl("http://example.com");
    expect(result?.domain).toBe("example.com");
    expect(result?.canonical).toBe("https://example.com");
  });

  it("removes paths", () => {
    const result = normalizeWebsiteUrl("https://example.com/path/to/page");
    expect(result?.domain).toBe("example.com");
  });

  it("handles URL with port", () => {
    const result = normalizeWebsiteUrl("https://example.com:8080");
    expect(result?.domain).toBe("example.com");
  });

  it("handles subdomains", () => {
    const result = normalizeWebsiteUrl("blog.example.com");
    expect(result?.domain).toBe("blog.example.com");
    expect(result?.canonical).toBe("https://blog.example.com");
  });

  it("handles subdomain with www", () => {
    const result = normalizeWebsiteUrl("www.blog.example.com");
    expect(result?.domain).toBe("blog.example.com");
  });

  it("lowercases domain", () => {
    const result = normalizeWebsiteUrl("EXAMPLE.COM");
    expect(result?.domain).toBe("example.com");
  });

  it("handles query strings", () => {
    const result = normalizeWebsiteUrl("example.com?foo=bar");
    expect(result?.domain).toBe("example.com");
  });

  it("trims whitespace", () => {
    const result = normalizeWebsiteUrl("  example.com  ");
    expect(result?.raw).toBe("example.com");
    expect(result?.domain).toBe("example.com");
  });

  it("handles international domains", () => {
    const result = normalizeWebsiteUrl("example.co.uk");
    expect(result?.domain).toBe("example.co.uk");
  });

  it("preserves raw input", () => {
    const result = normalizeWebsiteUrl("WWW.Example.COM/page");
    expect(result?.raw).toBe("WWW.Example.COM/page");
    expect(result?.domain).toBe("example.com");
  });
});
