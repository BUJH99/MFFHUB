import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import resolveConfig from 'tailwindcss/resolveConfig';
import { describe, expect, it } from 'vitest';
import { XAxis, YAxis } from 'recharts';
import { DistributionChart } from '../components/analysis/AnalysisCharts';
import { ScoreHistoryPlot } from '../components/analysis/AnalysisRecords';
import { elementTree } from '../test/reactTree';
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

  it('keeps chart text on the shared font and restrained weight without resizing axes', () => {
    const distribution = DistributionChart({ kind: 'bar', data: [{ key: 'T4', label: 'T4', value: 1, ids: ['saved'], color: '#007456' }] });
    const history = ScoreHistoryPlot({ mode: 'ABX', plot: [{ date: '2026-10-17', timestamp: Date.parse('2026-10-17T00:00:00Z'), score: 100 }] });
    const ticks = elementTree([distribution, history]).filter(node => node.type === XAxis || node.type === YAxis).map(node => node.props.tick);
    expect(ticks).toHaveLength(4);
    for (const tick of ticks) expect(tick).toMatchObject({ fontWeight: 600, fontFamily: 'var(--mff-font-sans)' });
    expect(ticks).toEqual(expect.arrayContaining([expect.objectContaining({ fontSize: 11 }), expect.objectContaining({ fontSize: 10 })]));
    for (const axis of [XAxis, YAxis]) {
      const sizes = elementTree([distribution, history]).filter(node => node.type === axis).map(node => (node.props.tick as { fontSize: number }).fontSize);
      expect(sizes).toEqual(axis === XAxis ? [11, 11] : [10, 10]);
    }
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
