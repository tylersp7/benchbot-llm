# BenchBot Security Fixes Implementation Guide

## Recently Applied Security Fixes

### P0.5: Unsubscribe Token Timing Attack Fix (Applied 2024-12)

**Vulnerability**: The unsubscribe token validation used direct string comparison (`===`) which is vulnerable to timing attacks. An attacker could measure response times to gradually guess each character of a valid token.

**Fix Applied**:

1. **Token Generation**: Changed from reversible base64 encoding to HMAC-SHA256
   - Tokens are now cryptographically signed and cannot be forged without the secret
   - Uses `crypto.createHmac('sha256', secret)` for secure token generation

2. **Token Validation**: Replaced `===` with `crypto.timingSafeEqual()`
   - Constant-time comparison prevents timing attacks
   - Handles different-length tokens safely

3. **Fail Closed**: If `UNSUBSCRIBE_SECRET` is not set, validation fails (returns `false`)

**Files Modified**:

- `/pages/api/email/unsubscribe.ts`

**Required Environment Variable**:

```bash
UNSUBSCRIBE_SECRET=<generate-a-strong-random-secret>
```

**Test Coverage**: `/__tests__/unit/api/email/unsubscribe.test.ts`

---

## Immediate Critical Fixes (Do These First!)

### 1. Fix Authentication - CRITICAL

```bash
# Install authentication packages
npm install @clerk/nextjs jsonwebtoken bcryptjs
npm install --save-dev @types/jsonwebtoken @types/bcryptjs
```

Create `/middleware/auth.ts`:

```typescript
import { authMiddleware } from "@clerk/nextjs";

export default authMiddleware({
  publicRoutes: ["/", "/api/health"],
  ignoredRoutes: [],
});

export const config = {
  matcher: ["/((?!.+\\.[\\w]+$|_next).*)", "/", "/(api|trpc)(.*)"],
};
```

### 2. Secure API Keys - CRITICAL

Create `/lib/crypto.ts`:

```typescript
import crypto from "crypto";

const algorithm = "aes-256-gcm";
const secretKey = crypto.scryptSync(process.env.ENCRYPTION_KEY!, "salt", 32);

export function encryptApiKey(apiKey: string): string {
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(algorithm, secretKey, iv);

  let encrypted = cipher.update(apiKey, "utf8", "hex");
  encrypted += cipher.final("hex");

  const authTag = cipher.getAuthTag();

  return iv.toString("hex") + ":" + authTag.toString("hex") + ":" + encrypted;
}

export function decryptApiKey(encryptedKey: string): string {
  const parts = encryptedKey.split(":");
  const iv = Buffer.from(parts[0], "hex");
  const authTag = Buffer.from(parts[1], "hex");
  const encrypted = parts[2];

  const decipher = crypto.createDecipheriv(algorithm, secretKey, iv);
  decipher.setAuthTag(authTag);

  let decrypted = decipher.update(encrypted, "hex", "utf8");
  decrypted += decipher.final("utf8");

  return decrypted;
}
```

### 3. Fix File Upload Security - CRITICAL

Update `/pages/api/generate-report.ts`:

```typescript
import { IncomingForm } from "formidable";
import { v4 as uuidv4 } from "uuid";
import fileType from "file-type";

export const config = {
  api: {
    bodyParser: false,
    sizeLimit: "5mb",
  },
};

const ALLOWED_TYPES = ["text/csv", "application/vnd.ms-excel"];
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

async function validateFile(file: File): Promise<boolean> {
  // Check file size
  if (file.size > MAX_FILE_SIZE) {
    throw new Error("File too large. Maximum size is 5MB.");
  }

  // Check MIME type
  const buffer = await file.arrayBuffer();
  const type = await fileType.fromBuffer(Buffer.from(buffer));

  if (!type || !ALLOWED_TYPES.includes(type.mime)) {
    throw new Error("Invalid file type. Only CSV files are allowed.");
  }

  // Check for malicious patterns
  const content = Buffer.from(buffer).toString("utf8");
  const dangerousPatterns = [
    /^[=+\-@]/m, // Formula injection
    /<script/i, // Script tags
    /javascript:/i, // JavaScript protocol
    /on\w+=/i, // Event handlers
  ];

  for (const pattern of dangerousPatterns) {
    if (pattern.test(content)) {
      throw new Error("File contains potentially dangerous content.");
    }
  }

  return true;
}
```

## High Priority Fixes

### 4. Update Vulnerable Dependencies

```bash
# Update jsPDF to fix vulnerabilities
npm uninstall jspdf
npm install jspdf@3.0.2

# Install DOMPurify for sanitization
npm install dompurify isomorphic-dompurify
npm install --save-dev @types/dompurify

# Audit and fix all vulnerabilities
npm audit fix --force
```

### 5. Add Input Validation

Install validation library:

```bash
npm install zod
```

Create `/lib/validation.ts`:

