'use client';

import React, { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react';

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

const getServerSystemTheme = (): 'light' | 'dark' => 'light';

function subscribeSystemTheme(onStoreChange: () => void): () => void {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
        return () => {};
    }
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    mediaQuery.addEventListener('change', onStoreChange);
    return () => mediaQuery.removeEventListener('change', onStoreChange);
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

export function ThemeProvider({
    children,
    initialTheme = 'auto',
}: {
    children: React.ReactNode;
    initialTheme?: Theme;
}) {
    const [theme, setThemeState] = useState<Theme>(initialTheme);
    const systemTheme = useSyncExternalStore(
        subscribeSystemTheme,
        getSystemTheme,
        getServerSystemTheme
    );

    const resolvedTheme: ResolvedTheme = theme === 'auto' ? systemTheme : theme;

    useEffect(() => {
        applyThemeToDom(resolvedTheme);
    }, [resolvedTheme]);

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
