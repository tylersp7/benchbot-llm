export type HttpResponse<T = unknown> = {
  status: number;
  data: T;
  headers?: Headers;
};

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export async function httpRequest<T = unknown>(
  url: string,
  options: RequestInit & { retries?: number; retryDelayMs?: number } = {}
): Promise<HttpResponse<T>> {
  const { retries = 2, retryDelayMs = 200, ...init } = options;
  let attempt = 0;
  let lastError: unknown;

  while (attempt <= retries) {
    try {
      const res = await fetch(url, init);
      const text = await res.text();
      let data: unknown;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = text;
      }
      if (!res.ok) {
        throw new Error(
          `HTTP ${res.status}: ${text?.slice?.(0, 200) ?? ""}`.trim()
        );
      }
      return { status: res.status, data: data as T, headers: res.headers };
    } catch (error) {
      lastError = error;
      attempt += 1;
      if (attempt > retries) break;
      await sleep(retryDelayMs * attempt);
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("httpRequest failed");
}
