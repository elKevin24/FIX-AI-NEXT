'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import styles from './DropdownMenu.module.css';

export interface DropdownMenuItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  onSelect: () => void;
  variant?: 'default' | 'danger';
  disabled?: boolean;
  dividerBefore?: boolean;
}

export interface DropdownMenuProps {
  triggerLabel: React.ReactNode;
  triggerIcon?: React.ReactNode;
  triggerVariant?: 'secondary' | 'outline' | 'ghost';
  items: DropdownMenuItem[];
  align?: 'left' | 'right';
  placement?: 'down' | 'up';
  ariaLabel?: string;
  className?: string;
}

export function DropdownMenu({
  triggerLabel,
  triggerIcon,
  triggerVariant = 'outline',
  items,
  align = 'left',
  placement = 'down',
  ariaLabel,
  className = '',
}: DropdownMenuProps) {
  const menuId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const firstEnabledIndex = items.findIndex((item) => !item.disabled);

  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && itemRefs.current[focusedIndex]) {
      itemRefs.current[focusedIndex]?.focus();
    }
  }, [isOpen, focusedIndex]);

  const findNextEnabled = (start: number, direction: 1 | -1): number => {
    const count = items.length;
    for (let offset = 1; offset <= count; offset++) {
      const idx = (start + direction * offset + count) % count;
      if (items[idx] && !items[idx]!.disabled) {
        return idx;
      }
    }
    return start;
  };

  const openMenu = (initialIndex?: number) => {
    const target = initialIndex !== undefined ? initialIndex : Math.max(0, firstEnabledIndex);
    setFocusedIndex(target);
    setIsOpen(true);
  };

  const closeMenu = (restoreFocus = false) => {
    setIsOpen(false);
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  };

  const handleSelect = (item: DropdownMenuItem) => {
    if (item.disabled) return;
    closeMenu(true);
    item.onSelect();
  };

  const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (isOpen) {
        closeMenu(false);
      } else {
        openMenu();
      }
    } else if (event.key === 'Escape' && isOpen) {
      event.preventDefault();
      closeMenu(true);
    }
  };

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        setFocusedIndex((prev) => findNextEnabled(prev, 1));
        break;
      case 'ArrowUp':
        event.preventDefault();
        setFocusedIndex((prev) => findNextEnabled(prev, -1));
        break;
      case 'Home':
        event.preventDefault();
        if (firstEnabledIndex >= 0) setFocusedIndex(firstEnabledIndex);
        break;
      case 'End': {
        event.preventDefault();
        for (let i = items.length - 1; i >= 0; i--) {
          if (items[i] && !items[i]!.disabled) {
            setFocusedIndex(i);
            break;
          }
        }
        break;
      }
      case 'Escape':
        event.preventDefault();
        closeMenu(true);
        break;
      case 'Tab':
        closeMenu(false);
        break;
    }
  };

  const variantClass =
    triggerVariant === 'secondary'
      ? styles['triggerSecondary']
      : triggerVariant === 'ghost'
        ? styles['triggerGhost']
        : styles['triggerOutline'];

  return (
    <div ref={containerRef} className={`${styles['root']} ${className}`.trim()}>
      <button
        ref={triggerRef}
        type="button"
        className={`${styles['trigger']} ${variantClass}`.trim()}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={isOpen ? menuId : undefined}
        aria-label={ariaLabel}
        onClick={() => (isOpen ? closeMenu(false) : openMenu())}
        onKeyDown={handleTriggerKeyDown}
      >
        {triggerIcon && <span className={styles['triggerIcon']}>{triggerIcon}</span>}
        <span className={styles['triggerLabel']}>{triggerLabel}</span>
        <ChevronDown
          size={15}
          aria-hidden="true"
          className={`${styles['chevron']} ${isOpen ? styles['chevronOpen'] : ''}`.trim()}
        />
      </button>

      {isOpen && (
        <div
          id={menuId}
          role="menu"
          aria-orientation="vertical"
          aria-label={ariaLabel ?? (typeof triggerLabel === 'string' ? triggerLabel : 'Menú de acciones')}
          className={`${styles['menu']} ${
            align === 'right' ? styles['menuRight'] : styles['menuLeft']
          } ${placement === 'up' ? styles['menuUp'] : styles['menuDown']}`.trim()}
          onKeyDown={handleMenuKeyDown}
        >
          {items.map((item, index) => (
            <React.Fragment key={item.id}>
              {item.dividerBefore && <div role="separator" className={styles['divider']} />}
              <button
                ref={(el) => {
                  itemRefs.current[index] = el;
                }}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                tabIndex={focusedIndex === index ? 0 : -1}
                className={`${styles['item']} ${
                  item.variant === 'danger' ? styles['itemDanger'] : ''
                }`.trim()}
                onClick={() => handleSelect(item)}
              >
                {item.icon && <span className={styles['itemIcon']}>{item.icon}</span>}
                <span className={styles['itemLabel']}>{item.label}</span>
              </button>
            </React.Fragment>
          ))}
        </div>
      )}
    </div>
  );
}

export default DropdownMenu;
