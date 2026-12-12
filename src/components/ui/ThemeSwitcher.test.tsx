import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import ThemeSwitcher from './ThemeSwitcher';
import { ThemeProvider } from '@/contexts/ThemeContext';

const memoryStorage = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => store[key] ?? null,
    setItem: (key: string, value: string) => { store[key] = value; },
    removeItem: (key: string) => { delete store[key]; },
    clear: () => { store = {}; },
  };
})();

Object.defineProperty(window, 'localStorage', {
  writable: true,
  value: memoryStorage,
});

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

describe('ThemeSwitcher component', () => {
  beforeEach(() => {
    localStorage.clear();
    document.cookie = 'theme=; Max-Age=0; Path=/';
    document.documentElement.removeAttribute('data-theme');
  });

  it('opens menu via keyboard, selects Dark theme, persists cookie and announces change', () => {
    render(
      <ThemeProvider>
        <ThemeSwitcher />
      </ThemeProvider>
    );

    const trigger = screen.getByRole('button', { name: /cambiar tema/i });
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });

    const menu = screen.getByRole('menu', { name: /selección de tema/i });
    expect(menu).toBeDefined();

    const darkOption = screen.getByRole('menuitem', { name: /^dark$/i });
    fireEvent.click(darkOption);

    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(localStorage.getItem('theme')).toBe('dark');
    expect(document.cookie).toContain('theme=dark');
    expect(screen.getByText('Tema cambiado a Dark')).toBeDefined();
  });

  it('includes visible label in accessible name and updates it when theme changes', () => {
    render(
      <ThemeProvider>
        <ThemeSwitcher />
      </ThemeProvider>
    );

    const trigger = screen.getByRole('button', { name: 'Cambiar tema: Auto (Sistema)' });
    expect(trigger).toBeDefined();

    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('menuitem', { name: /^dark$/i }));

    expect(screen.getByRole('button', { name: 'Cambiar tema: Dark' })).toBeDefined();
  });

  it('closes menu on Escape key and returns focus to the trigger button', () => {
    render(
      <ThemeProvider>
        <ThemeSwitcher />
      </ThemeProvider>
    );

    const trigger = screen.getByRole('button', { name: /cambiar tema/i });
    fireEvent.click(trigger);
    const menu = screen.getByRole('menu');
    fireEvent.keyDown(menu, { key: 'Escape' });

    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('restores focus to trigger on Enter selection and closes menu on Tab', () => {
    render(
      <ThemeProvider>
        <ThemeSwitcher />
      </ThemeProvider>
    );

    const trigger = screen.getByRole('button', { name: /cambiar tema/i });
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Enter' });

    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);

    fireEvent.click(trigger);
    expect(screen.getByRole('menu')).toBeDefined();
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Tab' });
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('supports selecting Light Colorblind theme with light colorScheme', () => {
    render(
      <ThemeProvider>
        <ThemeSwitcher />
      </ThemeProvider>
    );

    const trigger = screen.getByRole('button', { name: /cambiar tema/i });
    fireEvent.click(trigger);

    const lightColorblindOption = screen.getByRole('menuitem', { name: /^light colorblind$/i });
    fireEvent.click(lightColorblindOption);

    expect(document.documentElement.getAttribute('data-theme')).toBe('light-colorblind');
    expect(document.documentElement.style.colorScheme).toBe('light');
    expect(localStorage.getItem('theme')).toBe('light-colorblind');
    expect(document.cookie).toContain('theme=light-colorblind');
    expect(screen.getByText('Tema cambiado a Light Colorblind')).toBeDefined();
  });
});
