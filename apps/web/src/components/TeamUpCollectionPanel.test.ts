import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { getTeamUpLevelEffect, getTeamUpTheme, teamUpLevelEffects, teamUpOptionDefinitions } from '@mff-data-hub/account';
import { clampTeamUpLevel, createDefaultTeamUpCollections, updateTeamUpCollectionLevel, updateTeamUpOption, updateTeamUpOptionLevel } from '../lib/teamUpEditor';
import type { EditableTeamUpCollection } from '../lib/teamUpEditor';

const source = readFileSync(fileURLToPath(new URL('./TeamUpCollectionPanel.tsx', import.meta.url)), 'utf8');
const css = readFileSync(fileURLToPath(new URL('./TeamUpCollectionPanel.module.css', import.meta.url)), 'utf8');
const positionSource = source.slice(source.indexOf('function runwayPosition('), source.indexOf('function HeroPortrait('));
const positionExports: { runwayPosition?: (value: number) => number } = {};
runInNewContext(ts.transpileModule(`${positionSource}\nexports.runwayPosition = runwayPosition;`, {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText, { exports: positionExports, clampTeamUpLevel, runwayLevels: [0, 6, 9, 12, 15, 18] });
const summarySource = source.slice(source.indexOf('function getTeamUpHeaderSummary('), source.indexOf('function normalizeHeroKey('));
type TeamUpHeaderSummary = {
  collectionCount: number;
  collectionLevel: number;
  maximumCollectionLevel: number;
  unlockedOptions: number;
  maximumOptions: number;
};
const summaryExports: { getTeamUpHeaderSummary?: (collections: EditableTeamUpCollection[]) => TeamUpHeaderSummary } = {};
runInNewContext(ts.transpileModule(`${summarySource}\nexports.getTeamUpHeaderSummary = getTeamUpHeaderSummary;`, {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText, { exports: summaryExports });

describe('TeamUpCollectionPanel runway interaction contract', () => {
  it('places the shared emerald summary header above both columns and preserves the guide action', () => {
    expect(source).toContain("import { AccountSectionHeader } from './AccountSectionHeader'");
    expect(source).toContain('title="팀업"');
    expect(source).toContain('icon="team"');
    expect(source).toContain('aria-labelledby={`${id}-heading`}');
    expect(source.indexOf('<AccountSectionHeader')).toBeLessThan(source.indexOf('<div className={styles.layout}>'));
    expect(source).toContain("label: '누적 컬렉션 레벨', value: headerSummary.collectionLevel");
    expect(source).toContain('suffix: `/ ${headerSummary.maximumCollectionLevel}`');
    expect(source).toContain("{ label: '팀업 컬렉션', value: headerSummary.collectionCount, testId: 'teamup-collection-count' }");
    expect(source).toContain("{ label: '해금 옵션', value: headerSummary.unlockedOptions, suffix: `/ ${headerSummary.maximumOptions}`, testId: 'teamup-unlocked-options' }");
    expect(source).toContain(`action={<button type="button" onClick={() => setDialog('guide')} aria-label="팀업 가이드"`);
    expect(source).not.toContain('styles.topbar');
    expect(css).not.toMatch(/\.topbar|\.titleIcon|\.titleCopy|\.intro\s*\{/);
  });

  it('aggregates live collection and unlocked option levels without counting filled slots', () => {
    const summarize = summaryExports.getTeamUpHeaderSummary!;
    const initial = createDefaultTeamUpCollections();
    const expected = {
      collectionCount: initial.length,
      collectionLevel: initial.reduce((sum, collection) => sum + collection.collectionLevel, 0),
      maximumCollectionLevel: initial.length * 18,
      unlockedOptions: initial.reduce((sum, collection) => sum + collection.optionLevel, 0),
      maximumOptions: initial.length * 10,
    };
    expect(summarize(initial)).toEqual(expected);
    const changedLevel = updateTeamUpCollectionLevel(initial, 0, 18);
    expect(summarize(changedLevel)).toEqual({ ...expected, collectionLevel: expected.collectionLevel + 18 - initial[0].collectionLevel });
    const changedOptions = updateTeamUpOptionLevel(changedLevel, 0, 10);
    const withoutFilledOptions = changedOptions.map((collection) => ({ ...collection, selectedOptions: Array(10).fill(null) }));
    expect(summarize(withoutFilledOptions)).toEqual({
      ...expected,
      collectionLevel: expected.collectionLevel + 18 - initial[0].collectionLevel,
      unlockedOptions: expected.unlockedOptions + 10 - initial[0].optionLevel,
    });
    expect(initial).toEqual(createDefaultTeamUpCollections());
  });

  it('derives denominators from the actual collection count and handles an empty list', () => {
    const summarize = summaryExports.getTeamUpHeaderSummary!;
    const initial = createDefaultTeamUpCollections();
    expect(summarize(initial.slice(0, 3))).toMatchObject({ collectionCount: 3, maximumCollectionLevel: 54, maximumOptions: 30 });
    expect(summarize([])).toEqual({ collectionCount: 0, collectionLevel: 0, maximumCollectionLevel: 0, unlockedOptions: 0, maximumOptions: 0 });
  });

  it('uses the selected eight-row runway and a focused inspector without any ownership display', () => {
    expect(source).toContain('data-testid="account-team-up-page"');
    expect(source).toContain("useState('x-force')");
    expect(source).toContain("{ id: 'runway', label: '마일스톤' }");
    expect(source).toContain("{ id: 'options', label: '옵션 설정' }");
    expect(source).toContain('collections.map((row, originalIndex)');
    expect(source).toContain('className={`${accountPage.panel} ${styles.inspector}`}');
    expect(source).not.toMatch(/coverageRows|averageCoverage|영웅 보유|보유 현황|localStorage/);
    expect(createDefaultTeamUpCollections()).toHaveLength(8);
    expect(css).toContain('grid-template-columns: minmax(0, 1fr) minmax(20rem, 23rem)');
  });

  it('selects rows without changing account values and edits with original persisted indices', () => {
    expect(source).toContain('aria-pressed={selected}');
    expect(source).toContain('onClick={() => selectTeam(row.themeId)}');
    expect(source).toContain('setSelectedThemeId(themeId)');
    expect(source).toContain('collections.findIndex((collection) => collection.themeId === selectedThemeId)');
    expect(source).toContain('onCollectionLevelChange(collectionIndex, clampTeamUpLevel(value))');
    expect(source).toContain('onOptionLevelChange(collectionIndex, clampTeamUpOptionLevel(value))');
    expect(source).toContain('onOptionChange(collectionIndex, optionIndex, optionId)');
    expect(source).not.toContain('collections.sort(');
  });

  it('colours each collection rail with its team logo accent and falls back to the page accent', () => {
    expect(source).toContain("'x-force': '#0796a8'");
    expect(source).toContain("style={{ '--team-accent': teamUpAccents[row.themeId] } as CSSProperties}");
    expect(css).toMatch(/\.railFill\s*\{[^}]*background:\s*var\(--team-accent, var\(--acc-accent\)\)/);
    expect(css).toMatch(/\.railDots > span\[data-complete='true'\]\s*\{[^}]*background:\s*var\(--team-accent, var\(--acc-accent\)\)/);
  });

  it('uses the actual cumulative bonus table and equal milestone interval interpolation', () => {
    const milestones = teamUpLevelEffects.filter((effect) => effect.pierceIncrease > 0);
    expect(milestones.map((effect) => effect.level)).toEqual([6, 9, 12, 15, 18]);
    expect(milestones.map((effect) => effect.pierce)).toEqual([1, 2, 3, 5, 10]);
    expect(getTeamUpLevelEffect(6)).toMatchObject({ allBasicAttack: 9, pierce: 1 });
    expect(getTeamUpLevelEffect(18)).toMatchObject({ allBasicAttack: 40, pierce: 10 });
    expect(source).toContain('const runwayLevels = [0, ...milestoneEffects.map((effect) => effect.level)]');
    expect(source).toContain('(level - start) / (end - start)');
    expect(source).toContain('getTeamUpLevelEffect(collection?.collectionLevel ?? 0)');
    expect(source).toContain('aria-valuenow={level}');
  });

  it('keeps independent collection and option levels, native inputs, and guarded boundaries', () => {
    expect(source).toContain('disabled={value <= 0}');
    expect(source).toContain('disabled={value >= max}');
    expect(source).toContain('type="number" inputMode="numeric" min={0} max={max} step={1}');
    expect(source).toContain('value={collection.collectionLevel} max={18}');
    expect(source).toContain('value={collection.optionLevel} max={10}');
    const initial = createDefaultTeamUpCollections();
    const selectedIndex = initial.findIndex((collection) => collection.themeId === 'x-force');
    const changed = updateTeamUpCollectionLevel(initial, selectedIndex, 18);
    expect(changed[selectedIndex].optionLevel).toBe(initial[selectedIndex].optionLevel);
    expect(changed.filter((_, index) => index !== selectedIndex)).toEqual(initial.filter((_, index) => index !== selectedIndex));
  });

  it('places real levels at their labeled milestone intervals without creating a completed zero milestone', () => {
    const position = positionExports.runwayPosition!;
    expect([0, 6, 9, 12, 15, 18].map(position)).toEqual([0, 20, 40, 60, 80, 100]);
    expect(position(3)).toBe(10);
    expect(position(7)).toBeCloseTo(26.66666667);
    expect(position(-1)).toBe(0);
    expect(position(99)).toBe(100);
    const positions = Array.from({ length: 19 }, (_, level) => position(level));
    expect(positions.every((value, index) => index === 0 || value > positions[index - 1])).toBe(true);
    // Lv.0 is the rail origin, so it can never be shown as a completed milestone.
    expect(source).toContain('data-complete={milestone > 0 && level >= milestone}');
    expect(source).toContain("'--team-progress': `${runwayPosition(level)}%`");
  });

  it('brings the stacked mobile editor into view and returns to the selected team without changing the URL', () => {
    expect(source).toContain('getBoundingClientRect().width <= 930');
    expect(source).toContain('inspectorRef.current?.focus({ preventScroll: true })');
    expect(source).toContain('onClick={returnToTeams}');
    expect(source).toContain('팀 컬렉션 목록으로 돌아가기');
    expect(source).toContain("window.matchMedia('(prefers-reduced-motion: reduce)').matches");
    expect(source).not.toContain('window.location');
    expect(css).toContain('scroll-margin-top: 140px');
  });

  it('shows every real member in both the team rows and the inspector', () => {
    expect(getTeamUpTheme('x-force')?.targetHeroIds).toHaveLength(10);
    expect(source).toContain('theme?.targetHeroIds.map((heroId, index)');
    expect(source).toContain('rowTheme.targetHeroIds.map((heroId, index)');
    expect(source).not.toContain('targetHeroIds.slice(');
    expect(source).toContain('<h3 id={`${id}-members-label`}>팀업 멤버</h3><span className={accountPage.badge}>{heroes.length}</span>');
    expect(source).toContain('getTeamUpHeroIcon(heroId, theme.targetHeroes[index])');
    expect(source).toContain('src={theme.iconImageUrl}');
  });

  it('retains ten option slots, duplicate prevention, locks, and truthful filled-slot counts', () => {
    expect(source).toContain('Array.from({ length: 10 }');
    expect(source).toContain('const unlocked = slotNumber <= collection.optionLevel');
    expect(source).toContain('selectedOptions={collection.selectedOptions.slice(0, collection.optionLevel)}');
    expect(source).toContain('<TeamUpOptionPicker');
    expect(source).toContain('selectedOptions.slice(0, collection.optionLevel).filter(Boolean).length');
    expect(source).not.toContain('<select');
    expect(source).toContain('개별 옵션의 상세 수치는 합산하지 않습니다');
    expect(teamUpOptionDefinitions).toHaveLength(13);
    const initial = createDefaultTeamUpCollections();
    const unlocked = updateTeamUpOptionLevel(initial, 0, 10);
    const moved = updateTeamUpOption(unlocked, 0, 9, 'energy-attack');
    expect(moved[0].selectedOptions.filter((value) => value === 'energy-attack')).toHaveLength(1);
    expect(moved[0].selectedOptions[9]).toBe('energy-attack');
    const locked = updateTeamUpOptionLevel(moved, 0, 3);
    expect(locked[0].selectedOptions.slice(3)).toEqual(Array(7).fill(null));
  });

  it('provides full keyboard tabs and focus-visible selection controls', () => {
    expect(source).toContain('role="tablist"');
    expect(source).toContain('role="tabpanel"');
    expect(source).toContain('aria-selected={activeTab === tab.id}');
    expect(source).toContain('tabIndex={activeTab === tab.id ? 0 : -1}');
    for (const key of ['ArrowRight', 'ArrowLeft', 'Home', 'End']) expect(source).toContain(`event.key === '${key}'`);
    expect(source).toContain('querySelectorAll<HTMLButtonElement>');
    expect(source).toContain('aria-pressed={selected}');
    expect(css).toContain(':focus-visible');
  });

  it('connects the guide and option-effect actions to native modal dialogs with safe focus restoration', () => {
    for (const kind of ['guide', 'effects']) expect(source).toContain(`setDialog('${kind}')`);
    // Every member is visible in the inspector, so the separate members dialog is gone.
    expect(source).not.toContain("setDialog('members')");
    expect(source).toContain('const dialogRef = useModalDialog();');
    expect(source).toContain('onCancel={onClose}');
    expect(source).toContain('if (!event.currentTarget.open) onClose()');
    expect(source).toContain('aria-labelledby={titleId}');
    expect(css).toContain('calc(100dvh - 40px)');
  });

  it('reflows within narrow containers, scales text preferences, and honors reduced motion', () => {
    expect(css).toContain('container: teamup-runway / inline-size');
    expect(css).toContain('@container teamup-runway (max-width: 930px)');
    expect(css).toContain('@container teamup-runway (max-width: 680px)');
    expect(css).toContain('font-family: var(--mff-font-sans)');
    const sizes = Array.from(css.matchAll(/font-size:\s*([^;]+);/g), (match) => match[1]);
    expect(sizes.length).toBeGreaterThan(20);
    expect(sizes.every((size) => /^\d*\.?\d+rem$/.test(size))).toBe(true);
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
    expect(css).toContain("html[data-mff-motion='reduce']");
    expect(css).not.toContain('linear-gradient');
  });
});
