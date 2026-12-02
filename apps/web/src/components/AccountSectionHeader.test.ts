import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { createElement, type ComponentProps } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ArchiveIcon } from '@phosphor-icons/react/dist/csr/Archive';
import { DotsSixIcon } from '@phosphor-icons/react/dist/csr/DotsSix';
import { LightningIcon } from '@phosphor-icons/react/dist/csr/Lightning';
import { LockKeyOpenIcon } from '@phosphor-icons/react/dist/csr/LockKeyOpen';
import { SkullIcon } from '@phosphor-icons/react/dist/csr/Skull';
import { SquaresFourIcon } from '@phosphor-icons/react/dist/csr/SquaresFour';
import { SwordIcon } from '@phosphor-icons/react/dist/csr/Sword';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import type { AccountSectionHeaderProps } from './AccountSectionHeader';

const source = readFileSync(fileURLToPath(new URL('./AccountSectionHeader.tsx', import.meta.url)), 'utf8');
const css = readFileSync(fileURLToPath(new URL('./AccountSectionHeader.module.css', import.meta.url)), 'utf8');
// The app keeps JSX for Next.js. Transpile this isolated presentational component
// for real server-render assertions without changing the app or test compiler.
const componentExports: Record<string, unknown> = {};
const nodeRequire = createRequire(import.meta.url);
const libraryIcons = { ArchiveIcon, DotsSixIcon, LightningIcon, LockKeyOpenIcon, SkullIcon, SquaresFourIcon, SwordIcon };
function TestImage(props: ComponentProps<'img'>) {
  return createElement('img', props);
}
const styleNames = Object.fromEntries([...source.matchAll(/styles\.(\w+)/g)].map((match) => [match[1], match[1]]));
runInNewContext(ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true },
}).outputText, {
  exports: componentExports,
  require: (request: string) => {
    if (request.endsWith('.module.css')) return styleNames;
    if (request.startsWith('@phosphor-icons/react/')) return libraryIcons;
    if (request === '@/components/ui/MffImage') return TestImage;
    return nodeRequire(request);
  },
});
const AccountSectionHeader = componentExports.AccountSectionHeader as (props: AccountSectionHeaderProps) => React.ReactElement;

const cardProps: AccountSectionHeaderProps = {
  headingId: 'card-summary-heading',
  title: '카드',
  icon: 'cards',
  primary: { label: '관통력', value: '+22%', detail: '카드 22 · 소드 0', testId: 'card-total-pierce' },
  secondary: [
    { label: '물리 공격력', value: '+85.5%', icon: 'physical', testId: 'card-physical-attack' },
    { label: '에너지 공격력', value: '+109.5%', icon: 'energy', testId: 'card-energy-attack' },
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
    { label: '정복 레벨 총합', value: '1,480', icon: 'collections', testId: 'world-boss-conquest-total' },
    { label: '투지', value: '24,650', icon: 'physical', testId: 'world-boss-valor' },
  ],
};

