jest.mock("../../../lib/xlsx-export", () => ({
  buildXlsxBuffer: jest.fn().mockResolvedValue(Buffer.from("sample-excel")),
}));

jest.mock("@/lib/server/auth", () => ({
  authenticateApiRequest: jest.fn(() => ({
    orgId: "org_123",
    userId: "user_123",
    role: "VIEWER",
  })),
  validateOrgScopedRequest: jest.fn(),
}));

jest.mock("@/lib/server/authz", () => ({
  requireAccess: jest.fn(),
  logAudit: jest.fn(),
}));

import { createMocks } from "node-mocks-http";
import sampleHandler from "../../../pages/api/sample-report";
import samplePdfHandler from "../../../pages/api/sample-report.pdf";
import sampleXlsxHandler from "../../../pages/api/sample-report.xlsx";
import { SAMPLE_REPORT, buildSampleReport } from "../../../lib/sample-report";
import { buildPdfBuffer } from "../../../pages/api/generate-pdf-report";
import { buildXlsxBuffer } from "../../../lib/xlsx-export";
import { authenticateApiRequest } from "@/lib/server/auth";
import { requireAccess, logAudit } from "@/lib/server/authz";

const mockAuth = authenticateApiRequest as jest.Mock;
const mockRequireAccess = requireAccess as jest.Mock;
const mockLogAudit = logAudit as jest.Mock;

beforeEach(() => {
  mockAuth.mockClear();
  mockRequireAccess.mockClear();
  mockLogAudit.mockClear();
});

describe("API /sample-report", () => {
  it("returns deterministic sample report JSON", async () => {
    const { req, res } = createMocks({ method: "GET" });

    await sampleHandler(req, res);

    expect(res._getStatusCode()).toBe(200);
    const data = res._getJSONData();
    expect(data.report_id).toBe(SAMPLE_REPORT.report_id);
    expect(data.client_name).toBe("Acme Inc. (Sample)");
    expect(Array.isArray(data.high_level)).toBe(true);
    expect(data.high_level.length).toBeGreaterThan(0);
    expect(mockLogAudit).toHaveBeenCalled();
  });
});

describe("API /sample-report.pdf", () => {
  it("returns sample PDF buffer via API", async () => {
    const { req, res } = createMocks({ method: "GET" });

    await samplePdfHandler(req, res);

    expect(res._getStatusCode()).toBe(200);
    expect(res.getHeader("Content-Type")).toBe("application/pdf");
    const buffer = res._getBuffer();
    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(mockLogAudit).toHaveBeenCalled();
  });

  it("generates a non-empty sample PDF buffer", async () => {
    const report = buildSampleReport();
    const buffer = await buildPdfBuffer(report);
    expect(buffer.length).toBeGreaterThan(0);
  });
});

describe("API /sample-report.xlsx", () => {
  it("returns sample Excel buffer via API", async () => {
    const { req, res } = createMocks({ method: "GET" });

    await sampleXlsxHandler(req, res);

    expect(res._getStatusCode()).toBe(200);
    expect(res.getHeader("Content-Type")).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    const buffer = res._getBuffer();
    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(buildXlsxBuffer).toHaveBeenCalled();
    expect(mockLogAudit).toHaveBeenCalled();
  });
});
