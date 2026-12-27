import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { createElement, type ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { getCtpSelectorIconSrc } from '../lib/ctpInventory';
import type { AccountSectionHeaderProps } from './AccountSectionHeader';
import { ShieldArchiveIcon } from './ui/ShieldArchiveIcon';

const source = readFileSync(fileURLToPath(new URL('./AccountSectionHeader.tsx', import.meta.url)), 'utf8');
const css = readFileSync(fileURLToPath(new URL('./AccountSectionHeader.module.css', import.meta.url)), 'utf8');
// The app keeps JSX for Next.js. Transpile this isolated presentational component
// for real server-render assertions without changing the app or test compiler.
const componentExports: Record<string, unknown> = {};
const nodeRequire = createRequire(import.meta.url);
function TestImage(props: ComponentProps<'img'> & { unoptimized?: boolean }) {
  const imageProps = { ...props };
  delete imageProps.unoptimized;
  return createElement('img', imageProps);
}
const styleNames = Object.fromEntries([...source.matchAll(/styles\.(\w+)/g)].map((match) => [match[1], match[1]]));
runInNewContext(ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true },
}).outputText, {
  exports: componentExports,
  require: (request: string) => {
    if (request.endsWith('.module.css')) return styleNames;
    if (request === '@/components/ui/MffImage') return TestImage;
    if (request === '@/lib/ctpInventory') return { getCtpSelectorIconSrc };
    if (request === '@/components/ui/ShieldArchiveIcon') return { ShieldArchiveIcon };
    return nodeRequire(request);
  },
});
const AccountSectionHeader = componentExports.AccountSectionHeader as (props: AccountSectionHeaderProps) => React.ReactElement;
const render = (props: AccountSectionHeaderProps) => renderToStaticMarkup(createElement(AccountSectionHeader, props));
const metricGroups = (html: string) => [...html.matchAll(/<div class="metric"[^>]*>([\s\S]*?)<\/div>/g)].map((match) => match[0]);

const cardProps: AccountSectionHeaderProps = {
  headingId: 'card-summary-heading',
  title: '카드',
  icon: 'cards',
  primary: { label: '관통력', value: '+22%', detail: '카드 22%', testId: 'card-total-pierce' },
  secondary: [
    { label: '물리 공격력', value: '+85.5%', testId: 'card-physical-attack' },
    { label: '에너지 공격력', value: '+109.5%', testId: 'card-energy-attack' },
  ],
};

const worldBossProps: AccountSectionHeaderProps = {
  headingId: 'world-boss-summary-heading',
  title: 'World Boss',
  icon: 'worldboss',
  layout: 'balanced',
  headingLevel: 1,
  primary: { label: '레이드 레벨', value: '999', testId: 'world-boss-raid-level' },
  secondary: [
    { label: '정복 레벨 총합', value: '1,480', testId: 'world-boss-conquest-total' },
    { label: '투지', value: '24,650', testId: 'world-boss-valor' },
  ],
};

