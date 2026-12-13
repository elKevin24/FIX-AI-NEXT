import { describe, it, expect } from 'vitest';
import {
  EMAIL_DICTIONARIES,
  getEmailTranslator,
  isEmailLocale,
  normalizeEmailLocale,
  translateEmailStatus,
  type EmailTranslationKey,
} from './i18n';

describe('email i18n (#87)', () => {
  it('los diccionarios ES/EN comparten exactamente las mismas claves', () => {
    expect(Object.keys(EMAIL_DICTIONARIES.en).sort()).toEqual(
      Object.keys(EMAIL_DICTIONARIES.es).sort()
    );
  });

  it('traduce al español por defecto', () => {
    const tr = getEmailTranslator();
    expect(tr('ticketStatus.heading')).toBe('Actualización de Servicio');
    expect(tr('does.not.exist' as EmailTranslationKey)).toBe('does.not.exist');
  });

  it('traduce al inglés', () => {
    const tr = getEmailTranslator('en');
    expect(tr('ticketStatus.heading')).toBe('Service Update');
    expect(tr('partsApproval.heading')).toBe('Parts Approval Required');
  });

  it('interpola variables', () => {
    const tr = getEmailTranslator('en');
    expect(tr('ticketStatus.preview', { ticket: 'TK-1', status: 'Open' })).toBe(
      'Ticket update #TK-1: Open'
    );
    expect(tr('technicianAssigned.body', { assignedBy: 'Ana' })).toBe(
      'Ana assigned you a new service order.'
    );
  });

  it('conserva las variables desconocidas del template', () => {
    const tr = getEmailTranslator('es');
    expect(tr('ticketStatus.preview', { ticket: 'TK-2' })).toBe(
      'Actualización ticket #TK-2: {status}'
    );
  });

  it('traduce estados conocidos y deja intactos los desconocidos', () => {
    expect(translateEmailStatus('IN_PROGRESS', 'es')).toBe('En Progreso');
    expect(translateEmailStatus('IN_PROGRESS', 'en')).toBe('In Progress');
    expect(translateEmailStatus('CUSTOM_STATE', 'en')).toBe('CUSTOM_STATE');
  });

  it('normaliza locales no soportados a español', () => {
    expect(isEmailLocale('en')).toBe(true);
    expect(isEmailLocale('fr')).toBe(false);
    expect(normalizeEmailLocale('fr')).toBe('es');
    expect(normalizeEmailLocale(undefined)).toBe('es');
    expect(normalizeEmailLocale('en')).toBe('en');
  });
});
