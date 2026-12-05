import path from 'path';
import type { Page } from '@playwright/test';

export const AUTH_DIR = path.join(process.cwd(), 'playwright', '.auth');

export const AUTH_STATES = {
  superAdmin: path.join(AUTH_DIR, 'superadmin.json'),
  t1Admin: path.join(AUTH_DIR, 't1-admin.json'),
  t1Manager: path.join(AUTH_DIR, 't1-manager.json'),
  t1Tech: path.join(AUTH_DIR, 't1-tech.json'),
  t1Viewer: path.join(AUTH_DIR, 't1-viewer.json'),
  t2Admin: path.join(AUTH_DIR, 't2-admin.json'),
} as const;

export const CREDENTIALS = {
  superAdmin: {
    email: process.env['E2E_SUPERADMIN_EMAIL'] || 'adminkev@example.com',
    password: process.env['E2E_SUPERADMIN_PASSWORD'] || 'DevSuperAdmin#2026!',
  },
  t1Admin: {
    email: process.env['E2E_ADMIN_EMAIL'] || 'admin@electrofix.com',
    password: process.env['E2E_ADMIN_PASSWORD'] || 'DevAdmin#2026!',
  },
  t1Manager: {
    email: process.env['E2E_MANAGER_EMAIL'] || 'manager@electrofix.com',
    password: process.env['E2E_MANAGER_PASSWORD'] || 'DevSeed#2026!',
  },
  t1Tech: {
    email: process.env['E2E_TECH_EMAIL'] || 'miguel@electrofix.com',
    password: process.env['E2E_TECH_PASSWORD'] || 'DevSeed#2026!',
  },
  t1Viewer: {
    email: process.env['E2E_VIEWER_EMAIL'] || 'recepcion@electrofix.com',
    password: process.env['E2E_VIEWER_PASSWORD'] || 'DevSeed#2026!',
  },
  t2Admin: {
    email: process.env['E2E_T2_ADMIN_EMAIL'] || 'admin@techrepair.com',
    password: process.env['E2E_T2_ADMIN_PASSWORD'] || 'DevAdmin#2026!',
  },
  t2Inactive: {
    email: 'exemployee@techrepair.com',
    password: process.env['E2E_INACTIVE_PASSWORD'] || 'DevSeed#2026!',
  },
} as const;

export interface RuntimeMonitorResult {
  pageErrors: string[];
  consoleErrors: string[];
  http5xx: string[];
}

export function attachRuntimeMonitors(page: Page): RuntimeMonitorResult {
  const result: RuntimeMonitorResult = {
    pageErrors: [],
    consoleErrors: [],
    http5xx: [],
  };

  page.on('pageerror', (err) => {
    result.pageErrors.push(err.message);
  });

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      // Ignore expected browser 404 resource logs during negative IDOR tests unless 500
      if (!text.includes('status of 404') && !text.includes('status of 403')) {
        result.consoleErrors.push(text);
      }
    }
  });

  page.on('response', (res) => {
    if (res.status() >= 500) {
      result.http5xx.push(`${res.status()} ${res.url()}`);
    }
  });

  return result;
}
