import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const mockTrack = vi.hoisted(() => vi.fn());

vi.mock('@vercel/analytics', () => ({ track: mockTrack }));

import {
  ANALYTICS_EVENTS,
  ANALYTICS_EVENT_PROP_ALLOWLIST,
  cancelDeferredAnalyticsEvent,
  consumeDeferredAnalyticsEvent,
  deferAnalyticsEvent,
  resetTrackedAnalyticsEvents,
  sanitizeAnalyticsProps,
  trackEvent,
  trackEventOnce,
  type SafeAnalyticsProps,
} from './analytics';

const EXPECTED_EVENTS = [
  'login_success',
  'ticket_created',
  'ticket_resolved',
  'pos_sale_completed',
  'cash_register_opened',
  'export_generated',
  'report_viewed',
];

const FORBIDDEN_PROP_KEYS = [
  'email',
  'name',
  'ticketId',
  'amount',
  'total',
  'price',
  'customerName',
  'customerEmail',
  'phone',
  'nit',
  'dpi',
  'serialNumber',
  'userId',
  'saleNumber',
];

describe('analytics helper', () => {
  beforeEach(() => {
    mockTrack.mockReset();
    resetTrackedAnalyticsEvents();
    window.sessionStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('catálogo y allowlist', () => {
    it('expone exactamente los 7 eventos de conversión permitidos', () => {
      expect(Object.values(ANALYTICS_EVENTS).sort()).toEqual(
        [...EXPECTED_EVENTS].sort(),
      );
      expect(Object.keys(ANALYTICS_EVENT_PROP_ALLOWLIST).sort()).toEqual(
        [...EXPECTED_EVENTS].sort(),
      );
    });

    it('ningún evento permite props con claves potencialmente PII', () => {
      const allAllowedKeys = Object.values(ANALYTICS_EVENT_PROP_ALLOWLIST)
        .flat()
        .map((key) => String(key));

      for (const forbidden of FORBIDDEN_PROP_KEYS) {
        expect(allAllowedKeys).not.toContain(forbidden);
      }
    });
  });

  describe('trackEvent', () => {
    it('envía un evento permitido con sus props permitidas', () => {
      const sent = trackEvent(ANALYTICS_EVENTS.exportGenerated, {
        format: 'xlsx',
        resource: 'tickets',
      });

      expect(sent).toBe(true);
      expect(mockTrack).toHaveBeenCalledTimes(1);
      expect(mockTrack).toHaveBeenCalledWith('export_generated', {
        format: 'xlsx',
        resource: 'tickets',
      });
    });

    it('envía el evento sin props cuando no se pasan', () => {
      expect(trackEvent(ANALYTICS_EVENTS.reportViewed)).toBe(true);
      expect(mockTrack).toHaveBeenCalledWith('report_viewed', undefined);
    });

    it('descarta props fuera de la allowlist (email, name, ticketId, amount...)', () => {
      const unsafeProps = {
        deviceType: 'Laptop',
        email: 'cliente@example.com',
        name: 'Cliente Pérez',
        ticketId: '550e8400-e29b-41d4-a716-446655440000',
        amount: 1500,
        total: 1750,
      };

      const sent = trackEvent(
        ANALYTICS_EVENTS.ticketCreated,
        unsafeProps as unknown as { deviceType?: string; ticketCount?: number },
      );

      expect(sent).toBe(true);
      expect(mockTrack).toHaveBeenCalledWith('ticket_created', {
        deviceType: 'Laptop',
      });
    });

    it('descarta valores con forma de PII aunque la clave esté permitida', () => {
      const sanitized = sanitizeAnalyticsProps(ANALYTICS_EVENTS.ticketCreated, {
        deviceType: 'cliente@example.com',
        ticketCount: 3,
      });
      expect(sanitized).toEqual({ ticketCount: 3 });

      const uuid = sanitizeAnalyticsProps(ANALYTICS_EVENTS.ticketCreated, {
        deviceType: '550e8400-e29b-41d4-a716-446655440000',
      });
      expect(uuid).toEqual({});

      const decimalAmount = sanitizeAnalyticsProps(
        ANALYTICS_EVENTS.ticketCreated,
        { ticketCount: 150.75 },
      );
      expect(decimalAmount).toEqual({});
    });

    it('ignora eventos fuera del catálogo (allowlist de eventos)', () => {
      const trackEventUntyped = trackEvent as (
        event: string,
        props?: Record<string, unknown>,
      ) => boolean;
      const sent = trackEventUntyped('purchase', { amount: 100 });

      expect(sent).toBe(false);
      expect(mockTrack).not.toHaveBeenCalled();
    });

    it('es no-op en SSR (sin window)', () => {
      vi.stubGlobal('window', undefined);

      expect(trackEvent(ANALYTICS_EVENTS.loginSuccess)).toBe(false);
      expect(mockTrack).not.toHaveBeenCalled();
    });

    it('es no-op si track() falla', () => {
      mockTrack.mockImplementationOnce(() => {
        throw new Error('analytics bloqueado');
      });

      expect(trackEvent(ANALYTICS_EVENTS.cashRegisterOpened)).toBe(false);
      expect(mockTrack).toHaveBeenCalledTimes(1);
    });
  });

  describe('trackEventOnce (idempotencia)', () => {
    it('solo envía el evento la primera vez', () => {
      expect(trackEventOnce(ANALYTICS_EVENTS.reportViewed)).toBe(true);
      expect(trackEventOnce(ANALYTICS_EVENTS.reportViewed)).toBe(false);
      expect(mockTrack).toHaveBeenCalledTimes(1);
    });

    it('no marca como enviado si track() falla, permitiendo reintentar', () => {
      mockTrack.mockImplementationOnce(() => {
        throw new Error('fallo temporal');
      });

      expect(trackEventOnce(ANALYTICS_EVENTS.reportViewed)).toBe(false);
      expect(trackEventOnce(ANALYTICS_EVENTS.reportViewed)).toBe(true);
      expect(mockTrack).toHaveBeenCalledTimes(2);
    });

    it('resetTrackedAnalyticsEvents permite volver a enviar', () => {
      trackEventOnce(ANALYTICS_EVENTS.reportViewed);
      resetTrackedAnalyticsEvents();
      expect(trackEventOnce(ANALYTICS_EVENTS.reportViewed)).toBe(true);
    });
  });

  describe('eventos diferidos tras un redirect', () => {
    it('consume el evento una sola vez', () => {
      deferAnalyticsEvent(ANALYTICS_EVENTS.loginSuccess);

      expect(consumeDeferredAnalyticsEvent(ANALYTICS_EVENTS.loginSuccess)).toBe(
        true,
      );
      expect(consumeDeferredAnalyticsEvent(ANALYTICS_EVENTS.loginSuccess)).toBe(
        false,
      );
    });

    it('cancelar descarta el evento pendiente', () => {
      deferAnalyticsEvent(ANALYTICS_EVENTS.ticketCreated);
      cancelDeferredAnalyticsEvent(ANALYTICS_EVENTS.ticketCreated);

      expect(
        consumeDeferredAnalyticsEvent(ANALYTICS_EVENTS.ticketCreated),
      ).toBe(false);
    });

    it('descarta eventos caducados (TTL 60 s)', () => {
      window.sessionStorage.setItem(
        'fix:analytics:deferred:login_success',
        String(Date.now() - 120_000),
      );

      expect(consumeDeferredAnalyticsEvent(ANALYTICS_EVENTS.loginSuccess)).toBe(
        false,
      );
      expect(
        window.sessionStorage.getItem('fix:analytics:deferred:login_success'),
      ).toBeNull();
    });

    it('es no-op en SSR', () => {
      vi.stubGlobal('window', undefined);

      expect(() =>
        deferAnalyticsEvent(ANALYTICS_EVENTS.loginSuccess),
      ).not.toThrow();
      expect(
        consumeDeferredAnalyticsEvent(ANALYTICS_EVENTS.loginSuccess),
      ).toBe(false);
      expect(() =>
        cancelDeferredAnalyticsEvent(ANALYTICS_EVENTS.loginSuccess),
      ).not.toThrow();
    });
  });

  describe('sanitizeAnalyticsProps', () => {
    it('devuelve solo claves permitidas y valores seguros', () => {
      const props: Record<string, unknown> = {
        format: 'csv',
        resource: 'pos-sales',
        email: 'x@y.com',
        amount: 99.5,
        nested: { foo: 'bar' },
      };

      const result: SafeAnalyticsProps = sanitizeAnalyticsProps(
        ANALYTICS_EVENTS.exportGenerated,
        props,
      );

      expect(result).toEqual({ format: 'csv', resource: 'pos-sales' });
    });

    it('descarta strings vacíos, largos, con espacios o IDs numéricos', () => {
      const result = sanitizeAnalyticsProps(ANALYTICS_EVENTS.exportGenerated, {
        format: '',
        resource: 'a'.repeat(65),
      });
      expect(result).toEqual({});

      expect(
        sanitizeAnalyticsProps(ANALYTICS_EVENTS.exportGenerated, {
          format: '12345678',
        }),
      ).toEqual({});

      expect(
        sanitizeAnalyticsProps(ANALYTICS_EVENTS.exportGenerated, {
          format: 'dos palabras',
        }),
      ).toEqual({});
    });
  });
});
