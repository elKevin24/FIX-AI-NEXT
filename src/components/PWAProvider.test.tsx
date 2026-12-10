import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { PWAProvider } from './PWAProvider';

vi.mock('@serwist/turbopack/react', () => ({
  SerwistProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

describe('PWAProvider', () => {
  let controllerChangeListeners: Array<() => void> = [];
  const reloadSpy = vi.fn();
  const originalServiceWorker = Object.getOwnPropertyDescriptor(navigator, 'serviceWorker');
  const originalLocation = window.location;

  function setupServiceWorkerMock(initialController: ServiceWorker | null) {
    controllerChangeListeners = [];
    const mockSw = {
      controller: initialController,
      addEventListener: vi.fn((event: string, cb: () => void) => {
        if (event === 'controllerchange') {
          controllerChangeListeners.push(cb);
        }
      }),
      removeEventListener: vi.fn((event: string, cb: () => void) => {
        if (event === 'controllerchange') {
          controllerChangeListeners = controllerChangeListeners.filter((fn) => fn !== cb);
        }
      }),
      getRegistration: vi.fn().mockResolvedValue(undefined),
    };

    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      writable: true,
      value: mockSw,
    });

    return mockSw;
  }

  beforeEach(() => {
    vi.stubEnv('NODE_ENV', 'test');
    reloadSpy.mockReset();
    Object.defineProperty(window, 'location', {
      configurable: true,
      writable: true,
      value: { ...originalLocation, reload: reloadSpy },
    });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    if (originalServiceWorker) {
      Object.defineProperty(navigator, 'serviceWorker', originalServiceWorker);
    }
    Object.defineProperty(window, 'location', {
      configurable: true,
      writable: true,
      value: originalLocation,
    });
  });

  it('does not reload on first-time service worker claim when controller starts as null, and reloads only on subsequent update', () => {
    setupServiceWorkerMock(null);

    render(
      <PWAProvider>
        <div>App Content</div>
      </PWAProvider>
    );

    expect(screen.getByText('App Content')).toBeDefined();
    expect(controllerChangeListeners).toHaveLength(1);

    // First controllerchange from Serwist clientsClaim on initial visit
    controllerChangeListeners[0]!();
    expect(reloadSpy).not.toHaveBeenCalled();

    // Subsequent controllerchange represents a real SW update
    controllerChangeListeners[0]!();
    expect(reloadSpy).toHaveBeenCalledTimes(1);

    // Refreshing guard prevents duplicate reloads
    controllerChangeListeners[0]!();
    expect(reloadSpy).toHaveBeenCalledTimes(1);
  });

  it('reloads once on controllerchange when a previous controller already existed', () => {
    setupServiceWorkerMock({ state: 'activated' } as ServiceWorker);

    render(
      <PWAProvider>
        <div>App Content</div>
      </PWAProvider>
    );

    expect(controllerChangeListeners).toHaveLength(1);

    controllerChangeListeners[0]!();
    expect(reloadSpy).toHaveBeenCalledTimes(1);

    controllerChangeListeners[0]!();
    expect(reloadSpy).toHaveBeenCalledTimes(1);
  });
});