describe('AccountSectionHeader shared focus summary', () => {
  it('uses compact desktop and mobile sizing without removing supporting content', () => {
    expect(css).toContain('min-height: 9rem');
    expect(css).toContain('font-size: clamp(3rem, 4.6cqi, 3.5rem)');
    expect(css).toContain('.primary dd { font-size: 2.625rem; }');
    expect(css).not.toContain('position: absolute');
    expect(source).toContain('primary.detail');
    expect(source).toContain('{action ?');
  });
  it('renders caller-owned labels, values and stable live-stat hooks with semantic headings', () => {
    const html = renderToStaticMarkup(createElement(AccountSectionHeader, cardProps));
    expect(html).toContain('data-testid="account-section-header"');
    expect(html).toContain('data-layout="focus"');
    expect(html).toContain('aria-labelledby="card-summary-heading"');
    expect(html).toContain('<h2 id="card-summary-heading">카드</h2>');
    expect(html).toContain('<dt>관통력</dt>');
    expect(html).toContain('<strong data-testid="card-total-pierce">+22%</strong>');
    expect(html).toContain('<strong data-testid="card-physical-attack">+85.5%</strong>');
    expect(html).toContain('<strong data-testid="card-energy-attack">+109.5%</strong>');
    expect(html).toContain('카드 22 · 소드 0');
    expect(html).toContain('aria-live="polite" aria-atomic="true"');
    expect(html.indexOf('aria-live="polite"')).toBeGreaterThan(html.indexOf('</h2>'));
  });

  it('keeps the original focus layout as the default for existing callers', () => {
    const implicit = renderToStaticMarkup(createElement(AccountSectionHeader, cardProps));
    const explicit = renderToStaticMarkup(createElement(AccountSectionHeader, { ...cardProps, layout: 'focus', headingLevel: 2 }));
    expect(implicit).toBe(explicit);
    expect(implicit).toContain('class="primary"');
    expect(implicit).toContain('class="secondary"');
    expect(implicit).not.toContain('balancedMetric');
    expect(implicit).not.toContain('<h1');
  });

  it('keeps a ratio suffix separate from its exact numeric value and preserves an existing guide action', () => {
    const props: AccountSectionHeaderProps = {
      ...cardProps,
      headingId: 'teamup-heading', title: '팀업', icon: 'team',
      primary: { label: '누적 컬렉션 레벨', value: 40, suffix: '/ 144', testId: 'teamup-total-level' },
      secondary: [
        { label: '팀 컬렉션', value: 8, icon: 'collections' },
        { label: '해금 옵션', value: '39/80', icon: 'unlocked' },
      ],
      action: createElement('button', { type: 'button' }, '팀업 가이드'),
    };
    const html = renderToStaticMarkup(createElement(AccountSectionHeader, props));
    expect(html).toContain('<strong data-testid="teamup-total-level">40</strong>');
    expect(html).toContain('>/ 144</span>');
    expect(html).toContain('<strong>39/80</strong>');
    expect(html).toContain('<button type="button">팀업 가이드</button>');
  });

  it('renders zero-valued metrics without replacing them with defaults or hiding them', () => {
    const html = renderToStaticMarkup(createElement(AccountSectionHeader, {
      ...cardProps,
      icon: 'swords', title: 'X-소드',
      primary: { label: '모든 일반 공격력', value: 0 },
      secondary: [
        { label: '장착', value: '6/6', icon: 'equipped' },
        { label: '속성 마스터리', value: '0/36', icon: 'mastery' },
      ],
    }));
    expect(html).toContain('<strong>0</strong>');
    expect(html).toContain('<strong>0/36</strong>');
    expect(html).not.toContain('<button');
    expect(html).not.toContain('<a ');
  });

  it.each([
    ['cards', 'premium-comic-card-selector'],
    ['swords', 'unknown-sword-selector'],
    ['team', 'team-up-token-selector'],
  ] as const)('renders the in-game selector image for %s with decorative alt text', (icon, asset) => {
    const html = renderToStaticMarkup(createElement(AccountSectionHeader, { ...cardProps, icon }));
    expect(html).toContain(`data-icon="${icon}" aria-hidden="true"><img src="/mff-assets/items/${asset}.webp" alt=""`);
  });

  it('uses decorative duotone icons for secondary metrics', () => {
    const html = renderToStaticMarkup(createElement(AccountSectionHeader, cardProps));
    expect(html.match(/aria-hidden="true"/g)).toHaveLength(3);
    expect(html.match(/focusable="false"/g)).toHaveLength(2);
    expect(source).toContain('weight="duotone"');
    expect(source).not.toContain('<svg');
    expect(source).not.toContain('<path');
  });

  it('stays presentational and does not reintroduce removed actions or ownership summaries', () => {
    expect(source).not.toContain('localStorage');
    expect(source).not.toContain('useEffect');
    expect(source).not.toContain('onReset');
    expect(source).not.toContain('초기화');
    expect(source).not.toContain('기본값');
    expect(source).not.toContain('데이터 원본');
    expect(source).not.toContain('참고 링크');
    expect(source).not.toContain('영웅 보유');
  });

  it('owns its responsive container, theme tokens, scalable typography and reduced-motion support', () => {
    expect(css).toContain('container: account-section-header / inline-size');
    expect(css).toContain('@container account-section-header (max-width: 58rem)');
    expect(css).toContain('@container account-section-header (max-width: 32rem)');
    expect(css).toContain('font-family: var(--mff-font-sans)');
    expect(css).toContain('var(--mff-accent, #08694c)');
    expect(css).toContain('min-width: 0');
    expect(css).toContain('grid-template-columns: minmax(0, 1.12fr) minmax(0, 1fr)');
    expect(css).toMatch(/\.primary strong\s*\{[^}]*white-space:\s*nowrap/);
    expect(css).toContain('overflow-wrap: anywhere');
    expect(css).toContain('prefers-reduced-motion: reduce');
    expect(css).toContain("html[data-mff-motion='reduce']");
    expect(css).not.toMatch(/font-size:[^;]*\dpx/);
    expect(css).not.toContain('gradient');
  });
});

