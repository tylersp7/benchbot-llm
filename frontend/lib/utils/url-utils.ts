/**
 * URL Normalization Utilities
 *
 * Accepts flexible URL input formats and normalizes to canonical form.
 * Per spec: "Enter your website, like lagraphia.com. We will handle the rest."
 *
 * Accepts:
 * - lagraphia.com
 * - www.lagraphia.com
 * - https://lagraphia.com/
 * - http://lagraphia.com/path
 *
 * Normalizes to: https://lagraphia.com (canonical form)
 */

export interface NormalizedUrl {
  /** Original user input */
  raw: string;
  /** Canonical URL with https:// protocol, no trailing slash */
  canonical: string;
  /** Domain without www prefix */
  domain: string;
  /** Whether the URL appears valid */
  isValid: boolean;
  /** Validation error message if invalid */
  error?: string;
}

/**
 * Validates and normalizes a website URL input
 *
 * @param input - User-provided URL (can be domain-only, with/without protocol)
 * @returns NormalizedUrl with canonical form and validation status
 *
 * @example
 * normalizeWebsiteUrl('lagraphia.com')
 * // => { raw: 'lagraphia.com', canonical: 'https://lagraphia.com', domain: 'lagraphia.com', isValid: true }
 *
 * normalizeWebsiteUrl('www.example.com/page/')
 * // => { raw: 'www.example.com/page/', canonical: 'https://example.com', domain: 'example.com', isValid: true }
 */
export function normalizeWebsiteUrl(input: string): NormalizedUrl {
  const raw = input.trim();

  if (!raw) {
    return {
      raw: "",
      canonical: "",
      domain: "",
      isValid: false,
      error: "Please enter your website URL",
    };
  }

  try {
    // Add protocol if missing (required for URL parsing)
    let urlString = raw;
    if (!/^https?:\/\//i.test(urlString)) {
      urlString = `https://${urlString}`;
    }

    const url = new URL(urlString);

    // Extract hostname and remove www prefix
    let domain = url.hostname.toLowerCase();
    if (domain.startsWith("www.")) {
      domain = domain.slice(4);
    }

    // Validate domain structure (must have at least one dot and valid TLD)
    const domainParts = domain.split(".");
    if (domainParts.length < 2) {
      return {
        raw,
        canonical: "",
        domain: "",
        isValid: false,
        error: "Please enter a valid domain (e.g., example.com)",
      };
    }

    // Check for valid TLD (at least 2 characters)
    const tld = domainParts[domainParts.length - 1];
    if (tld.length < 2) {
      return {
        raw,
        canonical: "",
        domain: "",
        isValid: false,
        error: "Please enter a valid domain with a proper extension",
      };
    }

    // Check for localhost or IP addresses (not allowed)
    if (
      domain === "localhost" ||
      /^(\d{1,3}\.){3}\d{1,3}$/.test(domain)
    ) {
      return {
        raw,
        canonical: "",
        domain: "",
        isValid: false,
        error: "Please enter a real website domain, not localhost or IP address",
      };
    }

    // Build canonical URL (https, no www, no trailing slash, no path)
    const canonical = `https://${domain}`;

    return {
      raw,
      canonical,
      domain,
      isValid: true,
    };
  } catch {
    return {
      raw,
      canonical: "",
      domain: "",
      isValid: false,
      error: "Please enter a valid website URL",
    };
  }
}

/**
 * Quick validation check without full normalization
 * Useful for live validation feedback
 */
export function isValidWebsiteUrl(input: string): boolean {
  return normalizeWebsiteUrl(input).isValid;
}

/**
 * Get just the domain from a URL input
 */
export function extractDomain(input: string): string {
  const normalized = normalizeWebsiteUrl(input);
  return normalized.domain;
}

/**
 * Format URL for display with visual feedback
 * Shows the canonical form as the user types
 */
export function formatUrlForPreview(input: string): {
  preview: string;
  isValid: boolean;
} {
  const normalized = normalizeWebsiteUrl(input);
  if (!normalized.isValid || !input.trim()) {
    return { preview: "", isValid: false };
  }
  return { preview: normalized.canonical, isValid: true };
}
