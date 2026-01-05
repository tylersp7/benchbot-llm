/**
 * Security utilities for BenchBot application
 *
 * REASONING:
 * Provides centralized security functions to prevent XSS, CSV injection,
 * and other security vulnerabilities throughout the application.
 *
 * DESIGN DECISIONS:
 * - Uses DOMPurify for HTML sanitization
 * - Zod schemas for input validation
 * - Specific CSV injection protection
 * - File upload security validation
 */

import DOMPurify from "dompurify";
import { z } from "zod";

// Configure DOMPurify for browser-only usage (disable server-side rendering)
const createPurifier = () => {
  if (typeof window !== "undefined") {
    return DOMPurify;
  }

  // For server-side rendering, return a simple fallback
  return {
    sanitize: (html: string) => {
      // Basic HTML escaping for server-side
      return html
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
    },
  };
};

/**
 * Sanitizes HTML content to prevent XSS attacks
 */
export function sanitizeHTML(html: string): string {
  const purifier = createPurifier();
  if (typeof window !== "undefined") {
    // Browser-side with full DOMPurify options
    return (purifier as typeof DOMPurify).sanitize(html, {
      ALLOWED_TAGS: ["b", "i", "em", "strong", "p", "br", "ul", "ol", "li"],
      ALLOWED_ATTR: ["class"],
      FORBID_TAGS: ["script", "object", "embed", "link", "style"],
    });
  } else {
    // Server-side with fallback sanitizer
    return purifier.sanitize(html);
  }
}

/**
 * Sanitizes text for safe HTML insertion
 */
export function sanitizeText(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;")
    .replace(/\//g, "&#x2F;");
}

/**
 * Prevents CSV injection attacks
 */
export function sanitizeCSVValue(value: string): string {
  if (!value) return "";

  const stringValue = String(value);

  // Check for CSV injection patterns
  const dangerousChars = /^[=+\-@\t\r]/;

  if (dangerousChars.test(stringValue)) {
    // Prefix with single quote to neutralize formula execution
    return "'" + stringValue;
  }

  // Escape quotes and wrap in quotes if contains comma, quote, or newline
  if (
    stringValue.includes(",") ||
    stringValue.includes('"') ||
    stringValue.includes("\n")
  ) {
    return '"' + stringValue.replace(/"/g, '""') + '"';
  }

  return stringValue;
}

/**
 * Validation schemas for user inputs
 */
export const schemas = {
  clientName: z
    .string()
    .min(1, "Client name is required")
    .max(100, "Client name too long")
    .regex(/^[a-zA-Z0-9\s\-_.,()]+$/, "Invalid characters in client name"),

  analystNotes: z.string().max(2000, "Analyst notes too long").optional(),

  csvFile: z.object({
    name: z.string().regex(/\.(csv)$/i, "File must be a CSV"),
    size: z.number().max(10 * 1024 * 1024, "File too large (max 10MB)"),
    type: z
      .string()
      .regex(/^text\/csv$|^application\/vnd\.ms-excel$/, "Invalid file type"),
  }),

  topChannels: z
    .number()
    .int("Must be a whole number")
    .min(1, "Must be at least 1")
    .max(20, "Cannot exceed 20"),

  industry: z.enum(
    [
      "b2b_saas",
      "ecommerce",
      "healthcare",
      "real_estate",
      "professional_services",
    ],
    {
      errorMap: () => ({ message: "Invalid industry selection" }),
    }
  ),

  enableForecasting: z.boolean(),
};

/**
 * Validates and sanitizes form data
 */
type FormInput = Record<string, unknown>;

export function validateFormData(data: FormInput) {
  const validatedData = {
    clientName: schemas.clientName.parse(
      (data["client_name"] ?? data["clientName"]) as string
    ),
    analystNotes: schemas.analystNotes.parse(
      (data["analyst_notes"] ?? data["analystNotes"]) as string | undefined
    ),
    topChannels: schemas.topChannels.parse(
      Number(data["top_channels"] ?? data["topChannels"]) || 3
    ),
    industry: schemas.industry.parse(
      (data["industry"] as string | undefined) ?? "b2b_saas"
    ),
    enableForecasting: schemas.enableForecasting.parse(
      data["enable_forecasting"] === "true" ||
        data["enableForecasting"] === true
    ),
    rankBy: z
      .string()
      .optional()
      .parse((data["rank_by"] ?? data["rankBy"]) as string | undefined),
  };

  return validatedData;
}

/**
 * Validates uploaded file security
 */
type UploadedFileLike = {
  originalFilename?: string | null;
  name?: string | null;
  size?: number;
  mimetype?: string | null;
  type?: string | null;
};

export function validateFileUpload(file: UploadedFileLike): boolean {
  try {
    schemas.csvFile.parse({
      name: file.originalFilename || file.name,
      size: file.size,
      type: file.mimetype || file.type,
    });
    return true;
  } catch (error) {
    if (process.env.NODE_ENV !== "production") {
      // eslint-disable-next-line no-console
      console.warn("File validation failed:", error);
    }
    return false;
  }
}

/**
 * Rate limiting helper
 */
export class RateLimiter {
  private requests: Map<string, number[]> = new Map();

  constructor(
    private maxRequests: number = 10,
    private windowMs: number = 60 * 1000 // 1 minute
  ) {}

  isAllowed(identifier: string): boolean {
    const now = Date.now();
    const requests = this.requests.get(identifier) || [];

    // Remove old requests outside the window
    const validRequests = requests.filter(time => now - time < this.windowMs);

    if (validRequests.length >= this.maxRequests) {
      return false;
    }

    validRequests.push(now);
    this.requests.set(identifier, validRequests);

    return true;
  }
}

/**
 * Security headers helper
 */
export function getSecurityHeaders(): Record<string, string> {
  return {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "X-XSS-Protection": "1; mode=block",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Content-Security-Policy":
      "default-src 'self'; " +
      "script-src 'self' 'unsafe-eval' 'unsafe-inline'; " +
      "style-src 'self' 'unsafe-inline'; " +
      "img-src 'self' data: blob:; " +
      "font-src 'self' data:; " +
      "connect-src 'self' https://api.openai.com; " +
      "frame-ancestors 'none';",
  };
}
