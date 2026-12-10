import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { LocaleProvider } from '@/contexts/LocaleContext';
import LocaleSwitcher from './LocaleSwitcher';

describe('LocaleSwitcher (#87)', () => {
  it('renders current locale (ES) and toggles to EN on click', () => {
    render(
      <LocaleProvider>
        <LocaleSwitcher />
      </LocaleProvider>
    );

    const btn = screen.getByRole('button', { name: /Idioma: ES/i });
    expect(btn.textContent).toBe('ES');

    fireEvent.click(btn);

    expect(
      screen.getByRole('button', { name: /Language: EN/i }).textContent
    ).toBe('EN');
  });
});
