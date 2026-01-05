import { describe, expect, it } from "@jest/globals";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
// Mock Clerk helpers to avoid pulling in real implementation/ESM modules.
jest.mock("@clerk/nextjs/server", () => ({
  clerkMiddleware: (handler: any) =>
    (request: NextRequest) => handler(() => ({ userId: null }), request),
  createRouteMatcher: (patterns: string[]) => (req: NextRequest) => {
    const path = req.nextUrl.pathname;
    return patterns.some(pattern => {
      if (pattern.endsWith("(.*)")) {
        const base = pattern.replace("(.*)", "");
        return path.startsWith(base);
      }
      return pattern === path;
    });
  },
}));

import middleware from "../../middleware";

const publicRoutes = [
  "/api/reports/history",
  "/api/jobs/recent",
  "/batch",
  "/mappings",
  "/onboarding",
  "/dashboard",
  "/terms",
  "/privacy",
];

describe("middleware public route configuration", () => {
  it.each(publicRoutes)("allows unauthenticated access to %s", async path => {
    const url = `https://benchbot.test${path}`;
    const request = {
      url,
      method: "GET",
      headers: new Headers(),
      nextUrl: new URL(url),
    } as unknown as NextRequest;

    const result = (await middleware(request as any)) as NextResponse;

    expect(result).toBeInstanceOf(NextResponse);
    expect(result.headers.get("x-middleware-next")).toBe("1"); // NextResponse.next marker
  });
});
