const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

type Retryable<T> = () => Promise<T>;

const TRANSIENT_MESSAGES = [
  "deadlock detected",
  "serialization failure",
  "could not serialize access due to concurrent update",
  "connection terminated",
  "connection reset",
  "timeout",
];

const isTransientError = (error: unknown): boolean => {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
      ? error
      : "";
  return TRANSIENT_MESSAGES.some(token =>
    message.toLowerCase().includes(token.toLowerCase())
  );
};

export async function withDbRetry<T>(fn: Retryable<T>, retries = 3): Promise<T> {
  let attempt = 0;
  let delay = 150;

  // eslint-disable-next-line no-constant-condition
  while (true) {
    try {
      return await fn();
    } catch (error) {
      attempt += 1;
      if (attempt > retries || !isTransientError(error)) {
        throw error;
      }

      console.warn(
        "[db-retry]",
        attempt,
        retries - attempt,
        error instanceof Error ? error.message : error
      );

      await wait(delay);
      delay = Math.min(delay * 2, 800);
    }
  }
}
