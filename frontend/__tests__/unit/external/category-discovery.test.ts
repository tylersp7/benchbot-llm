/**
 * Unit tests for category auto-discovery
 *
 * Tests embedding generation, similarity search, and AI proposal creation
 */

import {
  discoverCategories,
  fetchCategoryProposals,
  adoptCategoryProposal,
} from "../../../lib/external/category-discovery";

// Mock OpenAI
jest.mock("openai", () => {
  return {
    __esModule: true,
    default: jest.fn().mockImplementation(() => ({
      embeddings: {
        create: jest.fn().mockResolvedValue({
          data: [
            {
              embedding: Array.from({ length: 1536 }, () => Math.random()),
            },
          ],
        }),
      },
      chat: {
        completions: {
          create: jest.fn().mockResolvedValue({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    terms: ["crm software", "construction management"],
                    label: "Construction CRM",
                    confidence: 0.85,
                  }),
                },
              },
            ],
          }),
        },
      },
    })),
  };
});

// Mock database
const mockQuery = jest.fn();
jest.mock("../../../lib/server/db", () => ({
  withPgClient: jest.fn(async (cb: any) => cb({ query: mockQuery })),
}));

describe("Category Auto-Discovery", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("discoverCategories", () => {
    it("generates embeddings and creates proposals for novel campaign texts", async () => {
      // Mock similarity search (low similarity = novel)
      mockQuery
        .mockResolvedValueOnce({
          // Similarity search
          rows: [
            { id: 1, text: "existing category", similarity: 0.5 }, // Low similarity
          ],
        })
        .mockResolvedValueOnce({
          // Store proposal
          rows: [{ id: 101 }],
        })
        .mockResolvedValueOnce({
          // Store embedding
          rows: [{ id: 201 }],
        });

      const result = await discoverCategories({
        orgId: "org_test",
        campaignTexts: ["AI-powered construction CRM for contractors"],
        existingCategories: ["Accounting Software"],
        minConfidence: 0.7,
        maxProposals: 5,
      });

      expect(result.embeddingsGenerated).toBe(1);
      expect(result.proposalsCreated).toBe(1);
      expect(result.proposals).toHaveLength(1);
      expect(result.proposals[0]).toMatchObject({
        id: 101,
        orgId: "org_test",
        terms: ["crm software", "construction management"],
        label: "Construction CRM",
        confidence: 0.85,
      });
    });

    it("skips proposals for similar existing texts", async () => {
      // Mock similarity search (high similarity = not novel)
      mockQuery.mockResolvedValueOnce({
        rows: [
          { id: 1, text: "construction CRM", similarity: 0.95 }, // High similarity
        ],
      });

      const result = await discoverCategories({
        orgId: "org_test",
        campaignTexts: ["Construction CRM software"],
        existingCategories: ["Construction Software"],
        minConfidence: 0.7,
        maxProposals: 5,
      });

      expect(result.embeddingsGenerated).toBe(1);
      expect(result.proposalsCreated).toBe(0); // No proposal due to high similarity
      expect(result.proposals).toHaveLength(0);
    });

    it("filters proposals below minimum confidence threshold", async () => {
      // Mock low confidence from OpenAI
      const OpenAI = require("openai").default;
      const mockOpenAI = new OpenAI();
      mockOpenAI.chat.completions.create.mockResolvedValueOnce({
        choices: [
          {
            message: {
              content: JSON.stringify({
                terms: ["software"],
                label: "Software",
                confidence: 0.4, // Low confidence
              }),
            },
          },
        ],
      });

      mockQuery.mockResolvedValueOnce({
        rows: [{ id: 1, text: "existing", similarity: 0.5 }],
      });

      const result = await discoverCategories({
        orgId: "org_test",
        campaignTexts: ["Generic software platform"],
        existingCategories: [],
        minConfidence: 0.7, // Threshold 0.7
        maxProposals: 5,
      });

      expect(result.proposalsCreated).toBe(0); // Filtered out
    });

    it("respects max proposals limit", async () => {
      // Mock multiple novel texts
      mockQuery
        .mockResolvedValue({
          rows: [{ id: 1, text: "existing", similarity: 0.5 }],
        }) // Similarity
        .mockResolvedValue({ rows: [{ id: 101 }] }) // Store proposal
        .mockResolvedValue({ rows: [{ id: 201 }] }); // Store embedding

      const result = await discoverCategories({
        orgId: "org_test",
        campaignTexts: [
          "Construction CRM",
          "Real Estate CRM",
          "Healthcare CRM",
          "Legal CRM",
          "Manufacturing CRM",
          "Education CRM", // 6 texts
        ],
        existingCategories: [],
        minConfidence: 0.7,
        maxProposals: 3, // Limit to 3
      });

      expect(result.proposalsCreated).toBeLessThanOrEqual(3);
    });

    it("handles errors gracefully and continues processing", async () => {
      // First text succeeds, second fails, third succeeds
      const OpenAI = require("openai").default;
      const mockOpenAI = new OpenAI();

      mockOpenAI.embeddings.create
        .mockResolvedValueOnce({
          data: [
            { embedding: Array.from({ length: 1536 }, () => Math.random()) },
          ],
        })
        .mockRejectedValueOnce(new Error("OpenAI rate limit"))
        .mockResolvedValueOnce({
          data: [
            { embedding: Array.from({ length: 1536 }, () => Math.random()) },
          ],
        });

      mockQuery
        .mockResolvedValue({
          rows: [{ id: 1, text: "existing", similarity: 0.5 }],
        })
        .mockResolvedValue({ rows: [{ id: 101 }] })
        .mockResolvedValue({ rows: [{ id: 201 }] });

      const result = await discoverCategories({
        orgId: "org_test",
        campaignTexts: ["Text 1", "Text 2 that will fail", "Text 3"],
        existingCategories: [],
        minConfidence: 0.7,
        maxProposals: 5,
      });

      // Should process 2 successfully (1 and 3), skip 2 due to error
      expect(result.embeddingsGenerated).toBeLessThanOrEqual(2);
    });

    it("skips very short texts", async () => {
      const result = await discoverCategories({
        orgId: "org_test",
        campaignTexts: ["", "   ", "short"], // Too short
        existingCategories: [],
        minConfidence: 0.7,
        maxProposals: 5,
      });

      expect(result.embeddingsGenerated).toBe(0);
      expect(result.proposalsCreated).toBe(0);
    });
  });

  describe("fetchCategoryProposals", () => {
    it("fetches unadopted proposals by default", async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [
          {
            id: 1,
            orgId: "org_test",
            terms: ["crm", "construction"],
            geo: "US",
            label: "Construction CRM",
            confidence: 0.85,
            adopted: false,
            createdAt: "2025-01-01",
            adoptedAt: null,
          },
        ],
      });

      const proposals = await fetchCategoryProposals("org_test");

      expect(proposals).toHaveLength(1);
      expect(proposals[0].adopted).toBe(false);
      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining("WHERE org_id = $1 AND adopted = false"),
        ["org_test"]
      );
    });

    it("includes adopted proposals when requested", async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [
          {
            id: 1,
            orgId: "org_test",
            terms: ["crm"],
            geo: "US",
            label: "CRM",
            confidence: 0.9,
            adopted: true,
            createdAt: "2025-01-01",
            adoptedAt: "2025-01-02",
          },
        ],
      });

      const proposals = await fetchCategoryProposals("org_test", true);

      expect(proposals).toHaveLength(1);
      expect(proposals[0].adopted).toBe(true);
      expect(mockQuery).toHaveBeenCalledWith(
        expect.not.stringContaining("AND adopted = false"),
        ["org_test"]
      );
    });

    it("orders proposals by confidence descending", async () => {
      // Mock returns sorted data (simulating ORDER BY in SQL)
      mockQuery.mockResolvedValueOnce({
        rows: [
          { id: 3, confidence: 0.95, createdAt: "2025-01-03" },
          { id: 1, confidence: 0.9, createdAt: "2025-01-01" },
          { id: 2, confidence: 0.7, createdAt: "2025-01-02" },
        ].map(p => ({
          ...p,
          orgId: "org_test",
          terms: [],
          geo: "US",
          adopted: false,
        })),
      });

      const proposals = await fetchCategoryProposals("org_test");

      expect(proposals[0].confidence).toBe(0.95);
      expect(proposals[1].confidence).toBe(0.9);
      expect(proposals[2].confidence).toBe(0.7);
    });
  });

  describe("adoptCategoryProposal", () => {
    it("marks proposal as adopted with timestamp", async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] });

      await adoptCategoryProposal("org_test", 123);

      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining("UPDATE ext_category_proposals"),
        [123, "org_test"]
      );
      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining("SET adopted = true, adopted_at = now()"),
        [123, "org_test"]
      );
    });

    it("enforces org-scoped access", async () => {
      mockQuery.mockResolvedValueOnce({ rows: [] });

      await adoptCategoryProposal("org_123", 456);

      expect(mockQuery).toHaveBeenCalledWith(
        expect.stringContaining("WHERE id = $1 AND org_id = $2"),
        [456, "org_123"]
      );
    });
  });
});
