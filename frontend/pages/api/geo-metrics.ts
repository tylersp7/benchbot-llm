import { NextApiRequest, NextApiResponse } from 'next';
import { authenticateApiRequest } from '@/lib/server/auth';

interface GeoMetric {
  geo_level: string;
  geo_code: string;
  metric_type: string;
  metric_value: number;
  date: string;
}

// Mock data for geo metrics
const mockGeoMetrics: GeoMetric[] = [
  { geo_level: 'state', geo_code: 'AZ', metric_type: 'spend', metric_value: 15000, date: '2025-11-01' },
  { geo_level: 'state', geo_code: 'CA', metric_type: 'spend', metric_value: 75000, date: '2025-11-01' },
  { geo_level: 'state', geo_code: 'NY', metric_type: 'spend', metric_value: 45000, date: '2025-11-01' },
  { geo_level: 'state', geo_code: 'AZ', metric_type: 'conversions', metric_value: 300, date: '2025-11-01' },
  { geo_level: 'state', geo_code: 'CA', metric_type: 'conversions', metric_value: 1200, date: '2025-11-01' },
  { geo_level: 'state', geo_code: 'NY', metric_type: 'conversions', metric_value: 800, date: '2025-11-01' },
];

const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  try {
    // Authenticate the request
    await authenticateApiRequest(req);

    // In a real implementation, you would fetch data from the geo_metrics table
    // based on orgId, date range, and metric_type.
    res.status(200).json({ ok: true, data: mockGeoMetrics });

  } catch (error) {
    console.error('Error fetching geo metrics:', error);
    // @ts-ignore
    const message = error.message || 'An unexpected error occurred';
    res.status(500).json({ ok: false, error: message });
  }
};

export default handler;
