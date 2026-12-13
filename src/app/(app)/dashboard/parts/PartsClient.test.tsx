import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import PartsClient from './PartsClient';

vi.mock('next/link', () => ({
  default: ({ children, href, className }: { children: React.ReactNode; href: string; className?: string }) => (
    <a href={href} className={className}>{children}</a>
  ),
}));

describe('PartsClient', () => {
  it('renders Edit as a link to the part edit route without a nested button', () => {
    render(
      <PartsClient
        data={[{
          id: 'part-1',
          name: 'Filtro de aceite',
          sku: 'FO-001',
          quantity: 5,
          minStock: 2,
          price: 120,
          cost: 80,
        }]}
      />
    );

    const editLink = screen.getByRole('link', { name: 'Editar' });

    expect(editLink.getAttribute('href')).toBe('/dashboard/parts/part-1/edit');
    expect(editLink.querySelector('button')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Editar' })).toBeNull();
  });
});
