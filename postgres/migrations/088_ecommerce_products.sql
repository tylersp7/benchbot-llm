-- Ecommerce product performance tracking
-- Stores product-level metrics from Shopify, WooCommerce, BigCommerce, etc.

CREATE TABLE IF NOT EXISTS ecommerce_products (
  id BIGSERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  provider_id TEXT NOT NULL,  -- shopify, woocommerce, bigcommerce
  external_product_id TEXT NOT NULL,  -- Product ID from source system
  sku TEXT,  -- SKU if available
  title TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (org_id, provider_id, external_product_id)
);

CREATE INDEX IF NOT EXISTS ecommerce_products_org ON ecommerce_products(org_id);
CREATE INDEX IF NOT EXISTS ecommerce_products_sku ON ecommerce_products(org_id, sku) WHERE sku IS NOT NULL;

CREATE TABLE IF NOT EXISTS ecommerce_product_metrics (
  id BIGSERIAL PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES orgs(org_id) ON DELETE CASCADE,
  product_id BIGINT NOT NULL REFERENCES ecommerce_products(id) ON DELETE CASCADE,
  day DATE NOT NULL,
  units_sold INTEGER DEFAULT 0,
  revenue NUMERIC(18,2) DEFAULT 0,
  orders_count INTEGER DEFAULT 0,  -- Number of orders containing this product
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (product_id, day)
);

CREATE INDEX IF NOT EXISTS ecommerce_product_metrics_org_day ON ecommerce_product_metrics(org_id, day DESC);
CREATE INDEX IF NOT EXISTS ecommerce_product_metrics_product_day ON ecommerce_product_metrics(product_id, day DESC);

-- Helper function to upsert product metrics
CREATE OR REPLACE FUNCTION upsert_product_metrics(
  p_org_id TEXT,
  p_product_id BIGINT,
  p_day DATE,
  p_units INTEGER,
  p_revenue NUMERIC,
  p_orders INTEGER
) RETURNS VOID AS $$
BEGIN
  INSERT INTO ecommerce_product_metrics (org_id, product_id, day, units_sold, revenue, orders_count)
  VALUES (p_org_id, p_product_id, p_day, p_units, p_revenue, p_orders)
  ON CONFLICT (product_id, day) DO UPDATE SET
    units_sold = ecommerce_product_metrics.units_sold + EXCLUDED.units_sold,
    revenue = ecommerce_product_metrics.revenue + EXCLUDED.revenue,
    orders_count = ecommerce_product_metrics.orders_count + EXCLUDED.orders_count;
END;
$$ LANGUAGE plpgsql;

-- View for product performance with calculated metrics
CREATE OR REPLACE VIEW v_product_performance AS
SELECT
  p.org_id,
  p.id AS product_id,
  p.provider_id,
  p.external_product_id,
  p.sku,
  p.title,
  COALESCE(SUM(m.revenue), 0) AS total_revenue,
  COALESCE(SUM(m.units_sold), 0) AS total_units_sold,
  COALESCE(SUM(m.orders_count), 0) AS total_orders,
  CASE
    WHEN SUM(m.units_sold) > 0 THEN SUM(m.revenue) / SUM(m.units_sold)
    ELSE 0
  END AS avg_price,
  MIN(m.day) AS first_sale_date,
  MAX(m.day) AS last_sale_date
FROM ecommerce_products p
LEFT JOIN ecommerce_product_metrics m ON m.product_id = p.id
GROUP BY p.id, p.org_id, p.provider_id, p.external_product_id, p.sku, p.title;

COMMENT ON TABLE ecommerce_products IS 'Product catalog from ecommerce providers (Shopify, WooCommerce, etc.)';
COMMENT ON TABLE ecommerce_product_metrics IS 'Daily product sales metrics aggregated from order line items';
COMMENT ON VIEW v_product_performance IS 'Aggregated product performance metrics for dashboard widgets';
