/**
 * Utility functions for handling errors safely
 */

/**
 * Extract error message from an unknown error type
 * Safe to use with catch blocks where error is `unknown`
 */
export function getErrorMessage(
  error: unknown,
  fallback = "An unexpected error occurred"
): string {
  if (error instanceof Error) {
    return error.message;
  }
  if (typeof error === "string") {
    return error;
  }
  if (typeof error === "object" && error !== null && "message" in error) {
    return String((error as { message: unknown }).message);
  }
  return fallback;
}

/**
 * Check if error is an Error instance with a code property (common for DB errors)
 */
export function isCodedError(
  error: unknown
): error is Error & { code: string } {
  return (
    error instanceof Error &&
    "code" in error &&
    typeof (error as Error & { code?: unknown }).code === "string"
  );
}
