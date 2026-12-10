import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { PageHeader } from './PageHeader';
import { EmptyState } from './EmptyState';

vi.mock('next/link', () => ({
  default: ({ children, href, className }: { children: React.ReactNode; href: string; className?: string }) => (
    <a href={href} className={className}>{children}</a>
  ),
}));

describe('Design System Primitives (PageHeader & EmptyState)', () => {
  it('renders PageHeader with breadcrumbs, title, metadata, description, and actions', () => {
    render(
      <PageHeader
        title="Inventario de Repuestos"
        meta="142 SKUs activos"
        description="Control de existencias, stock mínimo y costo unitario."
        breadcrumbs={[
          { label: 'Panel', href: '/dashboard' },
          { label: 'Repuestos' },
        ]}
        actions={<button type="button">Nuevo repuesto</button>}
      />
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Inventario de Repuestos' })).toBeDefined();
    expect(screen.getByText('142 SKUs activos')).toBeDefined();
    expect(screen.getByText('Control de existencias, stock mínimo y costo unitario.')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Panel' }).getAttribute('href')).toBe('/dashboard');
    expect(screen.getByRole('button', { name: 'Nuevo repuesto' })).toBeDefined();
  });

  it('renders EmptyState with icon, heading, description, and CTA', () => {
    render(
      <EmptyState
        title="Sin órdenes de compra"
        description="Registra tu primera orden para reponer inventario."
        icon={<span data-testid="empty-icon">📦</span>}
        action={<button type="button">Crear orden</button>}
      />
    );

    expect(screen.getByRole('heading', { level: 2, name: 'Sin órdenes de compra' })).toBeDefined();
    expect(screen.getByText('Registra tu primera orden para reponer inventario.')).toBeDefined();
    expect(screen.getByTestId('empty-icon')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Crear orden' })).toBeDefined();
  });
});
