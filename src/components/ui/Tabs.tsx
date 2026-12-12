'use client';

import React, { useId, useRef, useState } from 'react';
import styles from './Tabs.module.css';

export interface TabItem {
  value: string;
  label: React.ReactNode;
  content?: React.ReactNode;
  badge?: React.ReactNode;
  disabled?: boolean;
}

export interface TabsProps {
  items: TabItem[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  ariaLabel?: string;
  variant?: 'segmented' | 'underline';
  className?: string;
}

export function Tabs({
  items,
  value,
  defaultValue,
  onValueChange,
  ariaLabel = 'Secciones',
  variant = 'segmented',
  className = '',
}: TabsProps) {
  const baseId = useId();
  const firstEnabled = items.find((item) => !item.disabled)?.value ?? items[0]?.value ?? '';
  const [internalValue, setInternalValue] = useState<string>(defaultValue ?? firstEnabled);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const activeValue = value !== undefined ? value : internalValue;
  const activeItem = items.find((item) => item.value === activeValue);

  const selectTab = (nextValue: string) => {
    if (value === undefined) {
      setInternalValue(nextValue);
    }
    onValueChange?.(nextValue);
  };

  const findNextEnabledIndex = (startIndex: number, direction: 1 | -1): number => {
    const count = items.length;
    for (let offset = 1; offset <= count; offset++) {
      const idx = (startIndex + direction * offset + count) % count;
      if (items[idx] && !items[idx]!.disabled) {
        return idx;
      }
    }
    return startIndex;
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    let targetIndex: number | null = null;

    switch (event.key) {
      case 'ArrowRight':
        targetIndex = findNextEnabledIndex(currentIndex, 1);
        break;
      case 'ArrowLeft':
        targetIndex = findNextEnabledIndex(currentIndex, -1);
        break;
      case 'Home':
        targetIndex = items.findIndex((item) => !item.disabled);
        break;
      case 'End': {
        for (let i = items.length - 1; i >= 0; i--) {
          if (items[i] && !items[i]!.disabled) {
            targetIndex = i;
            break;
          }
        }
        break;
      }
      default:
        return;
    }

    if (targetIndex !== null && targetIndex >= 0 && items[targetIndex]) {
      event.preventDefault();
      const targetItem = items[targetIndex]!;
      selectTab(targetItem.value);
      tabRefs.current[targetIndex]?.focus();
    }
  };

  const listClass =
    variant === 'underline'
      ? `${styles['tabList']} ${styles['tabListUnderline']}`
      : `${styles['tabList']} ${styles['tabListSegmented']}`;

  return (
    <div className={`${styles['tabs']} ${className}`.trim()}>
      <div className={listClass} role="tablist" aria-label={ariaLabel}>
        {items.map((item, index) => {
          const isSelected = item.value === activeValue;
          const tabId = `${baseId}-tab-${item.value}`;
          const panelId = `${baseId}-panel-${item.value}`;
          return (
            <button
              key={item.value}
              ref={(el) => {
                tabRefs.current[index] = el;
              }}
              id={tabId}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-controls={item.content !== undefined ? panelId : undefined}
              tabIndex={isSelected ? 0 : -1}
              disabled={item.disabled}
              className={`${styles['tab']} ${isSelected ? styles['tabActive'] : ''}`.trim()}
              onClick={() => !item.disabled && selectTab(item.value)}
              onKeyDown={(e) => handleKeyDown(e, index)}
            >
              <span className={styles['tabLabel']}>{item.label}</span>
              {item.badge !== undefined && (
                <span className={styles['tabBadge']}>{item.badge}</span>
              )}
            </button>
          );
        })}
      </div>

      {activeItem && activeItem.content !== undefined && (
        <div
          id={`${baseId}-panel-${activeItem.value}`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-${activeItem.value}`}
          tabIndex={0}
          className={styles['tabPanel']}
        >
          {activeItem.content}
        </div>
      )}
    </div>
  );
}

export default Tabs;
