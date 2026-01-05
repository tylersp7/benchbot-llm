import {
  createDataUrl,
  createExportJson,
  createShareUrl,
} from "@/lib/dashboard/share";

describe("dashboard share/export helpers", () => {
  const positions = {
    1: { widgetId: 1, row: 0, col: 0, width: 400, height: 300 },
    2: { widgetId: 2, row: 1, col: 1, width: 500, height: 320 },
  };

  it("builds export payload with timestamp", () => {
    const payload = createExportJson({ mode: "pro" }, positions, [{ id: 1 }]);
    expect(payload.config).toEqual({ mode: "pro" });
    expect(payload.positions[1].widgetId).toBe(1);
    expect(payload.widgets).toEqual([{ id: 1 }]);
    expect(typeof payload.timestamp).toBe("string");
  });

  it("produces a data URL for download", () => {
    const payload = { hello: "world" };
    const url = createDataUrl(payload);
    expect(url.startsWith("data:text/json")).toBe(true);
    expect(decodeURIComponent(url.split(",")[1])).toContain('"hello": "world"');
  });

  it("creates a share URL with base64 config", () => {
    const url = createShareUrl("https://example.com", positions);
    expect(url.startsWith("https://example.com/dashboard?config=")).toBe(true);
    const encoded = url.split("config=")[1];
    const decoded = JSON.parse(
      Buffer.from(encoded, "base64").toString("utf-8")
    );
    expect(decoded[1].widgetId).toBe(1);
  });
});
