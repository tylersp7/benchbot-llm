import { createMocks } from "node-mocks-http";
import generateXlsxHandler from "../../../pages/api/generate-report-xlsx";
import sampleXlsxHandler from "../../../pages/api/sample-report.xlsx";
import { buildSampleReport } from "../../../lib/sample-report";

// Mock the new auth system
jest.mock("../../../lib/server/auth", () => ({
  authenticateApiRequest: jest.fn(async () => ({
    userId: "test-user-id-123",
    orgId: "test-org-id-456",
    role: "ADMIN",
  })),
  validateOrgScopedRequest: jest.fn(),
}));

jest.mock("../../../lib/server/authz", () => ({
  requireAccess: jest.fn(async () => undefined),
  logAudit: jest.fn(async () => undefined),
}));

jest.mock("../../../lib/xlsx-export", () => ({
  __esModule: true,
  buildXlsxBuffer: jest.fn(async () => Buffer.from("mock-xlsx")),
}));

const xlsxModule = jest.requireMock("../../../lib/xlsx-export") as {
  buildXlsxBuffer: jest.Mock;
};
const { buildXlsxBuffer } = xlsxModule;

describe("Excel export integration", () => {
  it("builds a workbook for arbitrary reports", async () => {
    const report = buildSampleReport();
    const { req, res } = createMocks({
      method: "POST",
      body: { report },
    });

    await generateXlsxHandler(req, res);

    expect(res._getStatusCode()).toBe(200);
    expect(buildXlsxBuffer).toHaveBeenCalled();
    const buffer = res._getData();
    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(Buffer.byteLength(buffer)).toBeGreaterThan(0);
    expect(res.getHeader("Content-Type")).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
  });

  it("returns the deterministic sample workbook", async () => {
    const { req, res } = createMocks({ method: "GET" });

    await sampleXlsxHandler(req, res);

    expect(res._getStatusCode()).toBe(200);
    expect(buildXlsxBuffer).toHaveBeenCalled();
    const buffer = res._getData();
    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(Buffer.byteLength(buffer)).toBeGreaterThan(0);
  });
});
