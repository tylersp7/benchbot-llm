import { createMocks } from "node-mocks-http";
import createSampleHandler from "../../../pages/api/create-sample-pdf";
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

describe("API /create-sample-pdf", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    // @ts-expect-error - mock fetch for tests
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        pdf: Buffer.from("sample-pdf").toString("base64"),
        filename: "sample.pdf",
      }),
    });
    process.env.NEXT_PUBLIC_APP_URL = "http://localhost:3000";
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("returns generated PDF when downstream endpoint succeeds", async () => {
    const { req, res } = createMocks({ method: "GET" });

    await createSampleHandler(req, res);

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
        meta: expect.objectContaining({ format: "pdf_sample_proxy" }),
      })
    );
  });

  it("propagates errors from downstream endpoint", async () => {
    // @ts-expect-error - mock fetch for tests
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      statusText: "Bad Request",
    });

    const { req, res } = createMocks({ method: "GET" });

    await createSampleHandler(req, res);

    expect(res._getStatusCode()).toBe(500);
    expect(mockLogAudit).not.toHaveBeenCalled();
  });
});
