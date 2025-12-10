import { NextApiRequest, NextApiResponse } from 'next';
import { withPgClient } from '../../../lib/server/db';
import { createLogger } from '../../../lib/logger';

const logger = createLogger('pull-public-data-cron');

interface PublicDataCategory {
  id: string;
  key: string;
  name: string;
  source: string;
  description: string;
}

interface PublicDataPoint {
  category_id: string;
  geo_level: string;
  geo_code: string;
  date: string;
  value: number;
  extra?: object;
}

const PUBLIC_DATA_CATEGORIES_TO_SEED = [
  {
    key: 'gtrends_keyword',
    name: 'Google Trends: Marketing Interest',
    source: 'google_trends',
    description: 'Search interest for marketing-related keywords',
  },
  {
    key: 'bls_unemployment',
    name: 'BLS Unemployment Rate',
    source: 'bls',
    description: 'Bureau of Labor Statistics unemployment rate',
  },
];

const generateMockDataPoints = (categoryId: string, categoryKey: string): PublicDataPoint[] => {
  const dataPoints: PublicDataPoint[] = [];
  const today = new Date();

  for (let i = 0; i < 30; i++) {
    const date = new Date(today);
    date.setDate(today.getDate() - i);
    const dateString = date.toISOString().split('T')[0];

    // Mock data for Google Trends (national level)
    if (categoryKey === 'gtrends_keyword') {
      dataPoints.push({
        category_id: categoryId,
        geo_level: 'country',
        geo_code: 'US',
        date: dateString,
        value: Math.floor(Math.random() * 50) + 50, // 50-100
        extra: { keyword: 'marketing trends' },
      });
    }

    // Mock data for BLS Unemployment (state level, e.g., AZ)
    if (categoryKey === 'bls_unemployment') {
      dataPoints.push({
        category_id: categoryId,
        geo_level: 'state',
        geo_code: 'AZ',
        date: dateString,
        value: parseFloat((Math.random() * (7 - 3) + 3).toFixed(1)), // 3.0-7.0
        extra: { seriesId: 'LASST040000000000003' },
      });
    }
  }
  return dataPoints;
};

const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  // Only allow GET requests for cron jobs for simplicity, though POST with secret is more secure
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  try {
    // In a real application, you'd want to secure this endpoint
    // e.g., by checking a secret header or IP whitelist.
    logger.info('Starting public data pull cron job');

    await withPgClient(async (client) => {
      // Seed categories if they don't exist
      const seededCategories: PublicDataCategory[] = [];
      for (const cat of PUBLIC_DATA_CATEGORIES_TO_SEED) {
        const { rows } = await client.query<PublicDataCategory>(
          `INSERT INTO public.public_data_categories (key, name, source, description)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (key) DO UPDATE SET
             name = EXCLUDED.name,
             source = EXCLUDED.source,
             description = EXCLUDED.description,
             updated_at = NOW()
           RETURNING id, key, name, source, description`,
          [cat.key, cat.name, cat.source, cat.description]
        );
        if (rows.length > 0) {
          seededCategories.push(rows[0]);
        }
      }

      // Generate and insert data points for each category
      for (const category of seededCategories) {
        const dataPointsToInsert = generateMockDataPoints(category.id, category.key);

        for (const dp of dataPointsToInsert) {
          await client.query(
            `INSERT INTO public.public_data_points (category_id, geo_level, geo_code, date, value, extra)
             VALUES ($1, $2, $3, $4, $5, $6)
             ON CONFLICT (category_id, geo_level, geo_code, date) DO UPDATE SET
               value = EXCLUDED.value,
               extra = EXCLUDED.extra
             `,
            [dp.category_id, dp.geo_level, dp.geo_code, dp.date, dp.value, dp.extra || {}]
          );
        }
        logger.info(`Inserted/updated ${dataPointsToInsert.length} data points for category ${category.name}`);
      }
    });

    logger.info('Public data pull cron job completed successfully');
    res.status(200).json({ ok: true, message: 'Public data pulled and updated.' });
  } catch (error) {
    logger.error('Error in public data pull cron job:', error instanceof Error ? error : undefined);
    const message = error instanceof Error ? error.message : 'An unexpected error occurred.';
    res.status(500).json({ ok: false, error: message });
  }
};

export default handler;