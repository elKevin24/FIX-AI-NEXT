'use client';

import React, { useState, useRef, useEffect } from 'react';
import { SunMedium, Sun, Contrast, Moon, Eye, ChevronDown, Check } from 'lucide-react';
import { useTheme, type Theme } from '@/contexts/ThemeContext';
import styles from './ThemeSwitcher.module.css';

const themes: { value: Theme; label: string; Icon: React.ComponentType<{ size?: number; 'aria-hidden'?: boolean }> }[] = [
    { value: 'auto', label: 'Auto (Sistema)', Icon: SunMedium },
    { value: 'light', label: 'Light', Icon: Sun },
    { value: 'light-colorblind', label: 'Light Colorblind', Icon: Contrast },
    { value: 'dark', label: 'Dark', Icon: Moon },
    { value: 'dark-colorblind', label: 'Dark Colorblind', Icon: Eye },
];

interface ThemeSwitcherProps {
    placement?: 'up' | 'down';
}

export default function ThemeSwitcher({ placement = 'up' }: ThemeSwitcherProps = {}) {
    const { theme, setTheme } = useTheme();
    const [isOpen, setIsOpen] = useState(false);
    const [focusedIndex, setFocusedIndex] = useState(0);
    const [announcement, setAnnouncement] = useState('');
    const dropdownRef = useRef<HTMLDivElement>(null);
    const mainButtonRef = useRef<HTMLButtonElement>(null);
    const buttonRefs = useRef<(HTMLButtonElement | null)[]>([]);

    const currentTheme = themes.find((t) => t.value === theme) || themes[0];

    // Close dropdown on click outside
    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        }

        if (isOpen) {
            document.addEventListener('mousedown', handleClickOutside);
            return () => document.removeEventListener('mousedown', handleClickOutside);
        }
    }, [isOpen]);

    // Focus management when dropdown opens
    // Removed to avoid sync setState error - logic moved to toggle handler if needed
    // or handled by initial render of dropdown content

    // Auto-focus the focused button
    useEffect(() => {
        if (isOpen && buttonRefs.current[focusedIndex]) {
            buttonRefs.current[focusedIndex]?.focus();
        }
    }, [focusedIndex, isOpen]);

    const handleThemeChange = (newTheme: Theme, returnFocus = true) => {
        const themeLabel = themes.find(t => t.value === newTheme)?.label;
        setTheme(newTheme);
        setAnnouncement(`Tema cambiado a ${themeLabel}`);
        setIsOpen(false);
        if (returnFocus) {
            mainButtonRef.current?.focus();
        }
        
        // Limpiar anuncio después de 3 segundos
        setTimeout(() => setAnnouncement(''), 3000);
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        switch (e.key) {
            case 'ArrowDown':
                e.preventDefault();
                setFocusedIndex((prev) =>
                    prev < themes.length - 1 ? prev + 1 : 0
                );
                break;
            case 'ArrowUp':
                e.preventDefault();
                setFocusedIndex((prev) =>
                    prev > 0 ? prev - 1 : themes.length - 1
                );
                break;
            case 'Enter':
            case ' ':
                e.preventDefault();
                if (themes[focusedIndex]) {
                    handleThemeChange(themes[focusedIndex]!.value);
                }
                break;
            case 'Escape':
                e.preventDefault();
                setIsOpen(false);
                mainButtonRef.current?.focus();
                break;
            case 'Home':
                e.preventDefault();
                setFocusedIndex(0);
                break;
            case 'End':
                e.preventDefault();
                setFocusedIndex(themes.length - 1);
                break;
            case 'Tab':
                setIsOpen(false);
                break;
        }
    };

    const handleMainButtonKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (!isOpen) {
                const currentIndex = themes.findIndex(t => t.value === theme);
                setFocusedIndex(currentIndex >= 0 ? currentIndex : 0);
            }
            setIsOpen(!isOpen);
        } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (!isOpen) {
                const currentIndex = themes.findIndex(t => t.value === theme);
                setFocusedIndex(currentIndex >= 0 ? currentIndex : 0);
            }
            setIsOpen(true);
        } else if (e.key === 'Escape' && isOpen) {
            e.preventDefault();
            setIsOpen(false);
            mainButtonRef.current?.focus();
        }
    };

    return (
        <>
            <div className={styles['themeSwitcher']} ref={dropdownRef}>
                <button
                    ref={mainButtonRef}
                    type="button"
                    className={styles['themeButton']}
                    onClick={() => {
                        if (!isOpen) {
                             const currentIndex = themes.findIndex(t => t.value === theme);
                             setFocusedIndex(currentIndex >= 0 ? currentIndex : 0);
                        }
                        setIsOpen(!isOpen);
                    }}
                    onKeyDown={handleMainButtonKeyDown}
                    aria-label={`Cambiar tema: ${currentTheme?.label ?? 'Auto (Sistema)'}`}
                    aria-haspopup="menu"
                    aria-expanded={isOpen}
                    suppressHydrationWarning
                >
                    <span className={styles['icon']} suppressHydrationWarning>
                        {currentTheme ? <currentTheme.Icon size={16} aria-hidden /> : null}
                    </span>
                    <span className={styles['label']} suppressHydrationWarning>
                        {currentTheme?.label}
                    </span>
                    <ChevronDown
                        size={16}
                        aria-hidden="true"
                        className={`${styles['chevron']} ${isOpen ? styles['chevronOpen'] : ''}`}
                    />
                </button>

                {isOpen && (
                    <div
                        role="menu"
                        aria-orientation="vertical"
                        aria-label="Selección de tema"
                        className={`${styles['dropdown']} ${placement === 'down' ? styles['dropdownDown'] : styles['dropdownUp']}`}
                        onKeyDown={handleKeyDown}
                    >
                        {themes.map((t, index) => (
                            <button
                                type="button"
                                key={t.value}
                                ref={(el) => {
                                    buttonRefs.current[index] = el;
                                }}
                                role="menuitem"
                                tabIndex={focusedIndex === index ? 0 : -1}
                                className={`${styles['themeOption']} ${t.value === theme ? styles['themeOptionActive'] : ''
                                    }`}
                                onClick={() => handleThemeChange(t.value)}
                                aria-current={t.value === theme ? 'true' : undefined}
                            >
                                <span className={styles['optionIcon']}>
                                    <t.Icon size={16} aria-hidden />
                                </span>
                                <span className={styles['optionLabel']}>{t.label}</span>
                                {t.value === theme && (
                                    <Check
                                        size={16}
                                        aria-hidden="true"
                                        className={styles['checkIcon']}
                                    />
                                )}
                            </button>
                        ))}
                    </div>
                )}
            </div>

            {/* Screen reader announcement */}
            <div aria-live="polite" className="sr-only">
                {announcement}
            </div>
        </>
    );
}
