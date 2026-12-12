'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';

export type Theme = 'light' | 'light-colorblind' | 'dark' | 'dark-colorblind' | 'auto';
type ResolvedTheme = 'light' | 'light-colorblind' | 'dark' | 'dark-colorblind';

interface ThemeContextType {
    theme: Theme;
    setTheme: (theme: Theme) => void;
    resolvedTheme: ResolvedTheme;
}

const VALID_THEMES: Theme[] = ['light', 'light-colorblind', 'dark', 'dark-colorblind', 'auto'];
const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const getSystemTheme = (): 'light' | 'dark' => {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
        return window.matchMedia('(prefers-color-scheme: dark)').matches
            ? 'dark'
            : 'light';
    }
    return 'light';
};

function readCookieTheme(): Theme | null {
    if (typeof document === 'undefined') return null;
    try {
        const match = document.cookie.match(/(?:^|;\s*)theme=([^;]+)/);
        if (!match?.[1]) return null;
        const decoded = decodeURIComponent(match[1]);
        if (VALID_THEMES.includes(decoded as Theme)) {
            return decoded as Theme;
        }
    } catch {
        // Ignorar errores de acceso a cookies
    }
    return null;
}

function readInitialTheme(): Theme {
    const cookieTheme = readCookieTheme();
    if (cookieTheme) return cookieTheme;

    if (typeof window !== 'undefined') {
        try {
            const savedTheme = localStorage.getItem('theme');
            if (savedTheme && VALID_THEMES.includes(savedTheme as Theme)) {
                return savedTheme as Theme;
            }
        } catch {
            // localStorage no disponible
        }
    }
    return 'auto';
}

function persistThemeCookie(newTheme: Theme) {
    if (typeof document === 'undefined') return;
    document.cookie = `theme=${encodeURIComponent(newTheme)}; Path=/; Max-Age=31536000; SameSite=Lax`;
}

function applyThemeToDom(resolved: ResolvedTheme) {
    if (typeof document === 'undefined') return;
    document.documentElement.setAttribute('data-theme', resolved);
    document.documentElement.style.colorScheme =
        resolved === 'light' || resolved === 'light-colorblind' ? 'light' : 'dark';
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
    const [theme, setThemeState] = useState<Theme>(readInitialTheme);
    const [systemTheme, setSystemTheme] = useState<'light' | 'dark'>(getSystemTheme);

    const resolvedTheme: ResolvedTheme = theme === 'auto' ? systemTheme : theme;

    useEffect(() => {
        applyThemeToDom(resolvedTheme);
    }, [resolvedTheme]);

    useEffect(() => {
        if (theme !== 'auto' || typeof window.matchMedia !== 'function') return;

        const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
        const handleChange = () => {
            setSystemTheme(mediaQuery.matches ? 'dark' : 'light');
        };

        mediaQuery.addEventListener('change', handleChange);
        return () => mediaQuery.removeEventListener('change', handleChange);
    }, [theme]);

    useEffect(() => {
        const handleStorageChange = (e: StorageEvent) => {
            if (e.key === 'theme' && e.newValue && VALID_THEMES.includes(e.newValue as Theme)) {
                setThemeState(e.newValue as Theme);
            }
        };

        window.addEventListener('storage', handleStorageChange);
        return () => window.removeEventListener('storage', handleStorageChange);
    }, []);

    const setTheme = (newTheme: Theme) => {
        setThemeState(newTheme);
        try {
            localStorage.setItem('theme', newTheme);
        } catch {
            // localStorage restringido
        }
        persistThemeCookie(newTheme);
        applyThemeToDom(newTheme === 'auto' ? systemTheme : newTheme);
    };

    return (
        <ThemeContext.Provider value={{ theme, setTheme, resolvedTheme }}>
            {children}
        </ThemeContext.Provider>
    );
}

export function useTheme() {
    const context = useContext(ThemeContext);
    if (context === undefined) {
        throw new Error('useTheme must be used within a ThemeProvider');
    }
    return context;
}
