import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { Recommendations } from '../../../../components/simplified/Recommendations';
import type { SimplifiedRecommendation } from '../../../../types/simplified-dashboard';

// Mock analytics
jest.mock('../../../../lib/analytics', () => ({
  track: jest.fn(),
}));

import { track } from '../../../../lib/analytics';

describe('Recommendations Component', () => {
  const createMockRecommendation = (overrides?: Partial<SimplifiedRecommendation>): SimplifiedRecommendation => ({
    id: 1,
    title: 'Increase Meta budget by 10%',
    estimatedImpact: 'High',
    reason: 'Meta campaigns are performing 20% above benchmark',
    priority: 1,
    category: 'budget',
    ...overrides,
  });

  const createMockRecommendationWithExplainability = (): SimplifiedRecommendation => ({
    id: 2,
    title: 'Optimize ad timing',
    estimatedImpact: 'Medium',
    reason: 'Peak engagement hours identified',
    priority: 2,
    category: 'timing',
    explainability: {
      dataSignal: 'Higher CTR between 9 AM and 11 AM',
      methodology: 'Analyzed 30 days of click patterns',
      confidence: 85,
      supportingMetrics: [
        { name: 'CTR', value: '4.2%', trend: 'up' },
        { name: 'Conversions', value: '128', trend: 'up' },
      ],
      learnMoreUrl: 'https://example.com/learn-more',
    },
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Empty State', () => {
    it('renders empty state when no recommendations', () => {
      render(<Recommendations data={[]} />);

      expect(screen.getByText('Recommendations')).toBeInTheDocument();
      expect(screen.getByText(/No recommendations at this time/)).toBeInTheDocument();
    });
  });

  describe('Card Layout (default)', () => {
    it('renders recommendations in card layout by default', () => {
      const data = [createMockRecommendation()];
      render(<Recommendations data={data} />);

      expect(screen.getByText('Recommendations')).toBeInTheDocument();
      expect(screen.getByText('Actions that could improve your results')).toBeInTheDocument();
      expect(screen.getByText('Increase Meta budget by 10%')).toBeInTheDocument();
    });

    it('displays recommendation details correctly', () => {
      const data = [createMockRecommendation()];
      render(<Recommendations data={data} />);

      expect(screen.getByText('Meta campaigns are performing 20% above benchmark')).toBeInTheDocument();
      expect(screen.getByText(/High/)).toBeInTheDocument();
    });

    it('shows priority badge for high priority items', () => {
      const data = [createMockRecommendation({ priority: 1 })];
      render(<Recommendations data={data} />);

      expect(screen.getByText('Priority')).toBeInTheDocument();
    });

    it('does not show priority badge for low priority items', () => {
      const data = [createMockRecommendation({ priority: 5 })];
      render(<Recommendations data={data} />);

      expect(screen.queryByText('Priority')).not.toBeInTheDocument();
    });

    it('renders next step message', () => {
      const data = [createMockRecommendation()];
      render(<Recommendations data={data} />);

      expect(screen.getByText(/Next step:/)).toBeInTheDocument();
    });
  });

  describe('List Layout', () => {
    it('renders recommendations in list layout', () => {
      const data = [createMockRecommendation()];
      render(<Recommendations data={data} layout="list" />);

      expect(screen.getByText('Your Action Plan')).toBeInTheDocument();
      expect(screen.getByText('Suggested improvements based on your current performance')).toBeInTheDocument();
    });
  });

  describe('Category Icons', () => {
    it.each([
      ['budget', '$'],
      ['targeting', 'O'],
      ['creative', '*'],
      ['bidding', '^'],
      ['timing', 'T'],
    ])('displays correct icon for %s category', (category, expectedIcon) => {
      const data = [createMockRecommendation({ category: category as SimplifiedRecommendation['category'] })];
      render(<Recommendations data={data} />);

      expect(screen.getByText(expectedIcon)).toBeInTheDocument();
    });
  });

  describe('Impact Styling', () => {
    it('applies high impact styling', () => {
      const data = [createMockRecommendation({ estimatedImpact: 'High impact expected' })];
      render(<Recommendations data={data} />);

      expect(screen.getByText(/High impact expected/)).toBeInTheDocument();
    });

    it('applies medium impact styling for unspecified impact', () => {
      const data = [createMockRecommendation({ estimatedImpact: 'Moderate improvement' })];
      render(<Recommendations data={data} />);

      expect(screen.getByText(/Moderate improvement/)).toBeInTheDocument();
    });

    it('applies low impact styling', () => {
      const data = [createMockRecommendation({ estimatedImpact: 'Low but helpful' })];
      render(<Recommendations data={data} />);

      expect(screen.getByText(/Low but helpful/)).toBeInTheDocument();
    });
  });

  describe('Explainability Panel', () => {
    it('shows "Why?" button when explainability data exists', () => {
      const data = [createMockRecommendationWithExplainability()];
      render(<Recommendations data={data} />);

      expect(screen.getByText('Why?')).toBeInTheDocument();
    });

    it('does not show "Why?" button when no explainability data', () => {
      const data = [createMockRecommendation()];
      render(<Recommendations data={data} />);

      expect(screen.queryByText('Why?')).not.toBeInTheDocument();
    });

    it('expands explainability panel on click', () => {
      const data = [createMockRecommendationWithExplainability()];
      render(<Recommendations data={data} />);

      fireEvent.click(screen.getByText('Why?'));

      expect(screen.getByText('Why this recommendation?')).toBeInTheDocument();
      expect(screen.getByText('Higher CTR between 9 AM and 11 AM')).toBeInTheDocument();
      expect(screen.getByText('Analyzed 30 days of click patterns')).toBeInTheDocument();
    });

    it('shows confidence bar in explainability panel', () => {
      const data = [createMockRecommendationWithExplainability()];
      render(<Recommendations data={data} />);

      fireEvent.click(screen.getByText('Why?'));

      expect(screen.getByText('85%')).toBeInTheDocument();
    });

    it('shows supporting metrics in explainability panel', () => {
      const data = [createMockRecommendationWithExplainability()];
      render(<Recommendations data={data} />);

      fireEvent.click(screen.getByText('Why?'));

      expect(screen.getByText(/CTR: 4.2%/)).toBeInTheDocument();
      expect(screen.getByText(/Conversions: 128/)).toBeInTheDocument();
    });

    it('shows learn more link when available', () => {
      const data = [createMockRecommendationWithExplainability()];
      render(<Recommendations data={data} />);

      fireEvent.click(screen.getByText('Why?'));

      const link = screen.getByText('Learn more ↗');
      expect(link).toBeInTheDocument();
      expect(link).toHaveAttribute('href', 'https://example.com/learn-more');
    });

    it('collapses explainability panel on close button click', () => {
      const data = [createMockRecommendationWithExplainability()];
      render(<Recommendations data={data} />);

      fireEvent.click(screen.getByText('Why?'));
      expect(screen.getByText('Why this recommendation?')).toBeInTheDocument();

      fireEvent.click(screen.getByLabelText('Close explanation'));
      expect(screen.queryByText('Why this recommendation?')).not.toBeInTheDocument();
    });

    it('toggles button text when expanded', () => {
      const data = [createMockRecommendationWithExplainability()];
      render(<Recommendations data={data} />);

      expect(screen.getByText('Why?')).toBeInTheDocument();

      fireEvent.click(screen.getByText('Why?'));
      expect(screen.getByText('Hide')).toBeInTheDocument();
    });
  });

  describe('Industry Filtering', () => {
    it('filters recommendations by industry', () => {
      const data = [
        createMockRecommendation({ id: 1, title: 'E-commerce tip', industries: ['ecommerce'] }),
        createMockRecommendation({ id: 2, title: 'General tip', industries: [] }),
        createMockRecommendation({ id: 3, title: 'Healthcare tip', industries: ['healthcare'] }),
      ];
      render(<Recommendations data={data} industry="ecommerce" />);

      expect(screen.getByText('E-commerce tip')).toBeInTheDocument();
      expect(screen.getByText('General tip')).toBeInTheDocument();
      expect(screen.queryByText('Healthcare tip')).not.toBeInTheDocument();
    });
  });

  describe('Priority Sorting', () => {
    it('sorts recommendations by priority', () => {
      const data = [
        createMockRecommendation({ id: 1, title: 'Third', priority: 3 }),
        createMockRecommendation({ id: 2, title: 'First', priority: 1 }),
        createMockRecommendation({ id: 3, title: 'Second', priority: 2 }),
      ];
      render(<Recommendations data={data} />);

      const titles = screen.getAllByRole('heading', { level: 3 });
      expect(titles[0]).toHaveTextContent('First');
      expect(titles[1]).toHaveTextContent('Second');
      expect(titles[2]).toHaveTextContent('Third');
    });
  });

  describe('Action Links', () => {
    it('renders action link when provided', () => {
      const data = [createMockRecommendation({
        action: { label: 'Go to Meta Ads', type: 'link', url: 'https://facebook.com/ads' },
      })];
      render(<Recommendations data={data} />);

      const link = screen.getByText(/Go to Meta Ads/);
      expect(link).toBeInTheDocument();
      expect(link.closest('a')).toHaveAttribute('href', 'https://facebook.com/ads');
    });
  });

  describe('Analytics Tracking', () => {
    it('tracks recommendation view on mount', () => {
      const data = [createMockRecommendation()];
      render(<Recommendations data={data} />);

      expect(track).toHaveBeenCalledWith('recommendation_viewed', expect.objectContaining({
        count: 1,
        layout: 'cards',
      }));
    });

    it('tracks explainability panel expansion', () => {
      const data = [createMockRecommendationWithExplainability()];
      render(<Recommendations data={data} />);

      fireEvent.click(screen.getByText('Why?'));

      expect(track).toHaveBeenCalledWith('recommendation_explainability_viewed', expect.objectContaining({
        recommendationId: 2,
        title: 'Optimize ad timing',
        category: 'timing',
      }));
    });

    it('tracks action link clicks', () => {
      const data = [createMockRecommendation({
        action: { label: 'Go to Meta', type: 'link', url: 'https://meta.com' },
      })];
      render(<Recommendations data={data} />);

      fireEvent.click(screen.getByText(/Go to Meta/));

      expect(track).toHaveBeenCalledWith('recommendation_clicked', expect.objectContaining({
        recommendationId: 1,
        actionLabel: 'Go to Meta',
      }));
    });
  });

  describe('Accessibility', () => {
    it('has proper heading structure', () => {
      const data = [createMockRecommendation()];
      render(<Recommendations data={data} />);

      expect(screen.getByRole('heading', { level: 2 })).toBeInTheDocument();
    });

    it('has accessible close button in explainability panel', () => {
      const data = [createMockRecommendationWithExplainability()];
      render(<Recommendations data={data} />);

      fireEvent.click(screen.getByText('Why?'));

      expect(screen.getByLabelText('Close explanation')).toBeInTheDocument();
    });

    it('has proper link accessibility for learn more', () => {
      const data = [createMockRecommendationWithExplainability()];
      render(<Recommendations data={data} />);

      fireEvent.click(screen.getByText('Why?'));

      const link = screen.getByText('Learn more ↗');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      expect(link).toHaveAttribute('target', '_blank');
    });
  });
});
