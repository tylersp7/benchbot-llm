import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { TrendArrow } from '../../../../components/simplified/TrendArrow';

describe('TrendArrow Component', () => {
  it('renders positive trend correctly', () => {
    render(<TrendArrow value={15.5} />);
    const element = screen.getByText('15.5%', { exact: false });
    expect(element).toHaveClass('text-green-600');
    expect(screen.getByText(/↑/)).toBeInTheDocument();
  });

  it('renders negative trend correctly', () => {
    render(<TrendArrow value={-10.2} />);
    const element = screen.getByText('10.2%', { exact: false });
    expect(element).toHaveClass('text-red-600');
    expect(screen.getByText(/↓/)).toBeInTheDocument();
  });

  it('renders neutral trend correctly', () => {
    render(<TrendArrow value={0} />);
    const element = screen.getByText('0.0%', { exact: false });
    expect(element).toHaveClass('text-gray-500');
    expect(screen.getByText(/→/)).toBeInTheDocument();
  });

  it('renders with badge styling when variant is "badge"', () => {
    render(<TrendArrow value={5} variant="badge" />);
    const element = screen.getByText('5.0%', { exact: false });
    const container = element.parentElement;
    expect(container).toHaveClass('bg-green-100');
    expect(container).toHaveClass('rounded-full');
  });

  it('inverts colors when invertColor is true', () => {
    // For cost metrics, up is bad (red)
    render(<TrendArrow value={10} invertColor={true} />);
    const element = screen.getByText('10.0%', { exact: false });
    expect(element).toHaveClass('text-red-600');
  });

  it('handles null/undefined values gracefully', () => {
    const { container } = render(<TrendArrow value={null as any} />);
    expect(container.firstChild).toBeNull();
  });
});
