import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { SimplifiedDashboard } from '@/components/SimplifiedDashboard';
import { track } from '@/lib/analytics';

// Mock the track function
jest.mock('@/lib/analytics', () => ({
  track: jest.fn(),
}));

const mockConfig = {
  config: {
    mode: "essentials",
    widgets: ["ad_performance_overview", "simplified_forecast", "simplified_recommendations"],
    layout: "stack",
    selection: ["ad_performance_overview", "simplified_forecast", "simplified_recommendations"],
    order: ["ad_performance_overview", "simplified_forecast", "simplified_recommendations"],
    positions: [],
  },
  theme: "default",
  layout: "stack",
  widgets: [],
};

const mockSimplifiedData = {
  performanceSummary: {
    focusToday: 'Your focus today is on improving ad spend efficiency.',
    traffic: {
      value: '10,000',
      change: '+5%',
      changeType: 'increase',
    },
    roiForecast: {
      value: '3.5x',
      period: 'next 30 days',
    },
    costEfficiency: {
      status: 'Good',
      details: 'Your cost per conversion is below the industry average.',
    },
  },
  forecastBlock: {
    isReady: true,
    sevenDay: {
      trend: 'up',
      metric: 'Conversions',
      projection: '1,200',
    },
    thirtyDay: {
      trend: 'up',
      metric: 'Conversions',
      projection: '5,000',
    },
    explanation: 'Based on your recent performance and market trends.',
  },
  recommendations: [
    {
      id: 'rec-1',
      title: 'Increase budget for campaign "Summer Sale"',
      description: 'This campaign is performing well and has a high ROAS.',
      category: 'Budget',
      impact: 'High',
      action: {
        label: 'View campaign',
        url: '/campaigns/123',
      },
    },
  ],
  turboRecommendation: {
    title: 'Supercharge your "New Leads" campaign',
    description: 'This is the highest-impact action you can take right now.',
    explanation: 'This campaign has the highest potential for growth.',
    action: {
      label: 'Optimize now',
      url: '/campaigns/456/optimize',
    }
  },
  weeklyTips: [
    {
      title: 'Try A/B testing your ad copy',
      description: 'Small changes to your ad copy can lead to big results.',
    },
  ],
};

// Mock fetch
global.fetch = jest.fn((url) => {
  if (url === '/api/dashboard/config') {
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ config: mockConfig }),
    });
  }
  if (url === '/api/dashboard/simplified-data') {
    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ data: mockSimplifiedData }),
    });
  }
  return Promise.resolve({
    ok: false,
    json: () => Promise.resolve({ error: 'Not Found' }),
  });
}) as jest.Mock;

describe('SimplifiedDashboard', () => {
  it('renders the dashboard with key elements', async () => {
    render(<SimplifiedDashboard />);

    // Wait for the data to be fetched and the dashboard to render
    await waitFor(() => {
      // Check for the main heading
      expect(screen.getByText('Your Dashboard')).toBeInTheDocument();

      // Check for the "Ask the Analyst" section
      expect(screen.getByText('Ask the Analyst')).toBeInTheDocument();

      // Check for the Turbo Recommendation
      expect(screen.getByText('Supercharge your "New Leads" campaign')).toBeInTheDocument();

      // Check for Weekly Tips
      expect(screen.getByText('Try A/B testing your ad copy')).toBeInTheDocument();

      // Check for a widget title
      expect(screen.getByText('Performance at a glance')).toBeInTheDocument();
    });

    // Check that the track function was called
    expect(track).toHaveBeenCalledWith('simplified_dashboard_viewed', expect.any(Object));
  });
});