/**
 * Product Performance API
 *
 * GET /api/data/product-performance
 *
 * Returns product-level performance metrics from ecommerce providers (Shopify, etc.).
 * Data is populated by the product-sync module during data source syncs.
 */
import { NextApiRequest, NextApiResponse } from "next";
import { authenticateApiRequest } from "@/lib/server/auth";
import { getProductPerformance } from "@/lib/server/product-sync";
import { withPgClient } from "@/lib/server/db";
import { createLogger } from "@/lib/logger";

const logger = createLogger("product-performance-api");

const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== "GET") {
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  try {
    const { orgId } = await authenticateApiRequest(req);
    const limit = parseInt(req.query.limit as string) || 10;

    // Check if org has any ecommerce provider connected
    const hasEcommerce = await withPgClient(async client => {
      const result = await client.query<{ count: string }>(
        `SELECT COUNT(*) as count FROM data_sources
         WHERE org_id = $1
           AND source_type IN ('shopify', 'woocommerce', 'bigcommerce')
           AND status = 'connected'`,
        [orgId]
      );
      return Number(result.rows[0]?.count) > 0;
    });

    if (!hasEcommerce) {
      // Return empty data with a message when no ecommerce is connected
      logger.info("No ecommerce provider connected", { context: { orgId } });
      return res.status(200).json({
        ok: true,
        data: [],
        message:
          "Connect an ecommerce provider (Shopify, WooCommerce, etc.) to see product performance.",
      });
    }

    // Query real product performance data
    const products = await getProductPerformance(orgId, limit);

    if (products.length === 0) {
      // Ecommerce connected but no product data yet (sync pending or no orders)
      logger.info("Ecommerce connected but no product data", {
        context: { orgId },
      });
      return res.status(200).json({
        ok: true,
        data: [],
        message:
          "Product data will appear after your first sync. This typically happens within 24 hours.",
      });
    }

    logger.info("Product performance returned", {
      context: { orgId, productCount: products.length },
    });

    res.status(200).json({ ok: true, data: products });
  } catch (error) {
    logger.error(
      "Error fetching product performance data:",
      error instanceof Error ? error : undefined
    );
    res.status(500).json({
      ok: false,
      error: error instanceof Error ? error.message : "Internal server error",
    });
  }
};

export default handler;
