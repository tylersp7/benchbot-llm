/**
 * Error classification utilities for suppressing expected errors in the console.
 *
 * During new user sign-in, several API calls occur before an organization exists.
 * These result in 403/404/500 errors that are expected and handled gracefully in the UI.
 * This module provides utilities to identify these expected errors and prevent
 * console noise during normal user flows.
 */

/** Error codes that indicate expected "no organization" state */
export const EXPECTED_ERROR_CODES = ["NO_ORGANIZATION", "ORG_NOT_FOUND"] as const;

/** HTTP status codes that may be expected during onboarding */
export const EXPECTED_ONBOARDING_STATUS_CODES = [403, 404, 500] as const;

/** Error messages that indicate expected onboarding state */
const EXPECTED_ERROR_PATTERNS = [
  /organization required/i,
  /org.*(not found|required|missing)/i,
  /please create or select an organization/i,
  /no organization/i,
  /failed to fetch.*profile/i,
  /failed to fetch.*config/i,
];

export interface ErrorClassification {
  /** Whether this error is expected during normal user flows (e.g., new user without org) */
  isExpected: boolean;
  /** The error code if present */
  code?: string;
  /** Brief reason for classification */
  reason?: string;
}

/**
 * Classifies an API response to determine if it represents an expected error
 * during new user sign-in or onboarding flow.
 *
 * @param response - The fetch Response object
 * @param responseBody - The parsed JSON body (optional, will be parsed if not provided)
 * @returns Classification result
 */
export function classifyApiError(
  response: Response,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  responseBody?: any
): ErrorClassification {
  // Check for NO_ORGANIZATION error code in response body
  if (responseBody?.code && EXPECTED_ERROR_CODES.includes(responseBody.code)) {
    return {
      isExpected: true,
      code: responseBody.code,
      reason: "Expected: User has no organization yet",
    };
  }

  // Check for expected error messages
  const errorMessage = responseBody?.error || responseBody?.message || "";
  if (typeof errorMessage === "string") {
    for (const pattern of EXPECTED_ERROR_PATTERNS) {
      if (pattern.test(errorMessage)) {
        return {
          isExpected: true,
          reason: "Expected: Organization-related error during onboarding",
        };
      }
    }
  }

  // 403 with organization-related errors are expected for new users
  if (response.status === 403 && responseBody?.code === "NO_ORGANIZATION") {
    return {
      isExpected: true,
      code: "NO_ORGANIZATION",
      reason: "Expected: 403 for user without organization",
    };
  }

  return { isExpected: false };
}

/**
 * Classifies a caught error to determine if it represents an expected state.
 *
 * @param error - The caught error
 * @returns Classification result
 */
export function classifyCaughtError(error: unknown): ErrorClassification {
  if (error instanceof Error) {
    const message = error.message;

    // Check for expected error patterns
    for (const pattern of EXPECTED_ERROR_PATTERNS) {
      if (pattern.test(message)) {
        return {
          isExpected: true,
          reason: "Expected: Organization-related error",
        };
      }
    }

    // Check for network/fetch errors during expected flows
    if (
      message.includes("Failed to fetch") ||
      message.includes("fetch organization profile") ||
      message.includes("fetch dashboard configuration")
    ) {
      // These might be expected during initial load - but we can't be sure
      // without more context, so mark as not expected by default
      return { isExpected: false };
    }
  }

  return { isExpected: false };
}

/**
 * Conditionally logs an error to the console, suppressing expected errors.
 * Use this wrapper instead of direct console.error calls for API errors.
 *
 * @param prefix - Log prefix (e.g., "[useSimplifiedDashboard]")
 * @param error - The error to potentially log
 * @param classification - Optional pre-computed classification
 */
export function logErrorIfUnexpected(
  prefix: string,
  error: unknown,
  classification?: ErrorClassification
): void {
  const result = classification ?? classifyCaughtError(error);

  if (!result.isExpected) {
    console.error(prefix, error);
  } else if (process.env.NODE_ENV === "development") {
    // In development, log at debug level so developers know what's happening
    console.debug(`${prefix} [Suppressed expected error: ${result.reason}]`);
  }
}

/**
 * Conditionally logs an API error, suppressing expected errors.
 *
 * @param prefix - Log prefix
 * @param response - The fetch Response object
 * @param responseBody - The parsed JSON body
 * @param additionalContext - Additional context to log if error is unexpected
 */
export function logApiErrorIfUnexpected(
  prefix: string,
  response: Response,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  responseBody?: any,
  additionalContext?: string
): void {
  const classification = classifyApiError(response, responseBody);

  if (!classification.isExpected) {
    console.error(
      prefix,
      `Status: ${response.status}`,
      responseBody,
      additionalContext ?? ""
    );
  } else if (process.env.NODE_ENV === "development") {
    console.debug(
      `${prefix} [Suppressed expected error: ${classification.reason}]`
    );
  }
}
