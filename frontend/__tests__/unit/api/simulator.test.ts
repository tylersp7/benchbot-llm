/**
 * Budget Simulator API Tests
 *
 * Tests for the simulator endpoints:
 * - GET /api/simulator - Get current allocation
 * - POST /api/simulator - Run simulation
 * - GET /api/simulator/scenarios - List saved scenarios
 * - POST /api/simulator/scenarios - Save scenario
 */

import { createMocks } from "node-mocks-http";

// Mock dependencies before importing handlers
jest.mock("@/lib/server/auth", () => ({
  requireAuthOrg: jest.fn().mockResolvedValue({
    orgId: "test-org-123",
    userId: "test-user-456",
  }),
}));

const mockDbResults: unknown[] = [];
jest.mock("@/lib/server/db", () => ({
  withPgClient: jest.fn(
    (callback: (client: { query: jest.Mock }) => Promise<unknown>) => {
      const mockClient = {
        query: jest.fn().mockImplementation(() => {
          return mockDbResults.shift() || { rows: [] };
        }),
      };
      return callback(mockClient);
    }
  ),
}));

// Mock the engine functions
jest.mock("@/lib/server/budget-simulator-engine", () => ({
  getCurrentAllocation: jest.fn(),
  runBudgetSimulation: jest.fn(),
  getSavedScenarios: jest.fn(),
  saveScenario: jest.fn(),
  getSimulationModels: jest.fn().mockReturnValue([
    {
      id: "linear",
      name: "Linear",
      description: "Simple scaling",
      confidence: "Medium",
    },
    {
      id: "efficiency_curve",
      name: "Efficiency Curve",
      description: "Diminishing returns",
      confidence: "High",
    },
  ]),
}));

import handler from "../../../pages/api/simulator/index";
import scenariosHandler from "../../../pages/api/simulator/scenarios";
import {
  getCurrentAllocation,
  runBudgetSimulation,
  getSavedScenarios,
  saveScenario,
} from "@/lib/server/budget-simulator-engine";

const mockGetCurrentAllocation = getCurrentAllocation as jest.Mock;
const mockRunBudgetSimulation = runBudgetSimulation as jest.Mock;
const mockGetSavedScenarios = getSavedScenarios as jest.Mock;
const mockSaveScenario = saveScenario as jest.Mock;

