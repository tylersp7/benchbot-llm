const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

type ResendRetryOptions = {
  retries?: number;
  initialDelayMs?: number;
  maxDelayMs?: number;
  logger?: { warn: (message: string, meta?: Record<string, unknown>) => void };
};

const TRANSIENT_STATUS = new Set([429, 500, 502, 503, 504]);

const getStatus = (response: Response | undefined): number | undefined =>
  response ? response.status : undefined;

const isTransient = (response: Response | undefined): boolean => {
  const status = getStatus(response);
  return status !== undefined && TRANSIENT_STATUS.has(status);
};

export async function withResendRetry<T>(
  fn: () => Promise<T>,
  options: ResendRetryOptions = {}
): Promise<T> {
  const {
    retries = Number(process.env.RESEND_RETRY_ATTEMPTS ?? 3),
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

      const response =
        error && typeof error === "object" && "response" in error
          ? (error as { response?: Response }).response
          : undefined;

      if (attempt > retries || !isTransient(response)) {
        throw error;
      }

      logger?.warn("Resend request retry", {
        attempt,
        retriesLeft: retries - attempt,
        status: getStatus(response),
      });

      await wait(delay);
      delay = Math.min(delay * 2, maxDelayMs);
    }
  }
}
