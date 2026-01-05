/**
 * Type declarations for uuid
 *
 * This file exists because @types/uuid is a devDependency
 * and Vercel's production builds don't install devDependencies.
 */
declare module 'uuid' {
  /**
   * Generate a RFC4122 v4 UUID
   */
  export function v4(): string;

  /**
   * Generate a RFC4122 v1 UUID
   */
  export function v1(): string;

  /**
   * Generate a RFC4122 v3 UUID (based on MD5)
   */
  export function v3(name: string, namespace: string | Uint8Array): string;
  export namespace v3 {
    const DNS: string;
    const URL: string;
  }

  /**
   * Generate a RFC4122 v5 UUID (based on SHA-1)
   */
  export function v5(name: string, namespace: string | Uint8Array): string;
  export namespace v5 {
    const DNS: string;
    const URL: string;
  }

  /**
   * Validate a UUID string
   */
  export function validate(uuid: string): boolean;

  /**
   * Get the version of a UUID
   */
  export function version(uuid: string): number;

  /**
   * Parse UUID string to bytes
   */
  export function parse(uuid: string): Uint8Array;

  /**
   * Convert bytes to UUID string
   */
  export function stringify(bytes: Uint8Array): string;

  /**
   * NIL UUID constant
   */
  export const NIL: string;

  /**
   * Max UUID constant (v7)
   */
  export const MAX: string;
}
