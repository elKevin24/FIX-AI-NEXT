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

    const trigger = screen.getByRole('button', { name: /exportar/i });
    fireEvent.click(trigger);

    const excelBtn = screen.getByRole('menuitem', { name: 'Excel (.xlsx)' });
    fireEvent.click(excelBtn);

    expect(createElementSpy).toHaveBeenCalledWith('a');
    createElementSpy.mockRestore();
  });

  it('toggles menu via click and closes on Escape restoring focus to trigger', () => {
    render(<ExportButton type="tickets" />);
    const trigger = screen.getByRole('button', { name: /exportar/i });

    expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const items = screen.getAllByRole('menuitem');
    expect(items).toHaveLength(2);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);
  });

  it('supports ArrowDown, ArrowUp, Home, and End keyboard navigation inside menu', () => {
    render(<ExportButton type="tickets" />);
    const trigger = screen.getByRole('button', { name: /exportar/i });

    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    expect(trigger.getAttribute('aria-expanded')).toBe('true');

    const [excelItem, csvItem] = screen.getAllByRole('menuitem');
    expect(excelItem).toBeDefined();
    expect(csvItem).toBeDefined();

    fireEvent.keyDown(excelItem!, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(csvItem);

    fireEvent.keyDown(csvItem!, { key: 'Home' });
    expect(document.activeElement).toBe(excelItem);

    fireEvent.keyDown(excelItem!, { key: 'End' });
    expect(document.activeElement).toBe(csvItem);

    fireEvent.keyDown(csvItem!, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(excelItem);
  });

  it('closes menu on outside pointerdown (touch and mouse)', () => {
    render(
      <div>
        <ExportButton type="tickets" />
        <button type="button">Outside</button>
      </div>
    );
    const trigger = screen.getByRole('button', { name: /exportar/i });
    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Outside' }));
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });
});
