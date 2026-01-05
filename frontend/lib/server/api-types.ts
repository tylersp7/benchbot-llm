/**
 * Shared types for API routes
 * Replaces common `any` patterns with proper type definitions
 */

/**
 * Database error with optional code property for PostgreSQL error codes
 */
export interface DatabaseError extends Error {
  code?: string;
  detail?: string;
  constraint?: string;
  table?: string;
}

/**
 * Type guard to check if an error is a DatabaseError
 */
export function isDatabaseError(error: unknown): error is DatabaseError {
  return error instanceof Error && "code" in error;
}

/**
 * Check if a database error is transient and should trigger a retry
 */
export function isTransientDatabaseError(error: DatabaseError): boolean {
  const transientCodes = ["40001", "40P01", "08003", "08006", "57P03"];
  return error.code !== undefined && transientCodes.includes(error.code);
}

/**
 * Standard API response structure
 */
export interface ApiResponse<T = Record<string, unknown>> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

/**
 * Paginated API response
 */
export interface PaginatedApiResponse<T> extends ApiResponse<T[]> {
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

/**
 * Standard error response
 */
export interface ErrorResponse {
  success: false;
  error: string;
  code?: string;
}

/**
 * Type-safe error handler for API routes
 */
export function handleApiError(
  error: unknown,
  defaultMessage = "An error occurred"
): { status: number; body: ErrorResponse } {
  if (isDatabaseError(error)) {
    if (isTransientDatabaseError(error)) {
      return {
        status: 503,
        body: {
          success: false,
          error: "Database temporarily unavailable. Please try again.",
          code: error.code,
        },
      };
    }
  }

  const message = error instanceof Error ? error.message : defaultMessage;

  return {
    status: 500,
    body: {
      success: false,
      error: message,
    },
  };
}

/**
 * Common widget configuration type
 */
export interface WidgetConfig {
  [key: string]: unknown;
}

/**
 * Type guard for checking if value is a non-null object
 */
export function isConfigObject(
  value: unknown
): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
