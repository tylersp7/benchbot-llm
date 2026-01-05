/**
 * Product performance data sync for ecommerce providers
 *
 * Extracts product-level metrics from order line items and stores
 * in the ecommerce_products and ecommerce_product_metrics tables.
 */
import { withPgClient } from "@/lib/server/db";
import { httpRequest } from "./http-client";
import type { ShopifyOrdersResponse } from "./provider-types";

interface ProductMetric {
  externalProductId: string;
  title: string;
  sku: string | null;
  date: string;
  unitsSold: number;
  revenue: number;
}

/**
 * Upsert a product and return its internal ID
 */
async function upsertProduct(
  orgId: string,
  providerId: string,
  externalProductId: string,
  title: string,
  sku: string | null
): Promise<number> {
  return withPgClient(async client => {
    const result = await client.query<{ id: number }>(
      `INSERT INTO ecommerce_products (org_id, provider_id, external_product_id, title, sku)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (org_id, provider_id, external_product_id)
       DO UPDATE SET title = EXCLUDED.title, sku = COALESCE(EXCLUDED.sku, ecommerce_products.sku), updated_at = now()
       RETURNING id`,
      [orgId, providerId, externalProductId, title, sku]
    );
    return result.rows[0].id;
  });
}

/**
 * Upsert product metrics for a given day
 */
async function upsertProductMetrics(
  orgId: string,
  productId: number,
  day: string,
  unitsSold: number,
  revenue: number
): Promise<void> {
  await withPgClient(async client => {
    await client.query(
      `INSERT INTO ecommerce_product_metrics (org_id, product_id, day, units_sold, revenue, orders_count)
       VALUES ($1, $2, $3, $4, $5, 1)
       ON CONFLICT (product_id, day)
       DO UPDATE SET
         units_sold = ecommerce_product_metrics.units_sold + EXCLUDED.units_sold,
         revenue = ecommerce_product_metrics.revenue + EXCLUDED.revenue,
         orders_count = ecommerce_product_metrics.orders_count + 1`,
      [orgId, productId, day, unitsSold, revenue]
    );
  });
}

/**
 * Extract product metrics from Shopify line items
 */
function extractShopifyProducts(
  orders: ShopifyOrdersResponse["orders"],
  today: string
): ProductMetric[] {
  const metrics: ProductMetric[] = [];

  for (const order of orders ?? []) {
    const date = order.created_at
      ? new Date(order.created_at).toISOString().slice(0, 10)
      : today;

    for (const item of order.line_items ?? []) {
      // Skip items without a product ID (custom line items, tips, etc.)
      if (!item.product_id) continue;

      const quantity = Number(item.quantity ?? 1);
      const price = Number(item.price ?? 0);
      const discount = Number(item.total_discount ?? 0);
      const revenue = price * quantity - discount;

      metrics.push({
        externalProductId: String(item.product_id),
        title: item.title ?? item.name ?? "Unknown Product",
        sku: item.sku ?? null,
        date,
        unitsSold: quantity,
        revenue: Number.isFinite(revenue) ? revenue : 0,
      });
    }
  }

  return metrics;
}

/**
 * Sync product performance data from Shopify orders
 *
 * This function fetches orders and extracts line-item level metrics
 * to populate the ecommerce_products and ecommerce_product_metrics tables.
 */
