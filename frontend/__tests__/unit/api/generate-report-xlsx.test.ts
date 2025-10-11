jest.mock("../../../lib/xlsx-export", () => ({
  buildXlsxBuffer: jest.fn().mockResolvedValue(Buffer.from("sample-excel")),
}));

import { createMocks } from "node-mocks-http";
import handler from "../../../pages/api/generate-report-xlsx";
import { buildSampleReport } from "../../../lib/sample-report";
import { buildXlsxBuffer } from "../../../lib/xlsx-export";

describe("API /generate-report-xlsx", () => {
  it("returns Excel buffer for valid report payload", async () => {
    const sample = buildSampleReport();
    const { req, res } = createMocks({
      method: "POST",
      body: { report: sample },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    expect(res.getHeader("Content-Type")).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    const buffer = res._getBuffer();
    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(buildXlsxBuffer).toHaveBeenCalled();
  });

  it("rejects requests without report payload", async () => {
    const { req, res } = createMocks({ method: "POST", body: {} });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(400);
  });
});