describe('AccountSectionHeader balanced World Boss summary', () => {
  it('renders exactly three equal metric groups in primary then secondary order', () => {
    const html = renderToStaticMarkup(createElement(AccountSectionHeader, worldBossProps));
    const groups = [...html.matchAll(/<div class="balancedMetric"[^>]*>([\s\S]*?)<\/div>/g)].map((match) => match[1]);

    expect(html).toContain('data-layout="balanced"');
    expect(html).toContain('<dl class="balancedMetrics" aria-live="polite" aria-atomic="true">');
    expect(groups).toHaveLength(3);
    expect(groups[0]).toContain('<dt>레이드 레벨</dt><dd><strong data-testid="world-boss-raid-level">999</strong></dd>');
    expect(groups[1]).toContain('<dt>정복 레벨 총합</dt><dd><strong data-testid="world-boss-conquest-total">1,480</strong></dd>');
    expect(groups[2]).toContain('<dt>투지</dt><dd><strong data-testid="world-boss-valor">24,650</strong></dd>');
    expect(html).not.toContain('class="primary"');
    expect(html).not.toContain('class="secondary"');
    expect(html).not.toContain('class="metricIcon"');
  });

  it('uses the requested heading level without making live metric updates repeat the title', () => {
    const html = renderToStaticMarkup(createElement(AccountSectionHeader, worldBossProps));
    expect(html).toContain('aria-labelledby="world-boss-summary-heading"');
    expect(html).toContain('<h1 id="world-boss-summary-heading">World Boss</h1>');
    expect(html).not.toContain('<h2');
    expect(html.indexOf('aria-live="polite"')).toBeGreaterThan(html.indexOf('</h1>'));
    expect(html.match(/aria-live="polite"/g)).toHaveLength(1);

    const secondaryHeading = renderToStaticMarkup(createElement(AccountSectionHeader, { ...worldBossProps, headingLevel: 2 }));
    expect(secondaryHeading).toContain('<h2 id="world-boss-summary-heading">World Boss</h2>');
    expect(secondaryHeading).not.toContain('<h1');
  });

  it('keeps each supporting detail next to its own metric, including both secondary details', () => {
    const html = renderToStaticMarkup(createElement(AccountSectionHeader, {
      ...worldBossProps,
      primary: { ...worldBossProps.primary, detail: '직접 입력한 레이드 레벨' },
      secondary: [
        { ...worldBossProps.secondary[0], detail: '보스 10종 정복 레벨 합산' },
        { ...worldBossProps.secondary[1], detail: '직접 입력한 투지' },
      ],
    }));
    const groups = [...html.matchAll(/<div class="balancedMetric"[^>]*>([\s\S]*?)<\/div>/g)].map((match) => match[1]);
    expect(groups).toHaveLength(3);
    expect(groups[0]).toContain('<dd class="balancedDetail">직접 입력한 레이드 레벨</dd>');
    expect(groups[1]).toContain('<dd class="balancedDetail">보스 10종 정복 레벨 합산</dd>');
    expect(groups[2]).toContain('<dd class="balancedDetail">직접 입력한 투지</dd>');
    expect(html.match(/class="balancedDetail"/g)).toHaveLength(3);
  });

  it('preserves zero, an empty string, and an unset display without inventing metric defaults', () => {
    const html = renderToStaticMarkup(createElement(AccountSectionHeader, {
      ...worldBossProps,
      primary: { ...worldBossProps.primary, value: 0, detail: '' },
      secondary: [
        { ...worldBossProps.secondary[0], value: '', detail: '' },
        { ...worldBossProps.secondary[1], value: '—' },
      ],
    }));
    expect(html.match(/class="balancedMetric"/g)).toHaveLength(3);
    expect(html).toContain('<strong data-testid="world-boss-raid-level">0</strong>');
    expect(html).toContain('<strong data-testid="world-boss-conquest-total"></strong>');
    expect(html).toContain('<strong data-testid="world-boss-valor">—</strong>');
    expect(html).not.toContain('class="balancedDetail"');
    expect(html).not.toContain('>999<');
    expect(html).not.toContain('>1,480<');
    expect(html).not.toContain('>24,650<');
  });

  it('marks only long values for compact typography without truncating their contents', () => {
    const html = renderToStaticMarkup(createElement(AccountSectionHeader, {
      ...worldBossProps,
      primary: { ...worldBossProps.primary, value: '999,999' },
      secondary: [
        { ...worldBossProps.secondary[0], value: '1,000,000' },
        { ...worldBossProps.secondary[1], value: 0 },
      ],
    }));
    expect([...html.matchAll(/class="balancedMetric" data-wide="([^"]+)"/g)].map((match) => match[1])).toEqual(['false', 'true', 'false']);
    expect(html).toContain('<strong data-testid="world-boss-raid-level">999,999</strong>');
    expect(html).toContain('<strong data-testid="world-boss-conquest-total">1,000,000</strong>');
    expect(html).toContain('<strong data-testid="world-boss-valor">0</strong>');
  });

  it('renders the individually imported World Boss icon as a single decorative, unfocusable icon', () => {
    const html = renderToStaticMarkup(createElement(AccountSectionHeader, worldBossProps));
    expect(source).toContain("from '@phosphor-icons/react/dist/csr/Skull'");
    expect(html).toContain('data-icon="worldboss" aria-hidden="true"');
    expect(html.match(/<svg\b/g)).toHaveLength(1);
    expect(html.match(/aria-hidden="true"/g)).toHaveLength(1);
    expect(html.match(/focusable="false"/g)).toHaveLength(1);
  });

  it('preserves a caller-supplied action and leaves the action area absent when unset', () => {
    const html = renderToStaticMarkup(createElement(AccountSectionHeader, {
      ...worldBossProps,
      action: createElement('button', { type: 'button' }, '능력치 편집'),
    }));
    expect(html).toContain('<div class="action"><button type="button">능력치 편집</button></div>');
    expect(html.indexOf('능력치 편집')).toBeLessThan(html.indexOf('class="balancedMetrics"'));
    const withoutAction = renderToStaticMarkup(createElement(AccountSectionHeader, worldBossProps));
    expect(withoutAction).not.toContain('class="action"');
    expect(withoutAction).not.toContain('<button');
  });

  it('shares heading styling while keeping the three metric columns and long-value safeguards responsive', () => {
    expect(css).toContain('.copy :is(h1, h2)');
    expect(css).toMatch(/\.balancedMetrics\s*\{[^}]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/);
    expect(css).toMatch(/\.balancedMetric\s*\{[^}]*min-width:\s*0/);
    expect(css).toMatch(/\.balancedMetric dd\s*\{[^}]*font-variant-numeric:\s*tabular-nums/);
    expect(css).toContain(".balancedMetric[data-wide='true'] dd");
    expect(css).toContain('.balancedMetric dd.balancedDetail');
    expect(css).toContain('.balancedMetric:first-child');
    expect(css).toContain('.balancedMetric:last-child');
  });
});
