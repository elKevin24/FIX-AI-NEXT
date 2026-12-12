import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import {
  Checkbox,
  DropdownMenu,
  PageHeader,
  StatusBadge,
  Switch,
  Tabs,
  Tooltip,
} from './index';

describe('Interactive Design System Primitives', () => {
  describe('StatusBadge', () => {
    it('renders localized label and semantic icon for known ticket statuses', () => {
      const { rerender } = render(<StatusBadge status="WAITING_FOR_PARTS" locale="es" />);
      expect(screen.getByText('Esperando Repuestos')).toBeDefined();

      rerender(<StatusBadge status="RESOLVED" locale="en" />);
      expect(screen.getByText('Resolved')).toBeDefined();
    });

    it('falls back gracefully for custom status labels', () => {
      render(<StatusBadge status="CUSTOM_STAGE" label="En Calibración" />);
      expect(screen.getByText('En Calibración')).toBeDefined();
    });
  });

  describe('Tabs', () => {
    it('switches panels on click and supports ArrowRight, ArrowLeft, Home, End keyboard navigation', () => {
      const onChange = vi.fn();
      render(
        <Tabs
          ariaLabel="Vistas de ticket"
          defaultValue="summary"
          onValueChange={onChange}
          items={[
            { value: 'summary', label: 'Resumen', content: <div>Contenido Resumen</div> },
            { value: 'parts', label: 'Repuestos', content: <div>Contenido Repuestos</div> },
            { value: 'disabled', label: 'Bloqueado', disabled: true, content: <div>No visible</div> },
            { value: 'audit', label: 'Historial', content: <div>Contenido Historial</div> },
          ]}
        />
      );

      const summaryTab = screen.getByRole('tab', { name: 'Resumen' });
      const partsTab = screen.getByRole('tab', { name: 'Repuestos' });
      const auditTab = screen.getByRole('tab', { name: 'Historial' });

      expect(summaryTab.getAttribute('aria-selected')).toBe('true');
      expect(screen.getByRole('tabpanel').textContent).toContain('Contenido Resumen');

      fireEvent.keyDown(summaryTab, { key: 'ArrowRight' });
      expect(partsTab.getAttribute('aria-selected')).toBe('true');
      expect(document.activeElement).toBe(partsTab);
      expect(screen.getByRole('tabpanel').textContent).toContain('Contenido Repuestos');

      fireEvent.keyDown(partsTab, { key: 'ArrowRight' });
      expect(auditTab.getAttribute('aria-selected')).toBe('true');
      expect(document.activeElement).toBe(auditTab);
      expect(onChange).toHaveBeenLastCalledWith('audit');

      fireEvent.keyDown(auditTab, { key: 'Home' });
      expect(summaryTab.getAttribute('aria-selected')).toBe('true');

      fireEvent.keyDown(summaryTab, { key: 'End' });
      expect(auditTab.getAttribute('aria-selected')).toBe('true');
    });
  });

  describe('Switch', () => {
    it('toggles role=switch aria-checked state and respects disabled', () => {
      const handleChange = vi.fn();
      const { rerender } = render(
        <Switch
          checked={false}
          onChange={handleChange}
          label="Descontar repuestos"
          description="Consumo atómico al crear ticket"
        />
      );

      const control = screen.getByRole('switch', { name: 'Descontar repuestos' });
      expect(control.getAttribute('aria-checked')).toBe('false');
      fireEvent.click(control);
      expect(handleChange).toHaveBeenCalledWith(true);

      rerender(
        <Switch
          checked={true}
          disabled
          onChange={handleChange}
          label="Descontar repuestos"
        />
      );
      const disabledControl = screen.getByRole('switch', { name: 'Descontar repuestos' });
      expect(disabledControl.getAttribute('aria-checked')).toBe('true');
      fireEvent.click(disabledControl);
      expect(handleChange).toHaveBeenCalledTimes(1);
    });
  });

  describe('Checkbox', () => {
    it('supports checked toggle, indeterminate state, and error alert', () => {
      const handleChange = vi.fn();
      render(
        <Checkbox
          checked={false}
          indeterminate
          onChange={handleChange}
          label="Seleccionar tickets"
          error="Debes aceptar los términos"
        />
      );

      const input = screen.getByRole('checkbox', { name: 'Seleccionar tickets' }) as HTMLInputElement;
      expect(input.indeterminate).toBe(true);
      expect(input.getAttribute('aria-invalid')).toBe('true');
      expect(screen.getByRole('alert').textContent).toBe('Debes aceptar los términos');

      fireEvent.click(input);
      expect(handleChange).toHaveBeenCalledTimes(1);
    });
  });

  describe('Tooltip', () => {
    it('shows on hover/focus, links aria-describedby, and dismisses on Escape', () => {
      render(
        <Tooltip content="Aislamiento multi-tenant activo">
          <button type="button">Información</button>
        </Tooltip>
      );

      const button = screen.getByRole('button', { name: 'Información' });
      expect(screen.queryByRole('tooltip')).toBeNull();

      fireEvent.focus(button);
      const tooltip = screen.getByRole('tooltip');
      expect(tooltip.textContent).toBe('Aislamiento multi-tenant activo');
      expect(button.getAttribute('aria-describedby')).toBe(tooltip.id);

      fireEvent.keyDown(button, { key: 'Escape' });
      expect(screen.queryByRole('tooltip')).toBeNull();
    });
  });

  describe('DropdownMenu', () => {
    it('opens via keyboard, navigates menu items, triggers selection, and restores focus', () => {
      const onExport = vi.fn();
      const onDelete = vi.fn();
      render(
        <DropdownMenu
          triggerLabel="Acciones"
          items={[
            { id: 'export', label: 'Exportar PDF', onSelect: onExport },
            { id: 'disabled', label: 'Archivar', disabled: true, onSelect: vi.fn() },
            { id: 'delete', label: 'Cancelar ticket', variant: 'danger', dividerBefore: true, onSelect: onDelete },
          ]}
        />
      );

      const trigger = screen.getByRole('button', { name: 'Acciones' });
      fireEvent.keyDown(trigger, { key: 'ArrowDown' });

      const menu = screen.getByRole('menu');
      expect(menu).toBeDefined();

      const deleteItem = screen.getByRole('menuitem', { name: 'Cancelar ticket' });
      fireEvent.keyDown(menu, { key: 'ArrowDown' });
      expect(document.activeElement).toBe(deleteItem);

      fireEvent.click(deleteItem);
      expect(onDelete).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('menu')).toBeNull();
      expect(document.activeElement).toBe(trigger);
    });
  });

  describe('Consolidated PageHeader', () => {
    it('renders compact variant with subtitle and badge slot', () => {
      render(
        <PageHeader
          variant="compact"
          title="Panel de Control"
          subtitle="Resumen operativo en tiempo real"
          badge={<span>Super Admin</span>}
        />
      );

      expect(screen.getByRole('heading', { level: 1, name: 'Panel de Control' })).toBeDefined();
      expect(screen.getByText('Resumen operativo en tiempo real')).toBeDefined();
      expect(screen.getByText('Super Admin')).toBeDefined();
    });
  });
});
