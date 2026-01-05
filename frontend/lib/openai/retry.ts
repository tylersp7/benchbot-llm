type OpenAIRetryOptions = {
  retries?: number;
  initialDelayMs?: number;
  maxDelayMs?: number;
  logger?: { warn: (message: string, meta?: Record<string, unknown>) => void };
};

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

const TRANSIENT_STATUS = new Set([429, 500, 502, 503, 504]);
const TRANSIENT_MESSAGES = [
  "timeout",
  "temporarily unavailable",
  "overloaded",
  "rate limit",
];

const getStatusCode = (error: unknown): number | undefined => {
  if (error && typeof error === "object" && "status" in error) {
    const status = (error as { status?: number }).status;
    if (typeof status === "number") return status;
  }
  if (error && typeof error === "object" && "response" in error) {
    const response = (error as { response?: { status?: number } }).response;
    if (response && typeof response.status === "number") return response.status;
  }
  return undefined;
};

const getMessage = (error: unknown): string => {
  if (error instanceof Error)
    return error instanceof Error
      ? error.message
      : "An unexpected error occurred";
  if (typeof error === "string") return error;
  return "";
};

const isTransientOpenAIError = (error: unknown): boolean => {
  const status = getStatusCode(error);
  if (status && TRANSIENT_STATUS.has(status)) return true;
  const message = getMessage(error).toLowerCase();
  return TRANSIENT_MESSAGES.some(token => message.includes(token));
};

export async function withOpenAIRetry<T>(
  fn: () => Promise<T>,
  options: OpenAIRetryOptions = {}
): Promise<T> {
  const {
    retries = Number(process.env.OPENAI_RETRY_ATTEMPTS ?? 3),
    initialDelayMs = 250,
    maxDelayMs = 2000,
    logger,
  } = options;

  let attempt = 0;
  let delay = initialDelayMs;

  // eslint-disable-next-line no-constant-condition
  while (true) {
    try {
      return await fn();
    } catch (error) {
      attempt += 1;
      if (attempt > retries || !isTransientOpenAIError(error)) {
        throw error;
      }

      logger?.warn("OpenAI request retry", {
        attempt,
        retriesLeft: retries - attempt,
        status: getStatusCode(error),
        message: getMessage(error),
      });

      await wait(delay);
      delay = Math.min(delay * 2, maxDelayMs);
    }
  }
}
