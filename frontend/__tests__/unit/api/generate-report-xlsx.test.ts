jest.mock("../../../lib/xlsx-export", () => ({
  buildXlsxBuffer: jest.fn().mockResolvedValue(Buffer.from("sample-excel")),
}));

import { createMocks } from "node-mocks-http";
import handler from "../../../pages/api/generate-report-xlsx";
import { buildSampleReport } from "../../../lib/sample-report";
import { buildXlsxBuffer } from "../../../lib/xlsx-export";
import { getAuth } from "@clerk/nextjs/server";

jest.mock("@clerk/nextjs/server");

describe("API /generate-report-xlsx", () => {
  it("returns Excel buffer for valid report payload", async () => {
    (getAuth as jest.Mock).mockReturnValue({ userId: "user_123" });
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
    (getAuth as jest.Mock).mockReturnValue({ userId: "user_123" });
    const { req, res } = createMocks({ method: "POST", body: {} });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(400);
  });

  it("rejects requests without authentication", async () => {
    (getAuth as jest.Mock).mockReturnValue({ userId: null });
    const sample = buildSampleReport();
    const { req, res } = createMocks({
      method: "POST",
      body: { report: sample },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(401);
  });
});