import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import resolveConfig from 'tailwindcss/resolveConfig';
import { describe, expect, it } from 'vitest';
import tailwindConfig from '../../tailwind.config';

const readSource = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');
const globals = readSource('../app/globals.css');
const theme = resolveConfig(tailwindConfig).theme;

describe('shared card-screen typography', () => {
  it('uses the existing Pretendard face and one font stack across html, body and controls', () => {
    expect(globals).toContain("@import './fonts.css'");
    expect(globals).toContain("--mff-font-sans: 'Pretendard', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif");
    expect(globals).toMatch(/html\s*\{\s*font-family:\s*var\(--mff-font-sans\)/);
    expect(globals).toMatch(/body\s*\{[^}]*font-family:\s*var\(--mff-font-sans\)/);
    expect(globals).toMatch(/:where\(button, input, optgroup, select, textarea\)\s*\{\s*font-family:\s*inherit/);
    expect(theme.fontFamily.sans).toEqual(['var(--mff-font-sans)']);
  });

  it('normalizes legacy heavy utilities while preserving the body and medium scale', () => {
    expect(theme.fontWeight).toMatchObject({
      normal: '400',
      medium: '500',
      semibold: '600',
      bold: '600',
      extrabold: '700',
      black: '700',
    });
  });

  it('keeps analysis boards and chart text on the shared font', () => {
    expect(readSource('../components/analysis/AnalysisShell.module.css')).toContain('font-family: var(--mff-font-sans)');
    expect(globals).toContain('svg text,\nsvg tspan,\n.recharts-tooltip-wrapper');
    expect(globals).not.toMatch(/(?:^|\n)\s*svg\s*\{[^}]*font-family/);
  });

  it('shares the stack with account, CTP, PVP and team-up views', () => {
    expect(readSource('../components/AuthButton.module.css')).toMatch(/font-family:\s*var\(--mff-font-sans(?:,[^)]+)?\)/);
    expect(readSource('../components/CtpInventoryPanel.module.css')).toContain('font-family: var(--mff-font-sans)');
    expect(readSource('../components/pvp/PvpWorkspace.module.css')).toContain('font-family: var(--mff-font-sans)');
    expect(readSource('../components/TeamUpCollectionPanel.module.css')).toContain('font-family: var(--mff-font-sans)');
  });

  it('preserves the selected card screen typography and saved large-text option', () => {
    const cardCss = readSource('../components/AccountInsights.module.css');
    const headerCss = readSource('../components/AccountSectionHeader.module.css');
    expect(headerCss).toMatch(/\.identity :is\(h1, h2\)\s*\{[^}]*font-size:\s*1\.875rem;[^}]*font-weight:\s*800;/);
    expect(headerCss).toContain('font-family: var(--mff-font-sans)');
    expect(headerCss).not.toMatch(/font-size:[^;]*\dpx/);
    expect(cardCss).toMatch(/\.cardName\s*\{[^}]*font-size:\s*0\.9375rem;[^}]*font-weight:\s*800;/);
    expect(cardCss).not.toMatch(/font-size:[^;]*\dpx/);
    expect(globals).toContain("html[data-mff-text-scale='large'] {\n  font-size: 17px;");
  });
});
