import { withPgClient } from "@/lib/server/db";
import { geoToLatLng } from "./geo-coordinates";

export type GeoMetricRow = {
  geoType: string;
  geoCode: string;
  metric: string;
  value: number;
  date: string;
  lat?: number;
  lng?: number;
};

export type PublicOverlayRow = {
  geo: string;
  category: string;
  value: number;
  date: string;
  metadata?: Record<string, unknown>;
  lat?: number;
  lng?: number;
};

export async function fetchGeoMetrics(
  orgId: string,
  geoType?: string,
  limit = 200,
  metric?: string,
  geoPrefix?: string
): Promise<GeoMetricRow[]> {
  return withPgClient(async client => {
    const conditions: string[] = ["org_id = $1"];
    const params: Array<string | number> = [orgId];

    if (geoType) {
      params.push(geoType);
      conditions.push(`geo_type = $${params.length}`);
    }

    if (metric) {
      params.push(metric);
      conditions.push(`metric = $${params.length}`);
    }

    if (geoPrefix) {
      params.push(`${geoPrefix}%`);
      conditions.push(`geo_code LIKE $${params.length}`);
    }

    params.push(limit);

    const result = await client.query<{
      geo_type: string;
      geo_code: string;
      metric: string;
      value: number;
      date: Date;
    }>(
      `
        SELECT geo_type, geo_code, metric, value, date
          FROM geo_metrics
         WHERE ${conditions.join(" AND ")}
         ORDER BY date DESC
         LIMIT $${params.length}
      `,
      params
    );

    return result.rows.map(row => {
      const { lat, lng } = geoToLatLng(row.geo_type, row.geo_code);
      return {
        geoType: row.geo_type,
        geoCode: row.geo_code,
        metric: row.metric,
        value: Number(row.value),
        date: row.date.toISOString().slice(0, 10),
        lat,
        lng,
      };
    });
  });
}

export async function fetchPublicOverlays(
  category: string,
  geoPrefix?: string,
  limit = 200
): Promise<PublicOverlayRow[]> {
  return withPgClient(async client => {
    const result = await client.query<{
      geo: string;
      value: number;
      date: Date;
      category: string;
      metadata: Record<string, unknown> | null;
    }>(
      `
        SELECT p.geo, p.value, p.date, p.metadata, c.name as category
          FROM public_data_points p
          JOIN public_data_categories c ON p.category_id = c.id
         WHERE c.name = $1
           ${geoPrefix ? "AND p.geo LIKE $2" : ""}
         ORDER BY p.date DESC
         LIMIT $3
      `,
      geoPrefix ? [category, `${geoPrefix}%`, limit] : [category, limit]
    );

    return result.rows.map(row => {
      const { lat, lng } = geoToLatLng("state", row.geo);
      return {
        geo: row.geo,
        category: row.category,
        value: Number(row.value),
        date: row.date.toISOString().slice(0, 10),
        metadata: row.metadata ?? undefined,
        lat,
        lng,
      };
    });
  });
}