```typescript
import { z } from "zod";

export const reportRequestSchema = z.object({
  clientName: z
    .string()
    .min(1, "Client name is required")
    .max(100, "Client name too long")
    .regex(/^[a-zA-Z0-9\s\-_.]+$/, "Invalid characters in client name"),

  analystNotes: z.string().max(1000, "Notes too long").optional(),

  enableForecasting: z.boolean().optional(),

  industry: z
    .enum([
      "b2b_saas",
      "ecommerce",
      "healthcare",
      "real_estate",
      "professional_services",
    ])
    .optional(),
});

export const emailRequestSchema = z.object({
  to: z.string().email("Invalid email address"),
  report: z.object({
    client_name: z.string(),
    metrics: z.record(z.any()).optional(),
    insights: z.any().optional(),
    recommendations: z.any().optional(),
  }),
  sendCopy: z.boolean().optional(),
});

// CSV data validation
export const csvRowSchema = z
  .object({
    Date: z.string(),
    Spend: z.coerce.number().min(0),
    Impressions: z.coerce.number().min(0),
    Clicks: z.coerce.number().min(0),
    Leads: z.coerce.number().min(0),
    Conversions: z.coerce.number().min(0),
  })
  .passthrough(); // Allow additional columns

export function validateCSVData(data: any[]): boolean {
  const MAX_ROWS = 10000;
  const MAX_COLUMNS = 50;

  if (data.length > MAX_ROWS) {
    throw new Error(`CSV exceeds maximum of ${MAX_ROWS} rows`);
  }

  for (const row of data) {
    if (Object.keys(row).length > MAX_COLUMNS) {
      throw new Error(`CSV exceeds maximum of ${MAX_COLUMNS} columns`);
    }

    // Validate each row structure
    csvRowSchema.parse(row);
  }

  return true;
}
```

### 6. Implement Rate Limiting

```bash
npm install express-rate-limit
npm install --save-dev @types/express-rate-limit
```

Create `/middleware/rateLimiter.ts`:

```typescript
import rateLimit from "express-rate-limit";
import { NextApiRequest, NextApiResponse } from "next";

const rateLimiters = {
  general: rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100,
    message: "Too many requests, please try again later.",
    standardHeaders: true,
    legacyHeaders: false,
  }),

  report: rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 10,
    message: "Report generation limit exceeded. Please try again later.",
    skipSuccessfulRequests: false,
  }),

  email: rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 5,
    message: "Email sending limit exceeded.",
  }),
};

export function applyRateLimit(
  limiterType: keyof typeof rateLimiters = "general"
) {
  return (req: NextApiRequest, res: NextApiResponse) => {
    return new Promise((resolve, reject) => {
      rateLimiters[limiterType](req as any, res as any, (result: any) => {
        if (result instanceof Error) {
          reject(result);
        } else {
          resolve(result);
        }
      });
    });
  };
}
```

### 7. Add Security Headers

Create `/middleware/securityHeaders.ts`:

```typescript
import { NextApiRequest, NextApiResponse } from "next";

export function addSecurityHeaders(res: NextApiResponse) {
  // Prevent clickjacking
  res.setHeader("X-Frame-Options", "DENY");

  // Prevent MIME type sniffing
  res.setHeader("X-Content-Type-Options", "nosniff");

  // Enable XSS protection
  res.setHeader("X-XSS-Protection", "1; mode=block");

  // Control referrer information
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");

  // Content Security Policy
  res.setHeader(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: https:",
      "font-src 'self' data:",
      "connect-src 'self' https://api.openai.com",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; ")
  );

  // Strict Transport Security (HTTPS only)
  if (process.env.NODE_ENV === "production") {
    res.setHeader(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains; preload"
    );
  }

  // Permissions Policy
  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()"
  );
}
```

## Medium Priority Fixes

### 8. Sanitize User Input

Update all components to use DOMPurify:

```typescript
import DOMPurify from 'isomorphic-dompurify';

// Sanitize user input before rendering
function sanitizeInput(input: string): string {
  return DOMPurify.sanitize(input, {
    ALLOWED_TAGS: ['b', 'i', 'em', 'strong', 'br', 'p', 'span'],
    ALLOWED_ATTR: ['class'],
    KEEP_CONTENT: true,
    RETURN_TRUSTED_TYPE: false
  });
}

// Safe rendering in components
<div dangerouslySetInnerHTML={{
  __html: sanitizeInput(userContent)
}} />
```

### 9. Implement Secure Logging

Create `/lib/securityLogger.ts`:

