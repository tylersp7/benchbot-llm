import { NextApiRequest, NextApiResponse } from 'next';
import { authenticateApiRequest } from '@/lib/server/auth';

interface ChannelPerformance {
  channel: string;
  spend: string;
  clicks: string;
  conversions: string;
  cpa: string;
  roi: string;
}

// Mock data for Ad Performance by Channel
const mockAdPerformanceByChannelData: ChannelPerformance[] = [
  { channel: 'Google Ads', spend: '$8,000', clicks: '150,000', conversions: '3,000', cpa: '$2.67', roi: '+250%' },
  { channel: 'Meta Ads', spend: '$5,000', clicks: '80,000', conversions: '1,800', cpa: '$2.78', roi: '+220%' },
  { channel: 'LinkedIn Ads', spend: '$2,000', clicks: '20,000', conversions: '200', cpa: '$10.00', roi: '+150%' },
];

const handler = async (req: NextApiRequest, res: NextApiResponse) => {
  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  try {
    await authenticateApiRequest(req);
    // In a real implementation, fetch and aggregate data by channel
    res.status(200).json({ ok: true, data: mockAdPerformanceByChannelData });
  } catch (error) {
    console.error('Error fetching ad performance by channel data:', error);
    res.status(500).json({ ok: false, error: error instanceof Error ? error.message : 'Internal server error' });
  }
};

export default handler;
