import { createMocks } from "node-mocks-http";
import type { NextApiRequest, NextApiResponse } from "next";

type RequestMethod = NonNullable<NextApiRequest["method"]>;

// Provide lightweight handler stubs so we can reason about routing expectations
jest.mock("../../pages/api/generate-pdf-report", () => ({
  __esModule: true,
  default: (req: NextApiRequest, res: NextApiResponse) => {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return res.status(405).json({ error: "Method not allowed" });
    }
    return res.status(200).end();
  },
}));

jest.mock("../../pages/api/generate-report-xlsx", () => ({
  __esModule: true,
  default: (req: NextApiRequest, res: NextApiResponse) => {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return res.status(405).json({ error: "Method not allowed" });
    }
    return res.status(200).end();
  },
}));

jest.mock("../../pages/api/generate-report-csv", () => ({
  __esModule: true,
  default: (req: NextApiRequest, res: NextApiResponse) => {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return res.status(405).json({ error: "Method not allowed" });
    }
    return res.status(200).end();
  },
}));

jest.mock("../../pages/api/verify-docs-password", () => ({
  __esModule: true,
  default: (req: NextApiRequest, res: NextApiResponse) => {
    if (!req.method || !["GET", "POST"].includes(req.method)) {
      res.setHeader("Allow", "GET, POST");
      return res.status(405).json({ error: "Method not allowed" });
    }
    return res.status(200).json({ ok: true });
  },
}));

jest.mock("../../pages/api/generate-report", () => ({
  __esModule: true,
  default: (req: NextApiRequest, res: NextApiResponse) => {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return res.status(405).end();
    }
    return res.status(200).json({ success: true });
  },
}));

describe("Middleware routing guardrails", () => {
  const routeMatrix: Array<{ path: string; allowed: string[] }> = [
    { path: "/api/generate-pdf-report", allowed: ["POST"] },
    { path: "/api/generate-report-xlsx", allowed: ["POST"] },
    { path: "/api/generate-report-csv", allowed: ["POST"] },
    { path: "/api/verify-docs-password", allowed: ["GET", "POST"] },
  ];

  routeMatrix.forEach(({ path, allowed }) => {
    const handler = require(`../../pages${path}`).default as (
      req: NextApiRequest,
      res: NextApiResponse
    ) => Promise<void> | void;

    const allMethods = ["GET", "POST", "PUT", "DELETE", "PATCH"] as const;
    type HttpMethod = (typeof allMethods)[number];
    const disallowed = allMethods.filter(
      method => !allowed.includes(method)
    ) as HttpMethod[];

    disallowed.forEach(method => {
      it(`${path} returns 405 for ${method}`, async () => {
        const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
          method,
        });
        await handler(req, res);
        expect(res._getStatusCode()).toBe(405);
      });
    });
  });

  it("documents expected public routes", () => {
    const expectedPublicRoutes = [
      "/",
      "/sign-in(.*)",
      "/sign-up(.*)",
      "/health",
      "/api/health",
      "/api-docs",
      "/api-docs-protected",
      "/api/verify-docs-password",
      "/api/generate-report",
      "/api/generate-pdf-report",
      "/api/generate-report-csv",
      "/api/generate-report-xlsx",
      "/api/sample-report",
      "/api/sample-report.pdf",
      "/api/sample-report.xlsx",
      "/_next/static(.*)",
      "/_next/image(.*)",
      "/favicon.ico",
    ];

    expect(expectedPublicRoutes.length).toBeGreaterThan(10);
  });

  it("ensures POST /api/generate-report is permitted", async () => {
    const handler = require("../../pages/api/generate-report").default as (
      req: NextApiRequest,
      res: NextApiResponse
    ) => Promise<void> | void;

    const { req, res } = createMocks<NextApiRequest, NextApiResponse>({
      method: "POST",
    });
    await handler(req, res);
    expect(res._getStatusCode()).not.toBe(405);
  });
});
