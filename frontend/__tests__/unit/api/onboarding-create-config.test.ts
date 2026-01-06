import { createMocks } from "node-mocks-http";
import handler from "../../../pages/api/onboarding/create-config";
import { requireAuthOrg } from "../../../lib/server/auth";
import { buildDashboardConfig } from "../../../lib/server/dashboard-generator";
import {
  saveDashboardConfig,
  saveOnboardingAnswers,
  upsertDataSources,
} from "../../../lib/server/onboarding-config";
import { getNormalizedCoverage } from "../../../lib/server/coverage";

jest.mock("../../../lib/server/auth", () => ({
  requireAuthOrg: jest.fn(),
}));

jest.mock("../../../lib/server/dashboard-generator", () => ({
  buildDashboardConfig: jest.fn(),
}));

jest.mock("../../../lib/server/onboarding-config", () => ({
  saveDashboardConfig: jest.fn(),
  saveOnboardingAnswers: jest.fn(),
  upsertDataSources: jest.fn(),
}));

jest.mock("../../../lib/server/coverage", () => ({
  getNormalizedCoverage: jest.fn(),
}));

const mockRequireAuthOrg = requireAuthOrg as jest.Mock;
const mockBuildDashboardConfig = buildDashboardConfig as jest.Mock;
const mockSaveDashboardConfig = saveDashboardConfig as jest.Mock;
const mockSaveOnboardingAnswers = saveOnboardingAnswers as jest.Mock;
const mockUpsertDataSources = upsertDataSources as jest.Mock;
const mockGetNormalizedCoverage = getNormalizedCoverage as jest.Mock;

const invoke = async (body: Record<string, unknown>) => {
  const { req, res } = createMocks({
    method: "POST",
    body,
  });
  await handler(req, res);
  return res;
};

describe("/api/onboarding/create-config", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockRequireAuthOrg.mockResolvedValue({ orgId: "org_1", userId: "user_1" });
    mockGetNormalizedCoverage.mockResolvedValue({ channels: [], metrics: [] });
    mockBuildDashboardConfig.mockReturnValue({
      mode: "essentials",
      data_sources: [],
    });
    mockSaveOnboardingAnswers.mockResolvedValue("onboarding_1");
    mockSaveDashboardConfig.mockResolvedValue("config_1");
    mockUpsertDataSources.mockResolvedValue([]);
  });

  it("defaults to essentials when no mode is provided", async () => {
    const res = await invoke({
      goals: ["leads"],
      experienceLevel: "advanced",
    });

    expect(res._getStatusCode()).toBe(200);
    expect(mockBuildDashboardConfig).toHaveBeenCalledWith(
      expect.objectContaining({ mode: "essentials" })
    );
  });

  it("honors an explicit mode override", async () => {
    const res = await invoke({
      goals: ["leads"],
      mode: "pro",
    });

    expect(res._getStatusCode()).toBe(200);
    expect(mockBuildDashboardConfig).toHaveBeenCalledWith(
      expect.objectContaining({ mode: "pro" })
    );
  });
});
