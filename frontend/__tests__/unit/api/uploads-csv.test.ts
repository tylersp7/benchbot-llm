import { createMocks } from "node-mocks-http";
import handler from "../../../pages/api/uploads/csv";
import { authenticateApiRequest } from "@/lib/server/auth";
import { requireAccess, logAudit } from "@/lib/server/authz";

jest.mock("@/lib/server/auth", () => ({
  __esModule: true,
  authenticateApiRequest: jest.fn(() => ({
    orgId: "org_123",
    userId: "user_123",
    role: "ADMIN",
  })),
  validateOrgScopedRequest: jest.fn(),
}));

jest.mock("@/lib/server/authz", () => ({
  __esModule: true,
  requireAccess: jest.fn(),
  logAudit: jest.fn(),
}));

jest.mock("@/lib/server/db", () => ({
  withPgClient: jest.fn(),
}));

jest.mock("@/lib/server/identity", () => ({
  ensureOrgAndUser: jest.fn(),
}));

jest.mock("@/lib/analytics", () => ({
  trackServerEvent: jest.fn(),
}));

jest.mock("formidable", () => {
  const parseMock = jest.fn();
  return {
    IncomingForm: jest.fn(() => ({
      parse: parseMock,
    })),
    __parseMock: parseMock,
  };
});

// Helper to set up the parse mock with callback pattern
const setupParseMock = (
  fields: Record<string, unknown>,
  files: any,
  error?: Error
) => {
  const { __parseMock: parseMock } = jest.requireMock("formidable");
  parseMock.mockImplementation(
    (
      _req: any,
      callback: (err: Error | null, fields: any, files: any) => void
    ) => {
      // Use setImmediate to make it async like the real implementation
      setImmediate(() => {
        if (error) {
          callback(error, {}, {});
        } else {
          callback(null, fields, files);
        }
      });
    }
  );
};

jest.mock("fs", () => ({
  promises: {
    readFile: jest.fn(),
  },
}));

const { withPgClient } = jest.requireMock("@/lib/server/db");
const { ensureOrgAndUser } = jest.requireMock("@/lib/server/identity");
const { __parseMock: parseMock } = jest.requireMock("formidable");
const { promises: fsPromises } = jest.requireMock("fs");

const mockAuth = authenticateApiRequest as jest.Mock;
const mockRequireAccess = requireAccess as jest.Mock;
const mockLogAudit = logAudit as jest.Mock;

const csvContent = "Date,Platform,Spend\n2025-01-01,google_ads,100\n";

beforeEach(() => {
  jest.clearAllMocks();
  fsPromises.readFile.mockResolvedValue(csvContent);

  // Use callback-based mock (formidable uses callbacks, not promises)
  setupParseMock(
    { source: "manual_csv" },
    {
      file: {
        filepath: "/tmp/upload.csv",
        size: csvContent.length,
        originalFilename: "upload.csv",
      },
    }
  );

  ensureOrgAndUser.mockResolvedValue(undefined);

  withPgClient.mockImplementation(async (callback: any) => {
    const mockQuery = jest.fn().mockImplementation((sql: string) => {
      if (sql.includes("BEGIN") || sql.includes("COMMIT")) {
        return Promise.resolve();
      }
      if (sql.includes("INSERT INTO csv_uploads")) {
        return Promise.resolve({ rows: [{ id: "upload_123" }] });
      }
      if (sql.includes("INSERT INTO csv_rows_staging")) {
        return Promise.resolve({ rowCount: 1 });
      }
      if (sql.includes("SELECT * FROM merge_upload")) {
        return Promise.resolve({
          rows: [
            {
              inserted_count: 3,
              updated_count: 1,
              period_start: "2025-01-01",
              period_end: "2025-01-07",
            },
          ],
        });
      }
      return Promise.resolve({ rows: [] });
    });

    return callback({ query: mockQuery });
  });
});

describe("API /uploads/csv", () => {
  it("ingests CSV and logs audit metadata", async () => {
    const { req, res } = createMocks({ method: "POST" });

    await handler(req as any, res as any);

    expect(res._getStatusCode()).toBe(200);
    expect(mockAuth).toHaveBeenCalled();
    const [accessCtx, resource, action, options] =
      mockRequireAccess.mock.calls[0] ?? [];
    expect(accessCtx).toEqual(expect.objectContaining({ orgId: "org_123" }));
    expect(resource).toBe("ingest.upload");
    expect(action).toBe("write");
    if (options?.fallbackRoles) {
      expect(options.fallbackRoles).toEqual(
        expect.arrayContaining(["ANALYST"])
      );
    }
    expect(mockLogAudit).toHaveBeenCalledWith(
      expect.objectContaining({
        orgId: "org_123",
        userId: "user_123",
        action: "ingest.upload",
        resource: "upload",
        meta: expect.objectContaining({ rowsStaged: 1 }),
      })
    );
  });

  it("returns 401 when auth fails", async () => {
    mockAuth.mockRejectedValueOnce({ status: 401, message: "Unauthorized" });
    const { req, res } = createMocks({ method: "POST" });

    await handler(req as any, res as any);

    expect(res._getStatusCode()).toBe(401);
    expect(mockLogAudit).not.toHaveBeenCalled();
  });
});