describe("/api/simulator", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDbResults.length = 0;
  });

  describe("GET /api/simulator", () => {
    it("returns current allocation for org", async () => {
      const mockAllocation = [
        {
          platform: "google_ads",
          budget: 10000,
          budgetShare: 0.5,
          conversions: 100,
          cpa: 100,
          roas: 3.0,
          revenue: 30000,
        },
        {
          platform: "meta_ads",
          budget: 10000,
          budgetShare: 0.5,
          conversions: 80,
          cpa: 125,
          roas: 2.5,
          revenue: 25000,
        },
      ];

      mockGetCurrentAllocation.mockResolvedValue(mockAllocation);

      const { req, res } = createMocks({
        method: "GET",
        query: {
          startDate: "2024-01-01",
          endDate: "2024-01-31",
        },
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = res._getJSONData();
      expect(data.ok).toBe(true);
      expect(data.allocation).toHaveLength(2);
      expect(data.allocation[0].platform).toBe("google_ads");
      expect(data.totalBudget).toBe(20000);
    });

    it("returns simulation models when models=true", async () => {
      const { req, res } = createMocks({
        method: "GET",
        query: {
          models: "true",
        },
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = res._getJSONData();
      expect(data.ok).toBe(true);
      expect(data.models).toBeDefined();
      expect(data.models).toHaveLength(2);
    });

    it("uses default date range when not provided", async () => {
      mockGetCurrentAllocation.mockResolvedValue([]);

      const { req, res } = createMocks({
        method: "GET",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);
      expect(mockGetCurrentAllocation).toHaveBeenCalledWith(
        "test-org-123",
        expect.objectContaining({
          start: expect.any(String),
          end: expect.any(String),
        })
      );
    });
  });

  describe("POST /api/simulator", () => {
    it("runs simulation with provided allocations", async () => {
      const mockResult = {
        outcomes: [
          {
            platform: "google_ads",
            projectedConversions: 150,
            projectedCPA: 100,
            projectedROAS: 3.0,
            confidence: 0.65,
            deltaConversions: 50,
            warnings: [],
          },
        ],
        totalConversions: {
          current: 100,
          projected: 150,
          delta: 50,
          deltaPercent: 50,
        },
        totalRevenue: {
          current: 30000,
          projected: 45000,
          delta: 15000,
          deltaPercent: 50,
        },
        totalSpend: {
          current: 10000,
          projected: 15000,
          delta: 5000,
          deltaPercent: 50,
        },
        blendedCPA: { current: 100, projected: 100, delta: 0, deltaPercent: 0 },
        blendedROAS: {
          current: 3.0,
          projected: 3.0,
          delta: 0,
          deltaPercent: 0,
        },
        modelUsed: "efficiency_curve",
        confidence: 0.65,
        warnings: [],
        simulatedAt: "2024-01-15T10:00:00Z",
      };

      mockRunBudgetSimulation.mockResolvedValue(mockResult);

      const { req, res } = createMocks({
        method: "POST",
        body: {
          currentAllocation: [
            {
              platform: "google_ads",
              budget: 10000,
              conversions: 100,
              cpa: 100,
              roas: 3.0,
            },
          ],
          proposedAllocation: [
            {
              platform: "google_ads",
              budget: 15000,
              conversions: 100,
              cpa: 100,
              roas: 3.0,
            },
          ],
          model: "efficiency_curve",
        },
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = res._getJSONData();
      expect(data.ok).toBe(true);
      expect(data.result).toBeDefined();
      expect(data.result.totalConversions.projected).toBe(150);
    });

    it("validates required fields", async () => {
      const { req, res } = createMocks({
        method: "POST",
        body: {
          // Missing required fields
        },
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(400);
      const data = res._getJSONData();
      expect(data.error).toContain("required");
    });

    it("validates model type", async () => {
      const { req, res } = createMocks({
        method: "POST",
        body: {
          currentAllocation: [],
          proposedAllocation: [],
          model: "invalid_model",
        },
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(400);
      const data = res._getJSONData();
      expect(data.error).toContain("model");
    });
  });

  describe("unsupported methods", () => {
    it("returns 405 for PUT requests", async () => {
      const { req, res } = createMocks({
        method: "PUT",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(405);
    });

    it("returns 405 for DELETE requests", async () => {
      const { req, res } = createMocks({
        method: "DELETE",
      });

      await handler(req, res);

      expect(res._getStatusCode()).toBe(405);
    });
  });
});

describe("/api/simulator/scenarios", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDbResults.length = 0;
  });

  describe("GET /api/simulator/scenarios", () => {
    it("returns list of saved scenarios", async () => {
      const mockScenarios = [
        {
          id: "scenario-001",
          name: "Q1 Budget Shift",
          description: "Move budget to Google",
          currentAllocation: [],
          proposedAllocation: [],
          projectedOutcomes: [],
          simulationModel: "efficiency_curve",
          createdAt: "2024-01-15T10:00:00Z",
          isApplied: false,
        },
      ];

      mockGetSavedScenarios.mockResolvedValue(mockScenarios);

      const { req, res } = createMocks({
        method: "GET",
      });

      await scenariosHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = res._getJSONData();
      expect(data.ok).toBe(true);
      expect(data.scenarios).toHaveLength(1);
      expect(data.scenarios[0].name).toBe("Q1 Budget Shift");
    });

    it("returns empty array when no scenarios exist", async () => {
      mockGetSavedScenarios.mockResolvedValue([]);

      const { req, res } = createMocks({
        method: "GET",
      });

      await scenariosHandler(req, res);

      expect(res._getStatusCode()).toBe(200);
      const data = res._getJSONData();
      expect(data.scenarios).toEqual([]);
    });
  });

  describe("POST /api/simulator/scenarios", () => {
    it("saves a new scenario", async () => {
      const mockSaved = {
        id: "scenario-002",
        name: "New Scenario",
        description: "Test description",
        currentAllocation: [],
        proposedAllocation: [],
        projectedOutcomes: [],
        simulationModel: "efficiency_curve",
        createdAt: "2024-01-15T12:00:00Z",
        isApplied: false,
      };

      mockSaveScenario.mockResolvedValue(mockSaved);

      const { req, res } = createMocks({
        method: "POST",
        body: {
          name: "New Scenario",
          description: "Test description",
          currentAllocation: [{ platform: "google_ads", budget: 10000 }],
          proposedAllocation: [{ platform: "google_ads", budget: 15000 }],
          projectedOutcomes: [
            { platform: "google_ads", projectedConversions: 150 },
          ],
          simulationModel: "efficiency_curve",
          dateRange: { start: "2024-01-01", end: "2024-01-31" },
        },
      });

      await scenariosHandler(req, res);

      expect(res._getStatusCode()).toBe(201);
      const data = res._getJSONData();
      expect(data.ok).toBe(true);
      expect(data.scenario.id).toBe("scenario-002");
    });

    it("validates name is required", async () => {
      const { req, res } = createMocks({
        method: "POST",
        body: {
          // Missing name
          currentAllocation: [],
          proposedAllocation: [],
        },
      });

      await scenariosHandler(req, res);

      expect(res._getStatusCode()).toBe(400);
      const data = res._getJSONData();
      expect(data.error).toContain("name");
    });

    it("validates allocations are required", async () => {
      const { req, res } = createMocks({
        method: "POST",
        body: {
          name: "Test Scenario",
          // Missing allocations
        },
      });

      await scenariosHandler(req, res);

      expect(res._getStatusCode()).toBe(400);
    });
  });
});
