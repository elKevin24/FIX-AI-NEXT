import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, renderHook, act } from '@testing-library/react';
import { LocaleProvider, useLocale } from './LocaleContext';

function wrapper({ children }: { children: React.ReactNode }) {
  return <LocaleProvider>{children}</LocaleProvider>;
}

describe('LocaleContext (#87)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.lang = 'es';
    vi.restoreAllMocks();
  });

  it('usa español por defecto sin preferencia guardada', () => {
    const { result } = renderHook(() => useLocale(), { wrapper });
    expect(result.current.locale).toBe('es');
  });

  it('lee la preferencia guardada en localStorage', () => {
    window.localStorage.setItem('NEXT_LOCALE', 'en');
    const { result } = renderHook(() => useLocale(), { wrapper });
    expect(result.current.locale).toBe('en');
  });

  it('ignora un valor inválido guardado', () => {
    window.localStorage.setItem('NEXT_LOCALE', 'fr');
    const { result } = renderHook(() => useLocale(), { wrapper });
    expect(result.current.locale).toBe('es');
  });

  it('setLocale persiste en localStorage, cookie y <html lang>', () => {
    const { result } = renderHook(() => useLocale(), { wrapper });
    act(() => result.current.setLocale('en'));
    expect(result.current.locale).toBe('en');
    expect(window.localStorage.getItem('NEXT_LOCALE')).toBe('en');
    expect(document.cookie).toContain('NEXT_LOCALE=en');
    expect(document.documentElement.lang).toBe('en');
  });

  it('traduce con el diccionario del idioma y cae a español/fallback/clave', () => {
    window.localStorage.setItem('NEXT_LOCALE', 'en');
    const { result } = renderHook(() => useLocale(), { wrapper });
    expect(result.current.t('common.save')).toBe('Save');
    expect(result.current.t('clave.inexistente', 'fallback')).toBe('fallback');
    expect(result.current.t('clave.inexistente')).toBe('clave.inexistente');
  });

  it('provee un contexto por defecto usable sin provider', () => {
    const { result } = renderHook(() => useLocale());
    expect(result.current.locale).toBe('es');
    expect(result.current.t('common.save')).toBe('Guardar');
  });

  it('renderiza los children dentro del provider', () => {
    const { getByText } = render(
      <LocaleProvider>
        <span>contenido</span>
      </LocaleProvider>
    );
    expect(getByText('contenido')).toBeTruthy();
  });
});
