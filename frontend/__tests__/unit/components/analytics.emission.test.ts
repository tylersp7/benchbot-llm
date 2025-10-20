/**
 * @jest-environment jsdom
 */
import { track, trackServerEvent } from "../../../lib/analytics";

describe("analytics helpers", () => {
  beforeEach(() => {
    (window as any).analytics = { track: jest.fn() };
    jest.spyOn(console, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    delete (window as any).analytics;
  });

  it("emits client events when analytics is available", () => {
    track("ingest_committed", { inserted: 2 });
    expect((window as any).analytics.track).toHaveBeenCalledWith(
      "ingest_committed",
      expect.objectContaining({ inserted: 2 })
    );
  });

  it("does not throw when analytics tracker is missing", () => {
    delete (window as any).analytics;
    expect(() => track("csv_upload_started", { rows: 10 })).not.toThrow();
  });

  it("logs structured server events", () => {
    trackServerEvent("job_duration_observed", { jobId: "job-1", ms: 1200 });
    expect(console.log).toHaveBeenCalledWith(
      expect.stringContaining("job_duration_observed")
    );
  });
});
