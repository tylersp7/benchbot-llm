import { NextApiRequest, NextApiResponse } from 'next';
import { authenticateApiRequest } from '@/lib/server/auth';

interface ForecastDataPoint {
  date: string;
  actual?: number;
  forecast: number;
  lower_ci?: number;
  upper_ci?: number;
}

interface DetailedForecastData {
  metric: string;
  projectionPeriod: string;
  confidenceLevel: string;
  trendDirection: 'up' | 'down' | 'stable';
  assumptions: string[];
  chartData: ForecastDataPoint[];
}

// Mock data for Detailed Forecast
const mockDetailedForecastData: DetailedForecastData = {
  metric: 'Revenue',
  projectionPeriod: 'Next 30 Days',
  confidenceLevel: '85%',
  trendDirection: 'up',
  assumptions: [
    'Current ad spend levels are maintained.',
    'Seasonal uplift in Q4 continues.',
    'No major competitor changes.',
  ],
  chartData: [
    { date: '2025-11-01', actual: 1000, forecast: 1000, lower_ci: 900, upper_ci: 1100 },
    { date: '2025-11-08', actual: 1100, forecast: 1150, lower_ci: 1050, upper_ci: 1250 },
    { date: '2025-11-15', actual: 1200, forecast: 1300, lower_ci: 1200, upper_ci: 1400 },
    { date: '2025-11-22', actual: 1300, forecast: 1450, lower_ci: 1350, upper_ci: 1550 },
    { date: '2025-11-29', actual: 1400, forecast: 1600, lower_ci: 1500, upper_ci: 1700 },
    { date: '2025-12-06', actual: 1500, forecast: 1750, lower_ci: 1650, upper_ci: 1850 },
    { date: '2025-12-13', actual: 1600, forecast: 1900, lower_ci: 1800, upper_ci: 2000 },
  ],
};

const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  try {
    await authenticateApiRequest(req);
    // In a real implementation, fetch forecast data from DB
    res.status(200).json({ ok: true, data: mockDetailedForecastData });
  } catch (error) {
    console.error('Error fetching detailed forecast data:', error);
    res.status(500).json({ ok: false, error: error instanceof Error ? error.message : 'Internal server error' });
  }
};

export default handler;
