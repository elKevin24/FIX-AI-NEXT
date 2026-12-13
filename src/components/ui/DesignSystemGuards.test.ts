/* eslint-disable security/detect-non-literal-fs-filename -- test de auditoria estatica del sistema de diseno sobre el arbol src/. */
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const SRC = join(__dirname, '..', '..', '..', 'src');
const GLOBALS = join(SRC, 'app', 'globals.css');

const HEX_ALLOWLIST_SUBSTRINGS = [
  'src/emails/',
  'src/components/pdf/',
  'src/app/api/',
  'Ticket80mm.tsx',
  'PrintHalfLetterClient.tsx',
  'TicketActions.tsx',
  'ServiceTemplateForm.tsx',
  'src/app/(app)/layout.tsx',
  'src/app/(marketing)/layout.tsx',
];

function collectFiles(dir: string, predicate: (name: string) => boolean): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectFiles(full, predicate));
    } else if (predicate(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

function extractThemeBlock(source: string, selectorRegex: RegExp): string {
  const match = selectorRegex.exec(source);
  if (!match || match.index === undefined) return '';
  const openBrace = source.indexOf('{', match.index);
  if (openBrace === -1) return '';
  let depth = 0;
  for (let i = openBrace; i < source.length; i++) {
    const ch = source[i];
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        return source.slice(openBrace + 1, i);
      }
    }
  }
  return '';
}

describe('Design System Regression Guards', () => {
  it('defines all chart tokens across all 4 themes (light, light-colorblind, dark, dark-colorblind)', () => {
    const globals = readFileSync(GLOBALS, 'utf8');
    const requiredSeriesTokens = [
      '--color-chart-1',
      '--color-chart-2',
      '--color-chart-3',
      '--color-chart-4',
      '--color-chart-5',
      '--color-chart-6',
      '--color-chart-neutral',
    ];
    const requiredChromeTokens = [
      '--color-chart-grid',
      '--color-chart-axis',
      '--color-chart-tooltip-bg',
      '--color-chart-tooltip-border',
      '--color-chart-tooltip-text',
    ];

    const rootBlock = extractThemeBlock(globals, /:root\s*\{/);
    const lightColorblindBlock = extractThemeBlock(globals, /\[data-theme="light-colorblind"\]\s*\{/);
    const darkBlock = extractThemeBlock(globals, /\[data-theme="dark"\]\s*\{/);
    const darkColorblindBlock = extractThemeBlock(globals, /\[data-theme="dark-colorblind"\]\s*\{/);

    for (const token of requiredChromeTokens) {
      expect(rootBlock, `Missing ${token} in :root`).toContain(`${token}:`);
    }

    const themeBlocks: Array<{ name: string; content: string }> = [
      { name: ':root (light)', content: rootBlock },
      { name: '[data-theme="light-colorblind"]', content: lightColorblindBlock },
      { name: '[data-theme="dark"]', content: darkBlock },
      { name: '[data-theme="dark-colorblind"]', content: darkColorblindBlock },
    ];

    for (const block of themeBlocks) {
      expect(block.content.length, `Theme block ${block.name} should exist`).toBeGreaterThan(100);
      for (const token of requiredSeriesTokens) {
        expect(
          block.content,
          `Missing ${token} in ${block.name}`
        ).toContain(`${token}:`);
      }
    }

    for (const semanticToken of [
      '--color-bg-primary',
      '--color-text-primary',
      '--color-success-600',
      '--color-warning-500',
      '--color-error-600',
      '--color-info-600',
    ]) {
      expect(
        lightColorblindBlock,
        `Missing ${semanticToken} in [data-theme="light-colorblind"]`
      ).toContain(`${semanticToken}:`);
    }
  });

  it('prevents hardcoded hex colors in UI TSX components outside the explicit print/email/preset allowlist', () => {
    const tsxFiles = collectFiles(
      SRC,
      (name) => name.endsWith('.tsx') && !name.endsWith('.test.tsx') && !name.endsWith('.spec.tsx')
    );
    const violations: string[] = [];
    const hexPattern = /#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})\b/g;

    for (const file of tsxFiles) {
      const normalizedPath = file.replace(/\\/g, '/');
      if (HEX_ALLOWLIST_SUBSTRINGS.some((allowed) => normalizedPath.includes(allowed))) {
        continue;
      }

      const content = readFileSync(file, 'utf8');
      const lines = content.split('\n');
      lines.forEach((line, idx) => {
        const trimmed = line.trim();
        if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) {
          return;
        }
        let match: RegExpExecArray | null;
        hexPattern.lastIndex = 0;
        while ((match = hexPattern.exec(line)) !== null) {
          const relative = normalizedPath.slice(normalizedPath.indexOf('src/'));
          violations.push(`${relative}:${idx + 1} (${match[0]})`);
        }
      });
    }

    expect(
      violations,
      `Hardcoded hex colors found in UI TSX files. Use CSS custom properties from globals.css instead:\n  ${violations.join('\n  ')}`
    ).toEqual([]);
  });

  it('keeps dark-colorblind selector parity in every CSS module that overrides [data-theme="dark"]', () => {
    const cssModules = collectFiles(SRC, (name) => name.endsWith('.module.css'));
    const missingParity: string[] = [];

    for (const file of cssModules) {
      const content = readFileSync(file, 'utf8');
      const hasDark = content.includes('[data-theme="dark"]');
      const hasDarkColorblind = content.includes('[data-theme="dark-colorblind"]');
      if (hasDark && !hasDarkColorblind) {
        const normalizedPath = file.replace(/\\/g, '/');
        missingParity.push(normalizedPath.slice(normalizedPath.indexOf('src/')));
      }
    }

    expect(
      missingParity,
      `CSS modules with [data-theme="dark"] overrides missing [data-theme="dark-colorblind"] parity:\n  ${missingParity.join('\n  ')}`
    ).toEqual([]);
  });
});
