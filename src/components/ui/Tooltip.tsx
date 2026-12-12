'use client';

import React, { useId, useState } from 'react';
import styles from './Tooltip.module.css';

export interface TooltipProps {
  content: React.ReactNode;
  children: React.ReactElement<{ 'aria-describedby'?: string }>;
  placement?: 'top' | 'bottom';
  className?: string;
}

export function Tooltip({
  content,
  children,
  placement = 'top',
  className = '',
}: TooltipProps) {
  const tooltipId = useId();
  const [isOpen, setIsOpen] = useState(false);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLSpanElement>) => {
    if (event.key === 'Escape' && isOpen) {
      setIsOpen(false);
    }
  };

  const existingDescribedBy = children.props['aria-describedby'];
  const combinedDescribedBy = isOpen
    ? [existingDescribedBy, tooltipId].filter(Boolean).join(' ')
    : existingDescribedBy;

  const trigger = React.cloneElement(children, {
    'aria-describedby': combinedDescribedBy,
  });

  return (
    <span
      className={`${styles['root']} ${className}`.trim()}
      onMouseEnter={() => setIsOpen(true)}
      onMouseLeave={() => setIsOpen(false)}
      onFocus={() => setIsOpen(true)}
      onBlur={() => setIsOpen(false)}
      onKeyDown={handleKeyDown}
    >
      {trigger}
      {isOpen && (
        <span
          id={tooltipId}
          role="tooltip"
          className={`${styles['bubble']} ${
            placement === 'bottom' ? styles['bubbleBottom'] : styles['bubbleTop']
          }`.trim()}
        >
          {content}
        </span>
      )}
    </span>
  );
}

export default Tooltip;
