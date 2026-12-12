'use client';

import { useEffect } from 'react';
import {
  consumeDeferredAnalyticsEvent,
  trackEvent,
  type AnalyticsEvent,
} from '@/lib/analytics';

interface DeferredAnalyticsEventProps {
  event: AnalyticsEvent;
}

/**
 * Dispara un evento que quedó pendiente tras un redirect de Server Action
 * (login exitoso, ticket creado). Es idempotente: el flag se consume una sola
 * vez, incluso con el doble montaje de efectos de React StrictMode.
 */
export default function DeferredAnalyticsEvent({
  event,
}: DeferredAnalyticsEventProps) {
  useEffect(() => {
    if (consumeDeferredAnalyticsEvent(event)) {
      trackEvent(event);
    }
  }, [event]);

  return null;
}
