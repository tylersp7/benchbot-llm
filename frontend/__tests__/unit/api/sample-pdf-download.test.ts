import { createMocks } from "node-mocks-http";
import samplePdfHandler from "../../../pages/api/sample-pdf";
import { authenticateApiRequest } from "@/lib/server/auth";
import { requireAccess, logAudit } from "@/lib/server/authz";

jest.mock("@/lib/server/auth", () => ({
  __esModule: true,
  authenticateApiRequest: jest.fn(() => ({
    orgId: "org_123",
    userId: "user_123",
    role: "VIEWER",
  })),
}));

jest.mock("@/lib/server/authz", () => ({
  __esModule: true,
  requireAccess: jest.fn(),
  logAudit: jest.fn(),
}));

const mockAuth = authenticateApiRequest as jest.Mock;
const mockRequireAccess = requireAccess as jest.Mock;
const mockLogAudit = logAudit as jest.Mock;

describe("API /sample-pdf standalone", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("generates the sample PDF with auth and audit", async () => {
    const { req, res } = createMocks({ method: "GET" });

    await samplePdfHandler(req, res);

    expect(res._getStatusCode()).toBe(200);
    expect(res.getHeader("Content-Type")).toBe("application/pdf");
    expect(mockAuth).toHaveBeenCalled();
    expect(mockRequireAccess).toHaveBeenCalledWith(
      expect.objectContaining({ orgId: "org_123" }),
      "report",
      "download",
      expect.objectContaining({
        fallbackRoles: expect.arrayContaining(["VIEWER"]),
      })
    );
    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        orgId: "org_123",
        userId: "user_123",
        meta: expect.objectContaining({ format: "pdf_sample_static" }),
      })
    );
  });
});
