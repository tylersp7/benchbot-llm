import { fetchSemrush } from "../../../lib/external/semrush";
import { fetchGTrends } from "../../../lib/external/gtrends";

const originalEnv = { ...process.env };

const restoreEnv = () => {
  for (const key of Object.keys(process.env)) {
    if (!(key in originalEnv)) {
      delete process.env[key];
    }
  }
  Object.assign(process.env, originalEnv);
};

describe("External live fetch adapters", () => {
  beforeEach(() => {
    jest.resetModules();
    restoreEnv();
  });

  afterEach(() => {
    restoreEnv();
    jest.restoreAllMocks();
  });

  it("uses live endpoint for Semrush when configured", async () => {
    process.env.EXTERNAL_LIVE_FETCH = "1";
    process.env.SEMRUSH_LIVE_ENDPOINT = "https://semrush.test/api";
    process.env.SEMRUSH_API_KEY = "test-key";

    const fetchMock = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          categoryVolumeIdx: [
            { ts: "2025-01-01", value: 120 },
            { ts: "2025-01-08", value: 140 },
          ],
          competitionIndex: 55,
        }),
      } as unknown as Response);

    const signals = await fetchSemrush(
      { categoryTerms: ["crm"], weekEnd: "2025-01-08" },
      { fetchImpl: fetchMock, forceLive: true }
    );

    expect(fetchMock).toHaveBeenCalled();
    expect(signals).toHaveLength(2);
    expect(signals[0].source).toBe("semrush");
  });

  it("honors EXTERNAL_MODE=live without legacy flag", async () => {
    delete process.env.EXTERNAL_LIVE_FETCH;
    process.env.EXTERNAL_MODE = "live";
    process.env.SEMRUSH_LIVE_ENDPOINT = "https://semrush.test/api";
    process.env.SEMRUSH_API_KEY = "test-key";

    const fetchMock = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          categoryVolumeIdx: [
            { ts: "2025-01-01", value: 110 },
            { ts: "2025-01-08", value: 150 },
          ],
          competitionIndex: 45,
        }),
      } as unknown as Response);

    const signals = await fetchSemrush(
      { categoryTerms: ["crm"], weekEnd: "2025-01-08" },
      { fetchImpl: fetchMock }
    );

    expect(fetchMock).toHaveBeenCalled();
    expect(signals).toHaveLength(2);
  });

  it("falls back to mock when live endpoint missing", async () => {
    process.env.EXTERNAL_LIVE_FETCH = "1";
    delete process.env.SEMRUSH_LIVE_ENDPOINT;

    const fetchMock = jest.fn(() => Promise.reject(new Error("should not call fetch")));

    const signals = await fetchSemrush(
      { categoryTerms: ["crm"], weekEnd: "2025-01-08" },
      { fetchImpl: fetchMock, forceLive: true }
    );

    expect(fetchMock).not.toHaveBeenCalled();
    expect(signals.length).toBeGreaterThan(0);
  });

  it("uses live endpoint for Google Trends when configured", async () => {
    process.env.EXTERNAL_LIVE_FETCH = "1";
    process.env.GTRENDS_LIVE_ENDPOINT = "https://trends.test/api";

    const fetchMock = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          categorySeries: [
            { ts: "2025-01-01", value: 80 },
            { ts: "2025-01-08", value: 90 },
          ],
          brandSeries: [
            { ts: "2025-01-01", value: 60 },
            { ts: "2025-01-08", value: 70 },
          ],
        }),
      } as unknown as Response);

    const signals = await fetchGTrends(
      {
        brandTerms: ["benchbot"],
        categoryTerms: ["marketing automation"],
        weekEnd: "2025-01-08",
        geo: "US",
      },
      { fetchImpl: fetchMock, forceLive: true }
    );

    expect(fetchMock).toHaveBeenCalled();
    expect(signals).toHaveLength(2);
    expect(signals[0].source).toBe("gtrends");
  });

  it("enables cheap-mode live fetch for Google Trends", async () => {
    delete process.env.EXTERNAL_LIVE_FETCH;
    process.env.EXTERNAL_MODE = "cheap";
    process.env.GTRENDS_LIVE_ENDPOINT = "https://trends.test/api";

    const fetchMock = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          categorySeries: [
            { ts: "2025-01-01", value: 80 },
            { ts: "2025-01-08", value: 90 },
          ],
          brandSeries: [],
        }),
      } as unknown as Response);

    const signals = await fetchGTrends(
      {
        brandTerms: [],
        categoryTerms: ["marketing automation"],
        weekEnd: "2025-01-08",
        geo: "US",
      },
      { fetchImpl: fetchMock }
    );

    expect(fetchMock).toHaveBeenCalled();
    expect(signals).toHaveLength(1);
    expect(signals[0].source).toBe("gtrends");
  });
});
