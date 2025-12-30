type RetryOptions = {
  retries?: number;
  initialDelayMs?: number;
  maxDelayMs?: number;
  onRetry?: (meta: { attempt: number; retriesLeft: number; message?: string }) => void;
};

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

const TRANSIENT_MESSAGES = [
  "timeout",
  "temporarily unavailable",
  "overloaded",
  "socket hang up",
  "network",
];

const isTransientError = (error: unknown): boolean => {
  const message =
    error instanceof Error
      ? error instanceof Error ? error.message : 'An unexpected error occurred'
      : typeof error === "string"
      ? error
      : "";
  return TRANSIENT_MESSAGES.some(token =>
    message.toLowerCase().includes(token.toLowerCase())
  );
};

export async function withExternalRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const {
    retries = Number(process.env.EXTERNAL_RETRY_ATTEMPTS ?? 3),
    initialDelayMs = 300,
    maxDelayMs = 2500,
    onRetry,
  } = options;

  let attempt = 0;
  let delay = initialDelayMs;

  // eslint-disable-next-line no-constant-condition
  while (true) {
    try {
      return await fn();
    } catch (error) {
      attempt += 1;
      const message =
        error instanceof Error ? error.message : String(error ?? "");

      if (attempt > retries || !isTransientError(error)) {
        throw error;
      }

      onRetry?.({
        attempt,
        retriesLeft: retries - attempt,
        message,
      });

      await wait(delay);
      delay = Math.min(delay * 2, maxDelayMs);
    }
  }
}
