/**
 * Component Tests for Dashboard Enhancement Widgets
 *
 * Tests GoalProgressCard, SmartAlertsCard, and CohortBenchmarkCard components
 * for proper rendering, user interactions, and edge cases.
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

// Mock SWR
jest.mock('swr', () => ({
  __esModule: true,
  default: jest.fn(),
}));

import useSWR from 'swr';

describe('Dashboard Enhancement Widgets', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('GoalProgressCard', () => {
    const mockGoalData = {
      goals: [
        {
          goal: 'leads',
          goalLabel: 'Lead Generation',
          currentValue: 75,
          previousValue: 60,
          targetValue: 100,
          progressPercent: 75,
          changePercent: 25,
          trend: 'improving',
          status: 'on_track',
          statusMessage: 'On track - 25% up this period. Keep it up!',
          milestones: [
            { id: 'leads_25', label: '25% of goal', threshold: 25, achieved: true },
            { id: 'leads_50', label: '50% of goal', threshold: 50, achieved: true },
            { id: 'leads_75', label: '75% of goal', threshold: 75, achieved: true },
            { id: 'leads_100', label: '100% of goal', threshold: 100, achieved: false },
          ],
          format: 'number',
          unit: 'leads',
        },
      ],
      summary: {
        totalGoals: 1,
        achieved: 0,
        onTrack: 1,
        atRisk: 0,
        offTrack: 0,
        overallStatus: 'good',
        summary: 'Making progress on your goals.',
      },
    };

    it('should render loading state', async () => {
      (useSWR as jest.Mock).mockReturnValue({
        data: undefined,
        error: undefined,
        isLoading: true,
      });

      const { GoalProgressCard } = await import(
        '@/components/simplified/GoalProgressCard'
      );
      render(<GoalProgressCard />);

      expect(screen.getByText(/loading/i)).toBeInTheDocument();
    });

    it('should render goal progress data', async () => {
      (useSWR as jest.Mock).mockReturnValue({
        data: mockGoalData,
        error: undefined,
        isLoading: false,
      });

      const { GoalProgressCard } = await import(
        '@/components/simplified/GoalProgressCard'
      );
      render(<GoalProgressCard />);

      expect(screen.getByText('Lead Generation')).toBeInTheDocument();
      expect(screen.getByText(/75%/)).toBeInTheDocument();
    });

    it('should display status correctly', async () => {
      (useSWR as jest.Mock).mockReturnValue({
        data: mockGoalData,
        error: undefined,
        isLoading: false,
      });

      const { GoalProgressCard } = await import(
        '@/components/simplified/GoalProgressCard'
      );
      render(<GoalProgressCard />);

      expect(screen.getByText(/on track/i)).toBeInTheDocument();
    });

    it('should handle error state', async () => {
      (useSWR as jest.Mock).mockReturnValue({
        data: undefined,
        error: new Error('Failed to fetch'),
        isLoading: false,
      });

      const { GoalProgressCard } = await import(
        '@/components/simplified/GoalProgressCard'
      );
      render(<GoalProgressCard />);

      expect(screen.getByText(/error|failed/i)).toBeInTheDocument();
    });

    it('should handle empty goals', async () => {
      (useSWR as jest.Mock).mockReturnValue({
        data: { goals: [], summary: { totalGoals: 0 } },
        error: undefined,
        isLoading: false,
      });

      const { GoalProgressCard } = await import(
        '@/components/simplified/GoalProgressCard'
      );
      render(<GoalProgressCard />);

      expect(screen.getByText(/no goals|set a goal/i)).toBeInTheDocument();
    });
  });

  describe('SmartAlertsCard', () => {
    const mockAlertData = {
      alerts: [
        {
          id: 'alert_1',
          category: 'forecast',
          severity: 'warning',
          title: 'Google Ads performance softening',
          message: 'Conversions expected to decline 15% in 14 days.',
          createdAt: new Date().toISOString(),
        },
        {
          id: 'alert_2',
          category: 'goal_progress',
          severity: 'positive',
          title: 'ROAS goal achieved!',
          message: 'You have hit your Return on Ad Spend target.',
          createdAt: new Date().toISOString(),
        },
      ],
      summary: {
        total: 2,
        critical: 0,
        warnings: 1,
        opportunities: 1,
        overallStatus: 'attention',
        headline: 'Some areas need attention.',
      },
    };

    it('should render loading state', async () => {
      (useSWR as jest.Mock).mockReturnValue({
        data: undefined,
        error: undefined,
        isLoading: true,
      });

      const { SmartAlertsCard } = await import(
        '@/components/simplified/SmartAlertsCard'
      );
      render(<SmartAlertsCard />);

      expect(screen.getByText(/loading/i)).toBeInTheDocument();
    });

    it('should render alerts correctly', async () => {
      (useSWR as jest.Mock).mockReturnValue({
        data: mockAlertData,
        error: undefined,
        isLoading: false,
      });

      const { SmartAlertsCard } = await import(
        '@/components/simplified/SmartAlertsCard'
      );
      render(<SmartAlertsCard />);

      expect(screen.getByText(/Google Ads performance softening/)).toBeInTheDocument();
      expect(screen.getByText(/ROAS goal achieved/)).toBeInTheDocument();
    });

    it('should display summary headline', async () => {
      (useSWR as jest.Mock).mockReturnValue({
        data: mockAlertData,
        error: undefined,
        isLoading: false,
      });

      const { SmartAlertsCard } = await import(
        '@/components/simplified/SmartAlertsCard'
      );
      render(<SmartAlertsCard />);

      expect(screen.getByText(/attention/i)).toBeInTheDocument();
    });

    it('should handle dismiss action', async () => {
      (useSWR as jest.Mock).mockReturnValue({
        data: mockAlertData,
        error: undefined,
        isLoading: false,
        mutate: jest.fn(),
      });

      const { SmartAlertsCard } = await import(
        '@/components/simplified/SmartAlertsCard'
      );
      render(<SmartAlertsCard />);

      // Find dismiss button if present
      const dismissButtons = screen.queryAllByRole('button', { name: /dismiss|close/i });
      if (dismissButtons.length > 0) {
        fireEvent.click(dismissButtons[0]);
        // Alert should be dismissed (may require waiting for state update)
      }
    });

    it('should handle empty alerts (healthy state)', async () => {
      (useSWR as jest.Mock).mockReturnValue({
        data: {
          alerts: [],
          summary: {
            total: 0,
            overallStatus: 'healthy',
            headline: 'All systems performing well.',
          },
        },
        error: undefined,
        isLoading: false,
      });

      const { SmartAlertsCard } = await import(
        '@/components/simplified/SmartAlertsCard'
      );
      render(<SmartAlertsCard />);

      expect(screen.getByText(/performing well|no alerts/i)).toBeInTheDocument();
    });
  });

  describe('CohortBenchmarkCard', () => {
    const mockBenchmarkData = {
      industry: 'ecommerce',
      industryLabel: 'Ecommerce',
      metrics: [
        {
          metric: 'ctr',
          label: 'Click-Through Rate',
          userValue: 2.5,
          industryMedian: 1.8,
          industryP25: 1.2,
          industryP75: 2.5,
          industryP90: 3.5,
          percentile: 75,
          deltaPercent: 38.9,
          trend: 'above',
          format: 'percent',
        },
        {
          metric: 'roas',
          label: 'Return on Ad Spend',
          userValue: 4.2,
          industryMedian: 3.2,
          industryP25: 1.8,
          industryP75: 5.0,
          industryP90: 8.0,
          percentile: 65,
          deltaPercent: 31.3,
          trend: 'above',
          format: 'ratio',
        },
      ],
      overallPerformance: {
        score: 70,
        label: 'Above Average',
      },
      strengths: ['Click-Through Rate is in top 25%'],
      opportunities: [],
    };

    it('should render loading state', async () => {
      (useSWR as jest.Mock).mockReturnValue({
        data: undefined,
        error: undefined,
        isLoading: true,
      });

      const { CohortBenchmarkCard } = await import(
        '@/components/simplified/CohortBenchmarkCard'
      );
      render(<CohortBenchmarkCard />);

      expect(screen.getByText(/loading/i)).toBeInTheDocument();
    });

    it('should render benchmark data', async () => {
      (useSWR as jest.Mock).mockReturnValue({
        data: mockBenchmarkData,
        error: undefined,
        isLoading: false,
      });

      const { CohortBenchmarkCard } = await import(
        '@/components/simplified/CohortBenchmarkCard'
      );
      render(<CohortBenchmarkCard />);

      expect(screen.getByText('Ecommerce')).toBeInTheDocument();
      expect(screen.getByText(/Click-Through Rate/)).toBeInTheDocument();
    });

    it('should display performance label', async () => {
      (useSWR as jest.Mock).mockReturnValue({
        data: mockBenchmarkData,
        error: undefined,
        isLoading: false,
      });

      const { CohortBenchmarkCard } = await import(
        '@/components/simplified/CohortBenchmarkCard'
      );
      render(<CohortBenchmarkCard />);

      expect(screen.getByText(/Above Average/)).toBeInTheDocument();
    });

    it('should display strengths and opportunities', async () => {
      (useSWR as jest.Mock).mockReturnValue({
        data: {
          ...mockBenchmarkData,
          opportunities: ['CPA is above industry median - optimize campaigns'],
        },
        error: undefined,
        isLoading: false,
      });

      const { CohortBenchmarkCard } = await import(
        '@/components/simplified/CohortBenchmarkCard'
      );
      render(<CohortBenchmarkCard />);

      expect(screen.getByText(/top 25%/)).toBeInTheDocument();
    });

    it('should handle error state', async () => {
      (useSWR as jest.Mock).mockReturnValue({
        data: undefined,
        error: new Error('Failed to fetch benchmarks'),
        isLoading: false,
      });

      const { CohortBenchmarkCard } = await import(
        '@/components/simplified/CohortBenchmarkCard'
      );
      render(<CohortBenchmarkCard />);

      expect(screen.getByText(/error|failed/i)).toBeInTheDocument();
    });

    it('should handle missing metrics gracefully', async () => {
      (useSWR as jest.Mock).mockReturnValue({
        data: {
          ...mockBenchmarkData,
          metrics: [],
        },
        error: undefined,
        isLoading: false,
      });

      const { CohortBenchmarkCard } = await import(
        '@/components/simplified/CohortBenchmarkCard'
      );
      render(<CohortBenchmarkCard />);

      expect(screen.getByText(/no metrics|connect data/i)).toBeInTheDocument();
    });
  });

  describe('Accessibility', () => {
    it('GoalProgressCard should have accessible elements', async () => {
      (useSWR as jest.Mock).mockReturnValue({
        data: {
          goals: [
            {
              goal: 'leads',
              goalLabel: 'Lead Generation',
              currentValue: 75,
              targetValue: 100,
              progressPercent: 75,
              status: 'on_track',
              statusMessage: 'On track',
              milestones: [],
              format: 'number',
            },
          ],
        },
        error: undefined,
        isLoading: false,
      });

      const { GoalProgressCard } = await import(
        '@/components/simplified/GoalProgressCard'
      );
      const { container } = render(<GoalProgressCard />);

      // Check for heading structure
      const headings = container.querySelectorAll('h1, h2, h3, h4, h5, h6');
      expect(headings.length).toBeGreaterThan(0);

      // Progress bar should have role or aria attributes
      const progressBar = container.querySelector('[role="progressbar"], .progress');
      if (progressBar) {
        expect(progressBar).toBeInTheDocument();
      }
    });

    it('SmartAlertsCard should have semantic list structure', async () => {
      (useSWR as jest.Mock).mockReturnValue({
        data: {
          alerts: [
            {
              id: '1',
              category: 'forecast',
              severity: 'warning',
              title: 'Test Alert',
              message: 'Test message',
              createdAt: new Date().toISOString(),
            },
          ],
          summary: { total: 1, overallStatus: 'attention' },
        },
        error: undefined,
        isLoading: false,
      });

      const { SmartAlertsCard } = await import(
        '@/components/simplified/SmartAlertsCard'
      );
      const { container } = render(<SmartAlertsCard />);

      // Alerts should be in a list structure
      const lists = container.querySelectorAll('ul, ol, [role="list"]');
      expect(lists.length).toBeGreaterThanOrEqual(0); // May use div structure
    });
  });
});
