// TEMP FIX: Disabled server-only causing Vercel runtime errors
// import 'server-only';
/**
 * Category Auto-Discovery Module
 *
 * STATUS: ACTIVE (AI-Powered)
 * This module uses OpenAI APIs for embedding generation and term extraction.
 * Requires OPENAI_API_KEY environment variable.
 *
 * PURPOSE:
 * Uses vector embeddings and similarity search to automatically discover
 * new category opportunities from campaign data, product descriptions,
 * and existing category labels. Helps identify expansion opportunities
 * that humans might miss.
 *
 * FEATURES:
 * - Embedding generation using OpenAI ada-002 (1536 dimensions)
 * - Cosine similarity search via pgvector extension
 * - AI-powered term extraction using GPT-4o-mini
 * - Proposal storage with confidence scoring
 * - Adoption workflow for accepted proposals
 *
 * FLOW:
 * 1. Extract text from campaigns (ad copy, keywords, descriptions)
 * 2. Generate embeddings using OpenAI ada-002 (1536 dimensions)
 * 3. Similarity search against existing embeddings (pgvector)
 * 4. For novel texts (low similarity), extract search terms via AI
 * 5. Store proposals with confidence scores for review
 *
 * DATABASE TABLES REQUIRED:
 * - category_embeddings: Stores text + vector embeddings per org
 * - ext_category_proposals: Stores AI-generated category proposals
 *
 * COST:
 * - OpenAI ada-002 embeddings: ~$0.0001 per 1K tokens
 * - GPT-4o-mini for extraction: ~$0.00015 per 1K input tokens
 *
 * USED BY:
 * - Not directly called by buildContextPack.ts
 * - Intended for batch processing / scheduled jobs
 * - Called from API routes for on-demand discovery
 *
 * @module lib/external/category-discovery
 * @status active
 * @mode ai-powered
 * @cost variable (OpenAI API)
 */

import OpenAI from "openai";
import { withPgClient } from "../../lib/server/db";

export type EmbeddingSource = "campaign" | "manual" | "proposal";

export interface CategoryEmbedding {
  id?: number;
  orgId: string;
  source: EmbeddingSource;
  text: string;
  embedding?: number[]; // 1536-dimension vector
  createdAt?: string;
}

export interface CategoryProposal {
  id?: number;
  orgId: string;
  terms: string[];
  geo?: string;
  label?: string;
  confidence: number; // 0.0 to 1.0
  adopted?: boolean;
  createdAt?: string;
  adoptedAt?: string | null;
}

export interface DiscoveryInput {
  orgId: string;
  userId?: string;
  campaignTexts?: string[]; // Ad copy, keywords, descriptions
  existingCategories?: string[]; // Current category labels
  minConfidence?: number; // Minimum confidence threshold (default 0.6)
  maxProposals?: number; // Maximum proposals to generate (default 5)
}

export interface DiscoveryResult {
  embeddingsGenerated: number;
  proposalsCreated: number;
  proposals: CategoryProposal[];
}

/**
 * Generate OpenAI ada-002 embedding (1536 dimensions) for text
 */
async function generateEmbedding(text: string): Promise<number[]> {
  const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
  });

  const response = await openai.embeddings.create({
    model: "text-embedding-ada-002",
    input: text.trim(),
  });

  const first = response.data[0];
  if (!first?.embedding) {
    throw new Error("Failed to generate embedding: missing response data");
  }

  return first.embedding;
}

/**
 * Store embedding in database
 */
async function storeEmbedding(embedding: CategoryEmbedding): Promise<number> {
  return withPgClient(async client => {
    const { rows } = await client.query<{ id: number }>(
      `INSERT INTO category_embeddings (org_id, source, text, embedding)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (org_id, source, text) DO UPDATE
       SET embedding = EXCLUDED.embedding
       RETURNING id`,
      [
        embedding.orgId,
        embedding.source,
        embedding.text,
        JSON.stringify(embedding.embedding),
      ]
    );
    const inserted = rows[0];
    if (!inserted) {
      throw new Error("Failed to upsert category embedding");
    }
    return inserted.id;
  });
}

/**
 * Find similar embeddings using cosine similarity (pgvector)
 */
async function findSimilarEmbeddings(
  orgId: string,
  embedding: number[],
  limit = 10
): Promise<Array<{ id: number; text: string; similarity: number }>> {
  return withPgClient(async client => {
    // pgvector cosine similarity: 1 - (embedding <=> target)
    // Returns values from 0 (identical) to 2 (opposite direction)
    // We convert to 0-1 similarity score where 1 is most similar
    const { rows } = await client.query<{
      id: number;
      text: string;
      similarity: number;
    }>(
      `SELECT id, text,
              1 - (embedding <=> $1::vector) AS similarity
       FROM category_embeddings
       WHERE org_id = $2
       ORDER BY embedding <=> $1::vector
       LIMIT $3`,
      [JSON.stringify(embedding), orgId, limit]
    );
    return rows;
  });
}

/**
 * Extract search terms from text using OpenAI
 */