export async function syncShopifyProducts(
  orgId: string,
  credentials: Record<string, unknown>
): Promise<{ productsUpserted: number; metricsInserted: number }> {
  const accessToken = credentials?.access_token as string | undefined;
  const shopDomain =
    (credentials?.shop_domain as string | undefined) ||
    (credentials?.store_domain as string | undefined);

  if (!accessToken || !shopDomain) {
    return { productsUpserted: 0, metricsInserted: 0 };
  }

  const since = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
  const today = new Date().toISOString().slice(0, 10);

  const url = `https://${shopDomain}/admin/api/2023-10/orders.json?status=any&created_at_min=${encodeURIComponent(
    since
  )}&fields=created_at,line_items`;

  try {
    const res = await httpRequest<ShopifyOrdersResponse>(url, {
      headers: { "X-Shopify-Access-Token": accessToken },
      retries: 1,
    });

    const productMetrics = extractShopifyProducts(res.data?.orders, today);

    // Group by product to reduce upserts
    const productMap = new Map<string, { title: string; sku: string | null }>();
    for (const pm of productMetrics) {
      if (!productMap.has(pm.externalProductId)) {
        productMap.set(pm.externalProductId, { title: pm.title, sku: pm.sku });
      }
    }

    // Upsert products and collect IDs
    const productIdMap = new Map<string, number>();
    for (const [externalId, { title, sku }] of productMap) {
      const id = await upsertProduct(orgId, "shopify", externalId, title, sku);
      productIdMap.set(externalId, id);
    }

    // Aggregate metrics by product+day before inserting
    const aggregated = new Map<
      string,
      { productId: number; day: string; units: number; revenue: number }
    >();
    for (const pm of productMetrics) {
      const productId = productIdMap.get(pm.externalProductId);
      if (!productId) continue;

      const key = `${productId}:${pm.date}`;
      const existing = aggregated.get(key);
      if (existing) {
        existing.units += pm.unitsSold;
        existing.revenue += pm.revenue;
      } else {
        aggregated.set(key, {
          productId,
          day: pm.date,
          units: pm.unitsSold,
          revenue: pm.revenue,
        });
      }
    }

    // Upsert aggregated metrics
    for (const { productId, day, units, revenue } of aggregated.values()) {
      await upsertProductMetrics(orgId, productId, day, units, revenue);
    }

    return {
      productsUpserted: productMap.size,
      metricsInserted: aggregated.size,
    };
  } catch (error) {
    console.error("[product-sync] Shopify product sync failed:", error);
    return { productsUpserted: 0, metricsInserted: 0 };
  }
}

/**
 * Query product performance for an org
 */
export async function getProductPerformance(
  orgId: string,
  limit: number = 10
): Promise<
  Array<{
    id: string;
    name: string;
    revenue: string;
    unitsSold: string;
    conversionRate: string;
  }>
> {
  return withPgClient(async client => {
    // Get product metrics for last 30 days
    const result = await client.query<{
      product_id: number;
      title: string;
      total_revenue: string;
      total_units: string;
      total_orders: string;
    }>(
      `SELECT
         p.id AS product_id,
         p.title,
         COALESCE(SUM(m.revenue), 0) AS total_revenue,
         COALESCE(SUM(m.units_sold), 0) AS total_units,
         COALESCE(SUM(m.orders_count), 0) AS total_orders
       FROM ecommerce_products p
       LEFT JOIN ecommerce_product_metrics m
         ON m.product_id = p.id
         AND m.day >= CURRENT_DATE - INTERVAL '30 days'
       WHERE p.org_id = $1
       GROUP BY p.id, p.title
       ORDER BY SUM(m.revenue) DESC NULLS LAST
       LIMIT $2`,
      [orgId, limit]
    );

    // Get total revenue for conversion rate calculation
    const totalResult = await client.query<{ total: string }>(
      `SELECT COALESCE(SUM(revenue), 0) AS total
       FROM normalized_metrics_unified
       WHERE org_id = $1
         AND day >= CURRENT_DATE - INTERVAL '30 days'`,
      [orgId]
    );
    const totalRevenue = Number(totalResult.rows[0]?.total) || 1;

    return result.rows.map(row => {
      const revenue = Number(row.total_revenue) || 0;
      const conversionRate =
        totalRevenue > 0 ? (revenue / totalRevenue) * 100 : 0;

      return {
        id: `prod_${row.product_id}`,
        name: row.title,
        revenue: `$${revenue.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`,
        unitsSold: String(Number(row.total_units) || 0),
        conversionRate: `${conversionRate.toFixed(1)}%`,
      };
    });
  });
}
