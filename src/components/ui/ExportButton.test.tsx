import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import ExportButton from './ExportButton';

describe('ExportButton component', () => {
  it('renders export button and format options', () => {
    render(<ExportButton type="tickets" />);
    expect(screen.getByRole('button', { name: /exportar/i })).toBeDefined();
    expect(screen.getByText('Excel (.xlsx)')).toBeDefined();
    expect(screen.getByText('CSV (.csv)')).toBeDefined();
  });

  it('triggers export link download on format click', () => {
    const createElementSpy = vi.spyOn(document, 'createElement');
    render(<ExportButton type="parts" />);

    const excelBtn = screen.getByText('Excel (.xlsx)');
    fireEvent.click(excelBtn);

    expect(createElementSpy).toHaveBeenCalledWith('a');
    createElementSpy.mockRestore();
  });

  it('toggles menu via click and closes on Escape for mobile and keyboard users', () => {
    render(<ExportButton type="tickets" />);
    const trigger = screen.getByRole('button', { name: /exportar/i });

    expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getAllByRole('menuitem')).toHaveLength(2);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });
});