describe('AccountSectionHeader summary card', () => {
  it('renders caller-owned labels, values and stable live-stat hooks with semantic headings', () => {
    const html = render(cardProps);
    expect(html).toContain('data-testid="account-section-header"');
    expect(html).toContain('data-layout="focus"');
    expect(html).toContain('aria-labelledby="card-summary-heading"');
    expect(html).toContain('<h2 id="card-summary-heading">카드</h2>');
    expect(html).toContain('<dt>관통력</dt>');
    expect(html).toContain('<strong data-testid="card-total-pierce">+22%</strong>');
    expect(html).toContain('<strong data-testid="card-physical-attack">+85.5%</strong>');
    expect(html).toContain('<strong data-testid="card-energy-attack">+109.5%</strong>');
    expect(html).toContain('<span class="detail">카드 22%</span>');
    expect(html).toContain('aria-live="polite" aria-atomic="true"');
    expect(html.indexOf('aria-live="polite"')).toBeGreaterThan(html.indexOf('</h2>'));
    expect(html.match(/aria-live="polite"/g)).toHaveLength(1);
  });

  it('lays out one equal column per metric in primary then secondary order', () => {
    const html = render(cardProps);
    expect(html).toContain('style="--metric-count:3"');
    const groups = metricGroups(html);
    expect(groups).toHaveLength(3);
    expect(groups[0]).toContain('관통력');
    expect(groups[1]).toContain('물리 공격력');
    expect(groups[2]).toContain('에너지 공격력');
  });

  it('highlights only the first metric in the default focus layout and keeps balanced metrics equal', () => {
    const implicit = render(cardProps);
    expect(implicit).toBe(render({ ...cardProps, layout: 'focus', headingLevel: 2 }));
    expect(implicit.match(/data-emphasis="true"/g)).toHaveLength(1);
    expect(metricGroups(implicit)[0]).toContain('data-emphasis="true"');
    expect(implicit).not.toContain('<h1');

    const balanced = render(worldBossProps);
    expect(balanced).toContain('data-layout="balanced"');
    expect(balanced).not.toContain('data-emphasis');
    expect(metricGroups(balanced)).toHaveLength(3);
  });

  it('keeps a ratio suffix separate from its exact numeric value and preserves a caller action', () => {
    const html = render({
      ...cardProps,
      headingId: 'teamup-heading', title: '팀업', icon: 'team',
      primary: { label: '누적 컬렉션 레벨', value: 40, suffix: '/ 144', testId: 'teamup-total-level' },
      secondary: [{ label: '팀 컬렉션', value: 8 }, { label: '해금 옵션', value: 39, suffix: '/ 80' }],
      action: createElement('button', { type: 'button', 'aria-label': '팀업 가이드' }, '?'),
    });
    expect(html).toContain('<strong data-testid="teamup-total-level">40</strong><span class="suffix">/ 144</span>');
    expect(html).toContain('<strong>39</strong><span class="suffix">/ 80</span>');
    expect(html).toContain('<div class="action"><button type="button" aria-label="팀업 가이드">?</button></div>');
    expect(html.indexOf('class="action"')).toBeLessThan(html.indexOf('class="metrics"'));
    expect(render(cardProps)).not.toContain('class="action"');
  });

  it('renders zero, empty and unset values without inventing defaults', () => {
    const html = render({
      ...worldBossProps,
      primary: { ...worldBossProps.primary, value: 0, detail: '' },
      secondary: [{ ...worldBossProps.secondary[0], value: '' }, { ...worldBossProps.secondary[1], value: '—' }],
    });
    expect(html).toContain('<strong data-testid="world-boss-raid-level">0</strong>');
    expect(html).toContain('<strong data-testid="world-boss-conquest-total"></strong>');
    expect(html).toContain('<strong data-testid="world-boss-valor">—</strong>');
    expect(html).not.toContain('class="detail"');
    expect(html).not.toContain('class="suffix"');
  });

  it.each([
    ['cards', '/mff-assets/items/premium-comic-card-selector.webp'],
    ['swords', '/mff-assets/items/unknown-sword-selector.webp'],
    ['team', '/mff-assets/items/team-up-token-selector.webp'],
    ['ctp', '/mff-assets/sheets/ctp/ctp-selector-brilliant.png'],
    ['artifact', '/mff-assets/items/artifact-selector.png'],
    ['emblem', '/mff-assets/items/emblem-icon.png'],
  ] as const)('renders the in-game selector image for %s as decoration', (icon, src) => {
    const html = render({ ...cardProps, icon });
    expect(html).toContain(`data-icon="${icon}" aria-hidden="true"><img src="${src}" alt=""`);
  });

  it('shows an optional metric image before its label without exposing it to assistive tech', () => {
    const html = render({ ...cardProps, secondary: [{ label: '찬란한', value: 3, iconSrc: '/grade.png', testId: 'grade' }] });
    expect(html).toContain('<dt><img src="/grade.png" alt="" width="18" height="18"/>찬란한</dt>');
    expect(render(cardProps)).not.toContain('<dt><img');
  });

  it('renders the World Boss icon as a single decorative, unfocusable icon', () => {
    const html = render(worldBossProps);
    expect(source).toMatch(/import \{[^}]*\bSkull\b[^}]*\} from 'lucide-react'/);
    expect(html).toContain('<h1 id="world-boss-summary-heading">World Boss</h1>');
    expect(html).toContain('data-icon="worldboss" aria-hidden="true"');
    expect(html.match(/<svg\b/g)).toHaveLength(1);
    expect(html.match(/aria-hidden="true"/g)).toHaveLength(1);
    expect(html.match(/focusable="false"/g)).toHaveLength(1);
    expect(html).not.toContain('<img');
  });

  it('stays presentational and does not reintroduce removed actions or ownership summaries', () => {
    expect(source).not.toContain('localStorage');
    expect(source).not.toContain('useEffect');
    expect(source).not.toContain('onReset');
    expect(source).not.toContain('초기화');
    expect(source).not.toContain('기본값');
    expect(source).not.toContain('데이터 원본');
    expect(source).not.toContain('영웅 보유');
  });

  it('owns its responsive container, theme tokens and scalable typography', () => {
    expect(css).toContain('container: account-section-header / inline-size');
    expect(css).toContain('@container account-section-header (max-width: 40rem)');
    expect(css).toContain('@container account-section-header (max-width: 26rem)');
    expect(css).toContain('font-family: var(--mff-font-sans)');
    expect(css).toContain('var(--mff-accent, #08694c)');
    expect(css).toMatch(/\.identity :is\(h1, h2\)\s*\{[^}]*font-size:\s*1\.875rem;[^}]*font-weight:\s*800/);
    expect(css).toMatch(/\.metrics\s*\{[^}]*grid-template-columns:\s*repeat\(var\(--metric-count, 3\), minmax\(0, 1fr\)\)/);
    expect(css).toMatch(/\.metric\s*\{[^}]*min-width:\s*0/);
    expect(css).toMatch(/\.metric strong\s*\{[^}]*white-space:\s*nowrap/);
    expect(css).toMatch(/\.metric strong\s*\{[^}]*font-variant-numeric:\s*tabular-nums/);
    expect(css).toContain('overflow-wrap: anywhere');
    expect(css).not.toMatch(/font-size:[^;]*\dpx/);
    expect(css).not.toContain('gradient');
    expect(css).not.toContain('position: absolute');
  });
});
