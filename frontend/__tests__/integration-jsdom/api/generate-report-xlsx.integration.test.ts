import { createMocks } from "node-mocks-http";
import generateXlsxHandler from "../../../pages/api/generate-report-xlsx";
import sampleXlsxHandler from "../../../pages/api/sample-report.xlsx";
import { buildSampleReport } from "../../../lib/sample-report";

// Mock Clerk auth to return authenticated user for these tests
jest.mock('@clerk/nextjs/server', () => ({
  __esModule: true,
  getAuth: jest.fn(() => ({
    userId: 'test-user-id-123',
    orgId: 'test-org-id-456',
  })),
  auth: jest.fn(() => ({
    userId: 'test-user-id-123',
    orgId: 'test-org-id-456',
  })),
  clerkClient: {
    organizations: {
      getOrganization: jest.fn(),
      getOrganizationMembership: jest.fn(),
    },
  },
  clerkMiddleware: jest.fn((handler) => handler),
  createRouteMatcher: jest.fn(() => jest.fn(() => false)),
}));

jest.mock("../../../lib/xlsx-export", () => ({
  __esModule: true,
  buildXlsxBuffer: jest.fn(async () => Buffer.from("mock-xlsx")),
}));

const { buildXlsxBuffer } = jest.requireMock("../../../lib/xlsx-export") as {
  buildXlsxBuffer: jest.Mock;
};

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
    expect(res.getHeader("Content-Type")).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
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