```typescript
import winston from "winston";
import crypto from "crypto";

const securityLogger = winston.createLogger({
  level: "info",
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.json()
  ),
  defaultMeta: { service: "benchbot-security" },
  transports: [
    new winston.transports.File({
      filename: "logs/security.log",
      level: "warn",
    }),
    new winston.transports.File({
      filename: "logs/audit.log",
      level: "info",
    }),
  ],
});

// Don't log sensitive data
function sanitizeLogData(data: any): any {
  const sensitive = ["password", "apiKey", "token", "secret", "authorization"];

  if (typeof data === "object") {
    const sanitized = { ...data };

    for (const key of Object.keys(sanitized)) {
      if (sensitive.some(s => key.toLowerCase().includes(s))) {
        sanitized[key] = "[REDACTED]";
      } else if (typeof sanitized[key] === "object") {
        sanitized[key] = sanitizeLogData(sanitized[key]);
      }
    }

    return sanitized;
  }

  return data;
}

export function logSecurityEvent(
  event: string,
  level: "info" | "warn" | "error",
  metadata: any = {}
) {
  const eventId = crypto.randomBytes(16).toString("hex");

  securityLogger.log(level, event, {
    eventId,
    timestamp: new Date().toISOString(),
    ...sanitizeLogData(metadata),
  });

  return eventId;
}
```

### 10. Add CORS Configuration

Create `/lib/cors.ts`:

```typescript
import Cors from "cors";
import { NextApiRequest, NextApiResponse } from "next";

const cors = Cors({
  methods: ["GET", "POST", "OPTIONS"],
  origin: (origin, callback) => {
    const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(",") || [
      "https://benchbot.ai",
      "https://www.benchbot.ai",
    ];

    // Allow requests with no origin (like mobile apps)
    if (!origin) return callback(null, true);

    if (allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error("Not allowed by CORS"));
    }
  },
  credentials: true,
  optionsSuccessStatus: 200,
});

export function runCors(req: NextApiRequest, res: NextApiResponse) {
  return new Promise((resolve, reject) => {
    cors(req as any, res as any, (result: any) => {
      if (result instanceof Error) {
        reject(result);
      } else {
        resolve(result);
      }
    });
  });
}
```

## Environment Variables Update

Add to `.env.local`:

```bash
# Security Keys (generate strong random values)
JWT_SECRET=your-256-bit-secret-here
ENCRYPTION_KEY=your-encryption-key-here
SESSION_SECRET=your-session-secret-here

# CORS Configuration
ALLOWED_ORIGINS=https://benchbot.ai,https://www.benchbot.ai

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100

# Security Features
ENABLE_SECURITY_HEADERS=true
ENABLE_RATE_LIMITING=true
ENABLE_AUDIT_LOGGING=true

# API Keys (existing)
OPENAI_API_KEY=sk-...
RESEND_API_KEY=re_...
```

## Testing Security Fixes

Create `/__tests__/security/security.test.ts`:

```typescript
import { describe, test, expect } from "@jest/globals";
import request from "supertest";

describe("Security Tests", () => {
  test("should reject requests without authentication", async () => {
    const response = await request(app).post("/api/generate-report").send({});

    expect(response.status).toBe(401);
  });

  test("should prevent XSS attacks", async () => {
    const maliciousInput = '<script>alert("XSS")</script>';
    const response = await request(app)
      .post("/api/generate-report")
      .set("Authorization", "Bearer valid-token")
      .send({ clientName: maliciousInput });

    expect(response.text).not.toContain("<script>");
  });

  test("should enforce rate limiting", async () => {
    const requests = Array(15)
      .fill(null)
      .map(() => request(app).get("/api/health"));

    const responses = await Promise.all(requests);
    const tooManyRequests = responses.filter(r => r.status === 429);

    expect(tooManyRequests.length).toBeGreaterThan(0);
  });

  test("should validate file uploads", async () => {
    const maliciousFile = Buffer.from('=cmd|"/c calc"');

    const response = await request(app)
      .post("/api/generate-report")
      .set("Authorization", "Bearer valid-token")
      .attach("file", maliciousFile, "malicious.csv");

    expect(response.status).toBe(400);
    expect(response.body.error).toContain("dangerous content");
  });

  test("should include security headers", async () => {
    const response = await request(app).get("/api/health");

    expect(response.headers["x-frame-options"]).toBe("DENY");
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["x-xss-protection"]).toBe("1; mode=block");
  });
});
```

## Deployment Security Checklist

Before deploying to production:

- [ ] All critical vulnerabilities fixed
- [ ] Authentication implemented
- [ ] API keys encrypted and secured
- [ ] File upload validation in place
- [ ] Dependencies updated
- [ ] Rate limiting configured
- [ ] Security headers added
- [ ] Input validation on all endpoints
- [ ] XSS protection implemented
- [ ] CORS properly configured
- [ ] Environment variables secured
- [ ] Audit logging enabled
- [ ] Error messages sanitized
- [ ] Security tests passing
- [ ] Penetration testing completed

## Monitoring Setup

Add monitoring for:

- Failed authentication attempts
- Rate limit violations
- File upload rejections
- API errors (4xx, 5xx)
- Unusual traffic patterns
- Large file uploads
- Repeated validation failures

## Next Steps

1. **Week 1**: Implement all critical fixes
2. **Week 2**: Complete high priority items
3. **Week 3**: Address medium priority issues
4. **Week 4**: Security testing and monitoring
5. **Ongoing**: Regular security audits and updates

## Support

For security concerns or questions:

- Email: security@benchbot.ai
- Documentation: /SECURITY_AUDIT_REPORT.md
- Updates: Check npm audit weekly
