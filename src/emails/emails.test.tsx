import { describe, it, expect } from 'vitest';
import { render as renderEmailHtml } from '@react-email/render';
import React from 'react';

// Render emails as full HTML documents (as sent), instead of mounting <html> inside a <div>.
async function render(element: React.ReactElement) {
  const html = await renderEmailHtml(element);
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return { container: doc.body, html };
}
import TicketCreatedEmail from './TicketCreated';
import TicketStatusChangedEmail from './TicketStatusChanged';
import PartsApprovalRequiredEmail from './PartsApprovalRequired';
import TechnicianAssignedEmail from './TechnicianAssigned';
import SLABreachEmail from './SLABreach';
import LowStockEmail from './LowStock';
import ResetPasswordEmail from './ResetPasswordEmail';
import VerifyEmail from './VerifyEmail';

describe('Transactional Email Templates', () => {
  describe('TicketCreatedEmail', () => {
    it('renders with default and custom props', async () => {
      const { container } = await render(
        <TicketCreatedEmail
          customerName="Alice"
          ticketNumber="TICK-1001"
          ticketTitle="Screen Repair"
          deviceType="Phone"
          deviceModel="iPhone 13"
          ticketLink="https://example.com/tickets/1"
        />
      );
      expect(container.textContent).toContain('Alice');
      expect(container.textContent).toContain('#TICK-1001');
      expect(container.textContent).toContain('Screen Repair');
      expect(container.textContent).toContain('Phone - iPhone 13');
    });

    it('renders with default props', async () => {
      const { container } = await render(<TicketCreatedEmail customerName="Bob" ticketTitle="Test" ticketLink="#" />);
      expect(container.textContent).toContain('Bob');
    });

    it('does not leak /dashboard link in customer email footer (#100)', async () => {
      const { html } = await render(
        <TicketCreatedEmail
          customerName="Alice"
          ticketNumber="TICK-1001"
          ticketTitle="Screen Repair"
          ticketLink="https://example.com/tickets/status?token=abc"
        />
      );
      expect(html).not.toContain('/dashboard');
    });
  });

  describe('TicketStatusChangedEmail', () => {
    it('renders status transition details and notes', async () => {
      const { container } = await render(
        <TicketStatusChangedEmail
          customerName="Charlie"
          ticketNumber="TICK-2002"
          ticketTitle="Battery replacement"
          oldStatus="OPEN"
          newStatus="IN_PROGRESS"
          note="Technician started diagnostics"
          ticketLink="https://example.com/tickets/2"
        />
      );
      expect(container.textContent).toContain('Charlie');
      expect(container.textContent).toContain('#TICK-2002');
      expect(container.textContent).toContain('Technician started diagnostics');
    });

    it('does not leak /dashboard link in customer email footer (#100)', async () => {
      const { html } = await render(
        <TicketStatusChangedEmail
          customerName="Charlie"
          ticketNumber="TICK-2002"
          ticketTitle="Battery replacement"
          oldStatus="OPEN"
          newStatus="IN_PROGRESS"
          ticketLink="https://example.com/tickets/status?token=xyz"
        />
      );
      expect(html).not.toContain('/dashboard');
    });

    it('renders English copy when locale is en (#87)', async () => {
      const { container } = await render(
        <TicketStatusChangedEmail
          customerName="Charlie"
          ticketNumber="TICK-2002"
          ticketTitle="Battery replacement"
          oldStatus="OPEN"
          newStatus="IN_PROGRESS"
          ticketLink="https://example.com/tickets/2"
          locale="en"
        />
      );
      expect(container.textContent).toContain('Service Update');
      expect(container.textContent).toContain('Open');
      expect(container.textContent).toContain('In Progress');
      expect(container.textContent).toContain('View Ticket Details');
    });
  });

  describe('PartsApprovalRequiredEmail', () => {
    it('renders parts list, costs, and approval link', async () => {
      const { container } = await render(
        <PartsApprovalRequiredEmail
          customerName="David"
          ticketNumber="TICK-3003"
          ticketTitle="MacBook Screen"
          partName="OLED Display"
          partSku="DISP-123"
          quantity={1}
          priceAtProposal={150}
          total={150}
          ticketLink="https://example.com/approve/3"
        />
      );
      expect(container.textContent).toContain('David');
      expect(container.textContent).toContain('TICK-3003');
      expect(container.textContent).toContain('OLED Display');
      expect(container.textContent).toContain('Q150.00');
    });

    it('does not default ticketLink to internal /dashboard/tickets path and does not leak /dashboard in footer (#100)', async () => {
      const { container, html } = await render(
        <PartsApprovalRequiredEmail
          customerName="David"
          ticketNumber="TICK-3003"
          ticketTitle="MacBook Screen"
          partName="OLED Display"
          quantity={1}
          priceAtProposal={150}
          total={150}
        />
      );
      expect(html).not.toContain('/dashboard');
      const links = Array.from(container.querySelectorAll('a')).map((a) => a.getAttribute('href') || '');
      for (const href of links) {
        expect(href).not.toContain('/dashboard/tickets');
      }
    });

    it('renders English copy when locale is en (#87)', async () => {
      const { container } = await render(
        <PartsApprovalRequiredEmail
          customerName="David"
          ticketNumber="TICK-3003"
          ticketTitle="MacBook Screen"
          partName="OLED Display"
          quantity={2}
          priceAtProposal={150}
          total={300}
          ticketLink="https://example.com/approve/3"
          locale="en"
        />
      );
      expect(container.textContent).toContain('Parts Approval Required');
      expect(container.textContent).toContain('Quantity');
      expect(container.textContent).toContain('2 units');
      expect(container.textContent).toContain('View Ticket');
    });

    it('renders Spanish copy by default (#87)', async () => {
      const { container } = await render(
        <PartsApprovalRequiredEmail
          customerName="David"
          ticketNumber="TICK-3003"
          ticketTitle="MacBook Screen"
          partName="OLED Display"
          quantity={2}
          priceAtProposal={150}
          total={300}
        />
      );
      expect(container.textContent).toContain('Aprobación de Repuestos Requerida');
      expect(container.textContent).toContain('2 uds');
    });
  });

  describe('TechnicianAssignedEmail', () => {
    it('renders technician assignment notification with dashboard footer link', async () => {
      const { container, html } = await render(
        <TechnicianAssignedEmail
          technicianName="Carlos Tech"
          ticketNumber="TICK-4004"
          ticketTitle="MacBook Logic Board"
          assignedBy="Admin Workshop"
          ticketLink="https://example.com/tickets/4"
        />
      );
      expect(container.textContent).toContain('Carlos Tech');
      expect(container.textContent).toContain('#TICK-4004');
      expect(html).toContain('/dashboard');
    });

    it('renders English copy when locale is en (#87)', async () => {
      const { container } = await render(
        <TechnicianAssignedEmail
          technicianName="Carlos Tech"
          ticketNumber="TICK-4004"
          ticketTitle="MacBook Logic Board"
          assignedBy="Admin Workshop"
          ticketLink="https://example.com/tickets/4"
          locale="en"
        />
      );
      expect(container.textContent).toContain('You have a new ticket assigned');
      expect(container.textContent).toContain('Problem');
      expect(container.textContent).toContain('Manage Ticket');
    });
  });

  describe('SLABreachEmail', () => {
    it('renders SLA breach warning', async () => {
      const { container } = await render(
        <SLABreachEmail
          ticketNumber="TICK-5005"
          title="Critical Server Unit"
          status="CRITICAL"
          timeRemaining="0h (Vencido)"
          ticketLink="https://example.com/tickets/5"
        />
      );
      expect(container.textContent).toContain('TICK-5005');
      expect(container.textContent).toContain('CRITICAL');
    });
  });

  describe('LowStockEmail', () => {
    it('renders low stock alert with parts table and dashboard footer link', async () => {
      const { container, html } = await render(
        <LowStockEmail
          partName="USB-C Charging Port"
          currentQuantity={2}
          tenantName="Taller Central"
        />
      );
      expect(container.textContent).toContain('USB-C Charging Port');
      expect(container.textContent).toContain('2 unidades');
      expect(container.textContent).toContain('Taller Central');
      expect(html).toContain('/dashboard');
    });
  });

  describe('ResetPasswordEmail', () => {
    it('renders password reset instructions and button', async () => {
      const { container } = await render(
        <ResetPasswordEmail
          userEmail="frank@example.com"
          resetLink="https://example.com/reset?token=xyz"
        />
      );
      expect(container.textContent).toContain('frank@example.com');
      expect(container.textContent).toContain('Restablecer Contraseña');
    });
  });

  describe('VerifyEmail (#86)', () => {
    it('renders the verification link in Spanish by default', async () => {
      const { container, html } = await render(
        <VerifyEmail
          userEmail="grace@example.com"
          verifyLink="https://example.com/verify-email?token=abc"
        />
      );
      expect(container.textContent).toContain('grace@example.com');
      expect(container.textContent).toContain('Verifica tu Correo');
      expect(html).toContain('https://example.com/verify-email?token=abc');
    });

    it('renders the English translation when locale is en', async () => {
      const { container } = await render(
        <VerifyEmail
          userEmail="grace@example.com"
          verifyLink="https://example.com/verify-email?token=abc"
          locale="en"
        />
      );
      expect(container.textContent).toContain('Verify your Email');
      expect(container.textContent).toContain('This link expires in 24 hours.');
    });
  });
});
