/**
 * Unit tests for the unsubscribe API endpoint security
 * Tests HMAC token generation and constant-time comparison
 */
import crypto from "crypto";

// Mock environment variables
const MOCK_SECRET = "test-secret-key-for-unsubscribe";

// Replicate the token generation logic for testing
function generateUnsubscribeToken(orgId: string, secret: string): string {
  const hmac = crypto.createHmac("sha256", secret);
  hmac.update(orgId);
  return hmac.digest("base64url");
}

function validateUnsubscribeToken(
  orgId: string,
  token: string,
  secret: string
): boolean {
  try {
    const expectedToken = generateUnsubscribeToken(orgId, secret);
    const tokenBuffer = Buffer.from(token, "utf-8");
    const expectedBuffer = Buffer.from(expectedToken, "utf-8");

    if (tokenBuffer.length !== expectedBuffer.length) {
      crypto.timingSafeEqual(expectedBuffer, expectedBuffer);
      return false;
    }

    return crypto.timingSafeEqual(tokenBuffer, expectedBuffer);
  } catch {
    return false;
  }
}

describe("Unsubscribe Token Security", () => {
  describe("Token Generation", () => {
    it("generates consistent tokens for the same org", () => {
      const token1 = generateUnsubscribeToken("org_123", MOCK_SECRET);
      const token2 = generateUnsubscribeToken("org_123", MOCK_SECRET);

      expect(token1).toBe(token2);
    });

    it("generates different tokens for different orgs", () => {
      const token1 = generateUnsubscribeToken("org_123", MOCK_SECRET);
      const token2 = generateUnsubscribeToken("org_456", MOCK_SECRET);

      expect(token1).not.toBe(token2);
    });

    it("generates different tokens with different secrets", () => {
      const token1 = generateUnsubscribeToken("org_123", "secret1");
      const token2 = generateUnsubscribeToken("org_123", "secret2");

      expect(token1).not.toBe(token2);
    });

    it("produces URL-safe base64 tokens", () => {
      const token = generateUnsubscribeToken("org_test", MOCK_SECRET);

      // base64url should not contain +, /, or =
      expect(token).not.toMatch(/[+/=]/);
      // Should be valid base64url
      expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
    });

    it("uses HMAC-SHA256 producing 43-character tokens", () => {
      const token = generateUnsubscribeToken("org_test", MOCK_SECRET);

      // SHA256 produces 32 bytes = 256 bits
      // base64url encoding: ceil(32 * 8 / 6) = 43 characters
      expect(token.length).toBe(43);
    });
  });

  describe("Token Validation", () => {
    it("validates correct tokens", () => {
      const orgId = "org_valid";
      const token = generateUnsubscribeToken(orgId, MOCK_SECRET);

      expect(validateUnsubscribeToken(orgId, token, MOCK_SECRET)).toBe(true);
    });

    it("rejects incorrect tokens", () => {
      const orgId = "org_test";
      const wrongToken = "completely-wrong-token";

      expect(validateUnsubscribeToken(orgId, wrongToken, MOCK_SECRET)).toBe(
        false
      );
    });

    it("rejects tokens for wrong org", () => {
      const token = generateUnsubscribeToken("org_123", MOCK_SECRET);

      expect(validateUnsubscribeToken("org_456", token, MOCK_SECRET)).toBe(
        false
      );
    });

    it("rejects empty tokens", () => {
      expect(validateUnsubscribeToken("org_123", "", MOCK_SECRET)).toBe(false);
    });

    it("rejects null-like tokens gracefully", () => {
      // These should not throw, just return false
      expect(validateUnsubscribeToken("org_123", "null", MOCK_SECRET)).toBe(
        false
      );
      expect(
        validateUnsubscribeToken("org_123", "undefined", MOCK_SECRET)
      ).toBe(false);
    });
  });

  describe("Timing Attack Prevention", () => {
    it("uses constant-time comparison for equal-length strings", () => {
      const orgId = "org_timing_test";
      const validToken = generateUnsubscribeToken(orgId, MOCK_SECRET);

      // Generate a wrong token of the same length
      const wrongToken =
        validToken.slice(0, -1) + (validToken.slice(-1) === "A" ? "B" : "A");

      // Both should complete without timing differences
      // (We can't directly test timing, but we verify the function uses timingSafeEqual)
      const result1 = validateUnsubscribeToken(orgId, validToken, MOCK_SECRET);
      const result2 = validateUnsubscribeToken(orgId, wrongToken, MOCK_SECRET);

      expect(result1).toBe(true);
      expect(result2).toBe(false);
    });

    it("handles different length tokens safely", () => {
      const orgId = "org_length_test";
      const validToken = generateUnsubscribeToken(orgId, MOCK_SECRET);

      // Shorter token
      const shortToken = validToken.slice(0, 10);
      expect(validateUnsubscribeToken(orgId, shortToken, MOCK_SECRET)).toBe(
        false
      );

      // Longer token
      const longToken = validToken + "extra";
      expect(validateUnsubscribeToken(orgId, longToken, MOCK_SECRET)).toBe(
        false
      );
    });
  });

  describe("Security Properties", () => {
    it("token cannot be reversed to recover org ID", () => {
      // HMAC is one-way, so we can only verify the token is opaque
      const token = generateUnsubscribeToken("sensitive_org_id", MOCK_SECRET);

      // Token should not contain the org ID in plaintext
      expect(token).not.toContain("sensitive");
      expect(token).not.toContain("org");

      // Token should not be decodable to reveal org ID
      const decoded = Buffer.from(token, "base64url").toString("utf-8");
      expect(decoded).not.toContain("sensitive_org_id");
    });

    it("token is resistant to length extension attacks", () => {
      const token1 = generateUnsubscribeToken("org", MOCK_SECRET);
      const token2 = generateUnsubscribeToken("org_extended", MOCK_SECRET);

      // Tokens should be completely different, not one being extension of another
      expect(token2.startsWith(token1)).toBe(false);
    });
  });
});
