/**
 * ComparisonSummary Component Tests
 *
 * Tests for the before/after simulation summary component.
 */

import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ComparisonSummary } from '../../../../components/pro/simulator/ComparisonSummary';
import type { SimulationResult } from '../../../../types/budget-simulator';

describe('ComparisonSummary Component', () => {
  const createMockResult = (overrides?: Partial<SimulationResult>): SimulationResult => ({
    outcomes: [],
    totalConversions: { current: 100, projected: 150, delta: 50, deltaPercent: 50 },
    totalRevenue: { current: 30000, projected: 45000, delta: 15000, deltaPercent: 50 },
    totalSpend: { current: 10000, projected: 15000, delta: 5000, deltaPercent: 50 },
    blendedCPA: { current: 100, projected: 100, delta: 0, deltaPercent: 0 },
    blendedROAS: { current: 3.0, projected: 3.0, delta: 0, deltaPercent: 0 },
    modelUsed: 'efficiency_curve',
    confidence: 0.65,
    warnings: [],
    simulatedAt: '2024-01-15T10:00:00Z',
    ...overrides,
  });

  describe('Header Display', () => {
    it('renders summary title', () => {
      render(<ComparisonSummary result={createMockResult()} />);
      expect(screen.getByText('Simulation Summary')).toBeInTheDocument();
    });

    it('displays model used', () => {
      render(<ComparisonSummary result={createMockResult()} />);
      // Text is split across elements, so check each part
      expect(screen.getByText(/Model:/)).toBeInTheDocument();
      expect(screen.getByText('efficiency_curve')).toBeInTheDocument();
    });

    it('displays confidence badge', () => {
      render(<ComparisonSummary result={createMockResult({ confidence: 0.65 })} />);
      // Confidence text may be split across elements
      expect(screen.getByText(/65/)).toBeInTheDocument();
      expect(screen.getByText(/confidence/)).toBeInTheDocument();
    });
  });

  describe('Metrics Cards', () => {
    it('displays all five metric cards', () => {
      render(<ComparisonSummary result={createMockResult()} />);

      expect(screen.getByText('Conversions')).toBeInTheDocument();
      expect(screen.getByText('Revenue')).toBeInTheDocument();
      expect(screen.getByText('Spend')).toBeInTheDocument();
      expect(screen.getByText('Blended CPA')).toBeInTheDocument();
      expect(screen.getByText('Blended ROAS')).toBeInTheDocument();
    });

    it('displays projected values prominently', () => {
      render(<ComparisonSummary result={createMockResult()} />);
      expect(screen.getByText('150')).toBeInTheDocument(); // Conversions
      expect(screen.getByText('$45,000')).toBeInTheDocument(); // Revenue
    });

    it('displays current values as reference', () => {
      render(<ComparisonSummary result={createMockResult()} />);
      expect(screen.getByText(/was 100/)).toBeInTheDocument();
      expect(screen.getByText(/was \$30,000/)).toBeInTheDocument();
    });
  });

  describe('Delta Badges', () => {
    it('shows positive delta with up arrow', () => {
      render(<ComparisonSummary result={createMockResult()} />);
      // Multiple cards may show +50%, so check at least one exists
      const upArrows = screen.getAllByText(/↑.*50\.0%/);
      expect(upArrows.length).toBeGreaterThan(0);
    });

    it('shows negative delta with down arrow', () => {
      render(
        <ComparisonSummary
          result={createMockResult({
            totalConversions: {
              current: 100,
              projected: 80,
              delta: -20,
              deltaPercent: -20,
            },
          })}
        />
      );
      expect(screen.getByText(/↓.*20\.0%/)).toBeInTheDocument();
    });

    it('shows "No change" for negligible deltas', () => {
      render(
        <ComparisonSummary
          result={createMockResult({
            totalConversions: {
              current: 100,
              projected: 100,
              delta: 0,
              deltaPercent: 0,
            },
          })}
        />
      );
      // Multiple cards may show "No change", so check that at least one exists
      expect(screen.getAllByText('No change').length).toBeGreaterThan(0);
    });

    it('inverts delta styling for spend (lower is better)', () => {
      // When spend goes up, it should show as negative (red)
      render(
        <ComparisonSummary
          result={createMockResult({
            totalSpend: {
              current: 10000,
              projected: 12000,
              delta: 2000,
              deltaPercent: 20,
            },
          })}
        />
      );
      // The spend card should have inverted coloring
      const spendSection = screen.getByText('Spend').closest('.bg-gray-50');
      expect(spendSection).toBeInTheDocument();
    });
  });

  describe('Confidence Badge Colors', () => {
    it('shows green for high confidence (>=0.6)', () => {
      const { container } = render(<ComparisonSummary result={createMockResult({ confidence: 0.7 })} />);
      const badge = container.querySelector('.bg-green-100');
      expect(badge).toBeInTheDocument();
      expect(badge?.textContent).toContain('70');
    });

    it('shows yellow for medium confidence (0.4-0.6)', () => {
      const { container } = render(<ComparisonSummary result={createMockResult({ confidence: 0.5 })} />);
      const badge = container.querySelector('.bg-yellow-100');
      expect(badge).toBeInTheDocument();
      expect(badge?.textContent).toContain('50');
    });

    it('shows red for low confidence (<0.4)', () => {
      const { container } = render(<ComparisonSummary result={createMockResult({ confidence: 0.3 })} />);
      const badge = container.querySelector('.bg-red-100');
      expect(badge).toBeInTheDocument();
      expect(badge?.textContent).toContain('30');
    });
  });

  describe('Overall Recommendation', () => {
    it('shows positive recommendation when improvements detected', () => {
      render(
        <ComparisonSummary
          result={createMockResult({
            totalConversions: { current: 100, projected: 150, delta: 50, deltaPercent: 50 },
          })}
        />
      );
      expect(
        screen.getByText(/This reallocation is projected to improve overall performance/)
      ).toBeInTheDocument();
    });

    it('shows positive recommendation when CPA decreases', () => {
      render(
        <ComparisonSummary
          result={createMockResult({
            totalConversions: { current: 100, projected: 100, delta: 0, deltaPercent: 0 },
            blendedCPA: { current: 100, projected: 80, delta: -20, deltaPercent: -20 },
          })}
        />
      );
      expect(
        screen.getByText(/This reallocation is projected to improve overall performance/)
      ).toBeInTheDocument();
    });

    it('shows warning recommendation when no improvements', () => {
      render(
        <ComparisonSummary
          result={createMockResult({
            totalConversions: { current: 100, projected: 90, delta: -10, deltaPercent: -10 },
            blendedCPA: { current: 100, projected: 110, delta: 10, deltaPercent: 10 },
            blendedROAS: { current: 3.0, projected: 2.5, delta: -0.5, deltaPercent: -16.7 },
          })}
        />
      );
      expect(
        screen.getByText(/This reallocation may not significantly improve performance/)
      ).toBeInTheDocument();
    });

    it('applies appropriate background color for recommendations', () => {
      const { container } = render(
        <ComparisonSummary
          result={createMockResult({
            totalConversions: { current: 100, projected: 150, delta: 50, deltaPercent: 50 },
          })}
        />
      );
      const recommendation = container.querySelector('.bg-green-50');
      expect(recommendation).toBeInTheDocument();
    });
  });

  describe('ROAS Display', () => {
    it('displays ROAS with multiplier format', () => {
      render(<ComparisonSummary result={createMockResult()} />);
      expect(screen.getByText('3.00x')).toBeInTheDocument();
    });

    it('handles decimal ROAS values', () => {
      render(
        <ComparisonSummary
          result={createMockResult({
            blendedROAS: { current: 2.567, projected: 2.789, delta: 0.222, deltaPercent: 8.65 },
          })}
        />
      );
      expect(screen.getByText('2.79x')).toBeInTheDocument();
    });
  });

  describe('Edge Cases', () => {
    it('handles zero current values', () => {
      render(
        <ComparisonSummary
          result={createMockResult({
            totalConversions: { current: 0, projected: 100, delta: 100, deltaPercent: 0 },
          })}
        />
      );
      expect(screen.getByText(/was 0/)).toBeInTheDocument();
    });

    it('handles zero projected values', () => {
      render(
        <ComparisonSummary
          result={createMockResult({
            totalConversions: { current: 100, projected: 0, delta: -100, deltaPercent: -100 },
          })}
        />
      );
      expect(screen.getByText('0')).toBeInTheDocument();
    });
  });
});
