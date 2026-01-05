jest.mock("../../../lib/xlsx-export", () => ({
  buildXlsxBuffer: jest.fn().mockResolvedValue(Buffer.from("sample-excel")),
}));

import { createMocks } from "node-mocks-http";
import handler from "../../../pages/api/generate-report-xlsx";
import { buildSampleReport } from "../../../lib/sample-report";
import { buildXlsxBuffer } from "../../../lib/xlsx-export";
import {
  authenticateApiRequest,
  validateOrgScopedRequest,
} from "../../../lib/server/auth";
import { requireAccess, logAudit } from "../../../lib/server/authz";

jest.mock("../../../lib/server/auth", () => ({
  authenticateApiRequest: jest.fn(),
  validateOrgScopedRequest: jest.fn(),
}));

jest.mock("../../../lib/server/authz", () => ({
  requireAccess: jest.fn(),
  logAudit: jest.fn(),
}));

describe("API /generate-report-xlsx", () => {
  const authContext = {
    orgId: "org_123",
    userId: "user_123",
    role: "ADMIN",
  };

  beforeEach(() => {
    (authenticateApiRequest as jest.Mock).mockResolvedValue({ ...authContext });
    (requireAccess as jest.Mock).mockResolvedValue(undefined);
    (validateOrgScopedRequest as jest.Mock).mockReturnValue(undefined);
    (logAudit as jest.Mock).mockResolvedValue(undefined);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it("returns Excel buffer for valid report payload", async () => {
    const sample = buildSampleReport();
    const { req, res } = createMocks({
      method: "POST",
      body: { report: sample },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(200);
    expect(res.getHeader("Content-Type")).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    const buffer = res._getBuffer();
    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(buildXlsxBuffer).toHaveBeenCalled();
    expect(validateOrgScopedRequest).toHaveBeenCalledWith(
      sample,
      expect.objectContaining(authContext)
    );
    expect(logAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        orgId: authContext.orgId,
        userId: authContext.userId,
        action: "report.download",
      })
    );
  });

  it("rejects requests without report payload", async () => {
    const { req, res } = createMocks({ method: "POST", body: {} });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(400);
    expect(logAudit).not.toHaveBeenCalled();
  });

  it("rejects requests without authentication", async () => {
    (authenticateApiRequest as jest.Mock).mockRejectedValue({
      status: 401,
      message: "Unauthorized",
    });
    const sample = buildSampleReport();
    const { req, res } = createMocks({
      method: "POST",
      body: { report: sample },
    });

    await handler(req, res);

    expect(res._getStatusCode()).toBe(401);
    expect(logAudit).not.toHaveBeenCalled();
  });
});
