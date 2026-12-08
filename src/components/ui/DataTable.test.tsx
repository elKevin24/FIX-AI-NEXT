import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { DataTable } from './DataTable';
import { ColumnDef } from '@tanstack/react-table';

interface TestItem {
  id: string;
  name: string;
  price: number;
}

const columns: ColumnDef<TestItem>[] = [
  {
    accessorKey: 'name',
    header: 'Product Name',
  },
  {
    accessorKey: 'price',
    header: 'Price',
    cell: ({ row }) => `$${row.original.price.toFixed(2)}`,
  },
];

const mockData: TestItem[] = [
  { id: '1', name: 'Screen iPhone 13', price: 120 },
  { id: '2', name: 'Battery Galaxy S22', price: 65 },
];

describe('DataTable component', () => {
  it('renders table headers and row items', () => {
    render(
      <DataTable
        columns={columns}
        data={mockData}
        caption="Inventario de repuestos"
      />
    );

    expect(screen.getByText('Product Name')).toBeDefined();
    expect(screen.getByText('Price')).toBeDefined();
    expect(screen.getByText('Screen iPhone 13')).toBeDefined();
    expect(screen.getByText('$120.00')).toBeDefined();
    expect(screen.getByText('Battery Galaxy S22')).toBeDefined();
    expect(screen.getByText('$65.00')).toBeDefined();
  });

  it('renders loading skeleton state', () => {
    render(
      <DataTable
        columns={columns}
        data={[]}
        isLoading={true}
      />
    );

    expect(screen.getByText('Cargando datos...')).toBeDefined();
  });

  it('renders empty state when no data exists', () => {
    render(
      <DataTable
        columns={columns}
        data={[]}
        isLoading={false}
      />
    );

    expect(screen.getByText('No hay resultados disponibles.')).toBeDefined();
  });

  it('handles row click events', () => {
    const handleRowClick = vi.fn();
    render(
      <DataTable
        columns={columns}
        data={mockData}
        onRowClick={handleRowClick}
      />
    );

    const row = screen.getByText('Screen iPhone 13');
    fireEvent.click(row);
    expect(handleRowClick).toHaveBeenCalledWith(mockData[0]);

    const tr = row.closest('tr');
    expect(tr).not.toBeNull();
    if (tr) {
      fireEvent.keyDown(tr, { key: 'Enter' });
      fireEvent.keyDown(tr, { key: ' ' });
      expect(handleRowClick).toHaveBeenCalledTimes(3);
    }
  });

  it('supports keyboard-accessible sorting via header button and updates aria-sort', () => {
    render(
      <DataTable
        columns={columns}
        data={mockData}
      />
    );

    const sortBtn = screen.getByRole('button', { name: /product name/i });
    const headerCell = sortBtn.closest('th');
    expect(headerCell?.getAttribute('aria-sort')).toBe('none');

    fireEvent.click(sortBtn);
    expect(headerCell?.getAttribute('aria-sort')).toBe('ascending');

    fireEvent.click(sortBtn);
    expect(headerCell?.getAttribute('aria-sort')).toBe('descending');
  });

  it('preserves server row order when manualSorting is enabled while emitting sorting changes', () => {
    const onSortingChange = vi.fn();
    render(
      <DataTable
        columns={columns}
        data={mockData}
        sorting={[{ id: 'name', desc: false }]}
        onSortingChange={onSortingChange}
        manualSorting
      />
    );

    const rows = screen.getAllByRole('row');
    // Header is rows[0]; rows[1] must stay mockData[0] ('Screen iPhone 13') rather than client-sorted 'Battery Galaxy S22'
    expect(rows[1]?.textContent).toContain('Screen iPhone 13');
    expect(rows[2]?.textContent).toContain('Battery Galaxy S22');

    const sortBtn = screen.getByRole('button', { name: /product name/i });
    fireEvent.click(sortBtn);
    expect(onSortingChange).toHaveBeenCalledTimes(1);
  });

  it('renders native sort buttons in sortable headers and toggles aria-sort', () => {
    render(<DataTable columns={columns} data={mockData} />);

    const sortBtn = screen.getByRole('button', { name: /product name/i });
    const headerCell = sortBtn.closest('th');
    expect(headerCell?.getAttribute('aria-sort')).toBe('none');

    fireEvent.click(sortBtn);
    expect(headerCell?.getAttribute('aria-sort')).toBe('ascending');
  });

  it('triggers onRowClick when pressing Enter or Space on a clickable row', () => {
    const handleRowClick = vi.fn();
    render(
      <DataTable
        columns={columns}
        data={mockData}
        onRowClick={handleRowClick}
      />
    );

    const row = screen.getByText('Screen iPhone 13').closest('tr')!;
    expect(row.getAttribute('tabindex')).toBe('0');

    fireEvent.keyDown(row, { key: 'Enter' });
    fireEvent.keyDown(row, { key: ' ' });
    expect(handleRowClick).toHaveBeenCalledTimes(2);
    expect(handleRowClick).toHaveBeenCalledWith(mockData[0]);
  });
});
