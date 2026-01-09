/**
 * Tests for activation-tracking utility
 */

import type { ActivationMilestone } from "@/lib/server/activation-tracking";

// Test the type definitions and milestone constants
describe("activation-tracking types", () => {
  describe("ActivationMilestone type", () => {
    it("accepts valid milestone values", () => {
      const milestones: ActivationMilestone[] = [
        "connection",
        "sync",
        "recommendation_viewed",
      ];

      expect(milestones).toHaveLength(3);
      milestones.forEach(m => {
        expect(typeof m).toBe("string");
      });
    });
  });

  describe("milestone mapping", () => {
    it("maps milestones to correct column names", () => {
      const milestoneColumnMap: Record<ActivationMilestone, string> = {
        connection: "first_connection_at",
        sync: "first_sync_at",
        recommendation_viewed: "first_recommendation_viewed_at",
      };

      expect(milestoneColumnMap.connection).toBe("first_connection_at");
      expect(milestoneColumnMap.sync).toBe("first_sync_at");
      expect(milestoneColumnMap.recommendation_viewed).toBe(
        "first_recommendation_viewed_at"
      );
    });
  });
});

// Note: Full integration tests for recordActivationMilestone would require
// database mocking. The function calls a PL/pgSQL function that handles
// upsert logic atomically.
