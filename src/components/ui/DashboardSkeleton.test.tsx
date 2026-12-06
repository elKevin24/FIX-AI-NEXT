import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { DashboardSkeleton } from './DashboardSkeleton';

describe('DashboardSkeleton', () => {
  it('renders 8 stat card skeletons (2 grids of 4) for stats variant', () => {
    const { container } = render(<DashboardSkeleton variant="stats" label="Cargando stats..." />);
    expect(screen.getByRole('status', { name: 'Cargando stats...' })).toBeDefined();

    const grids = container.querySelectorAll('[class*="statsGrid"]');
    expect(grids).toHaveLength(2);
    const cards = container.querySelectorAll('[class*="statCardSkeleton"]');
    expect(cards).toHaveLength(8);
  });

  it('renders 2 card skeletons for cards variant', () => {
    const { container } = render(<DashboardSkeleton variant="cards" label="Cargando cards..." />);
    const grid = container.querySelector('[class*="cardsGrid"]');
    expect(grid).not.toBeNull();
    expect(grid?.querySelectorAll('[class*="cardSkeleton"]')).toHaveLength(2);
  });

  it('renders a single full-width card skeleton with chart and table preview for fullCard variant', () => {
    const { container } = render(<DashboardSkeleton variant="fullCard" label="Cargando productividad..." />);
    expect(container.querySelector('[class*="cardsGrid"]')).toBeNull();
    expect(container.querySelectorAll('[class*="cardSkeleton"]')).toHaveLength(1);
    expect(container.querySelectorAll('[class*="chartBar"]')).toHaveLength(1);
    expect(container.querySelectorAll('[class*="rowBar"]')).toHaveLength(3);
  });
});