async function extractSearchTerms(
  text: string,
  existingCategories: string[]
): Promise<{
  terms: string[];
  label: string;
  confidence: number;
}> {
  const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
  });

  const prompt = `Analyze this marketing text and extract relevant search terms that could define a new category:

Text: "${text}"

Existing categories: ${existingCategories.join(", ") || "none"}

Generate:
1. 2-4 specific search terms (keywords that define this category)
2. A concise category label (2-4 words)
3. Confidence score 0.0-1.0 based on text clarity and differentiation from existing categories

Respond in JSON format:
{
  "terms": ["term1", "term2", ...],
  "label": "Category Label",
  "confidence": 0.85
}`;

  const response = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [
      {
        role: "system",
        content:
          "You are a marketing intelligence assistant that identifies category opportunities from campaign data.",
      },
      { role: "user", content: prompt },
    ],
    response_format: { type: "json_object" },
    temperature: 0.3,
  });

  const choice = response.choices[0];
  const content = choice?.message?.content ?? "{}";
  const parsed = JSON.parse(content) as {
    terms?: string[];
    label?: string;
    confidence?: number;
  };

  return {
    terms: parsed.terms || [],
    label: parsed.label || "Unknown Category",
    confidence: Math.max(0, Math.min(1, parsed.confidence || 0.5)),
  };
}

/**
 * Store category proposal in database
 */
async function storeProposal(proposal: CategoryProposal): Promise<number> {
  return withPgClient(async client => {
    const { rows } = await client.query<{ id: number }>(
      `INSERT INTO ext_category_proposals (org_id, terms, geo, label, confidence)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (org_id, terms) DO UPDATE
       SET label = EXCLUDED.label,
           confidence = EXCLUDED.confidence
       RETURNING id`,
      [
        proposal.orgId,
        proposal.terms,
        proposal.geo || "US",
        proposal.label,
        proposal.confidence,
      ]
    );
    const inserted = rows[0];
    if (!inserted) {
      throw new Error("Failed to upsert category proposal");
    }
    return inserted.id;
  });
}

/**
 * Main category discovery function
 *
 * Process:
 * 1. Generate embeddings for campaign texts
 * 2. Find similar existing embeddings
 * 3. For novel texts (low similarity), extract search terms and create proposals
 * 4. Store embeddings and proposals in database
 */
export async function discoverCategories(
  input: DiscoveryInput
): Promise<DiscoveryResult> {
  const {
    orgId,
    campaignTexts = [],
    existingCategories = [],
    minConfidence = 0.6,
    maxProposals = 5,
  } = input;

  let embeddingsGenerated = 0;
  let proposalsCreated = 0;
  const proposals: CategoryProposal[] = [];

  // Process each campaign text
  for (const text of campaignTexts) {
    if (!text || text.trim().length < 10) {
      continue; // Skip empty or very short texts
    }

    try {
      // 1. Generate embedding
      const embedding = await generateEmbedding(text);
      embeddingsGenerated++;

      // 2. Check for similar existing embeddings
      const similarEmbeddings = await findSimilarEmbeddings(
        orgId,
        embedding,
        5
      );
      const topSimilar = similarEmbeddings[0];
      const maxSimilarity = topSimilar?.similarity ?? 0;

      // 3. If similarity is low (novel text), generate proposal
      if (maxSimilarity < 0.7) {
        // This is a potentially new category
        const extracted = await extractSearchTerms(text, existingCategories);

        if (
          extracted.confidence >= minConfidence &&
          extracted.terms.length > 0
        ) {
          // 4. Store proposal
          const proposalId = await storeProposal({
            orgId,
            terms: extracted.terms,
            label: extracted.label,
            confidence: extracted.confidence,
            geo: "US",
          });

          proposals.push({
            id: proposalId,
            orgId,
            terms: extracted.terms,
            label: extracted.label,
            confidence: extracted.confidence,
            geo: "US",
          });

          proposalsCreated++;
        }

        // 5. Store embedding for future similarity searches
        await storeEmbedding({
          orgId,
          source: "campaign",
          text,
          embedding,
        });
      }

      // Stop if we've reached max proposals
      if (proposalsCreated >= maxProposals) {
        break;
      }
    } catch (error) {
      console.error(
        "Category discovery error for text:",
        text.slice(0, 50),
        error
      );
      // Continue processing other texts
    }
  }

  return {
    embeddingsGenerated,
    proposalsCreated,
    proposals,
  };
}

/**
 * Fetch category proposals for an org
 */
export async function fetchCategoryProposals(
  orgId: string,
  includeAdopted = false
): Promise<CategoryProposal[]> {
  return withPgClient(async client => {
    const query = includeAdopted
      ? `SELECT id, org_id AS "orgId", terms, geo, label, confidence, adopted, created_at AS "createdAt", adopted_at AS "adoptedAt"
         FROM ext_category_proposals
         WHERE org_id = $1
         ORDER BY confidence DESC, created_at DESC`
      : `SELECT id, org_id AS "orgId", terms, geo, label, confidence, adopted, created_at AS "createdAt", adopted_at AS "adoptedAt"
         FROM ext_category_proposals
         WHERE org_id = $1 AND adopted = false
         ORDER BY confidence DESC, created_at DESC`;

    const { rows } = await client.query<CategoryProposal>(query, [orgId]);
    return rows;
  });
}

/**
 * Adopt a category proposal
 */
export async function adoptCategoryProposal(
  orgId: string,
  proposalId: number
): Promise<void> {
  return withPgClient(async client => {
    await client.query(
      `UPDATE ext_category_proposals
       SET adopted = true, adopted_at = now()
       WHERE id = $1 AND org_id = $2`,
      [proposalId, orgId]
    );
  });
}
