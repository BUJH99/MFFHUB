import { readFileSync } from 'node:fs';
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { WorldBoss, WorldBossStageRule } from '@mff-data-hub/data';
import { describe, expect, it, vi } from 'vitest';
import { elementTree, textContent } from '../../test/reactTree';
import type { WorldBossStagePick, WorldBossStageTeam } from '../../lib/worldBossTeams';
import { BossButton, stepProgressValue } from '../WorldBossBar';
import { WorldBossStageBoard } from '../WorldBossStageBoard';

const source = readFileSync(new URL('./WorldBossSection.tsx', import.meta.url), 'utf8');
const pickerSource = readFileSync(new URL('../WorldBossTeamPicker.tsx', import.meta.url), 'utf8');
const pickerStyles = readFileSync(new URL('../WorldBossTeamPicker.module.css', import.meta.url), 'utf8');

const rule = (range: string, labels: string[] = []): WorldBossStageRule => ({ range, restrictions: labels.map((label) => ({ label, iconUrl: `/test/${label}.png` })), candidateCount: 0, candidates: [] }) as WorldBossStageRule;
const boss: WorldBoss = {
  id: 'knull', name: 'Knull', mode: 'Legend', portraitUrl: '/test/knull.webp', bannerUrl: '',
  stages: [rule('1-9'), rule('10-14'), rule('15-19'), rule('20-24')],
  unlocks: [{ stage: 10, character: 'Venom', portraitUrl: '/test/venom.webp' }],
} as WorldBoss;
const pick = (name: string): WorldBossStagePick => ({ id: name, characterId: name, characterName: name, characterImageUrl: `/test/${name}.webp`, uniformName: 'Modern' });
const team = (id: string, ...names: string[]): WorldBossStageTeam => ({ id, members: names.map(pick) });
const saved: Record<string, WorldBossStageTeam[]> = {
  '1-9': [team('one', '가', '나', '다'), team('two', '라', '마', '바')],
  '15-19': [team('old', '사', '아')],
};

const renderBoard = (props: Partial<Parameters<typeof WorldBossStageBoard>[0]> = {}) => renderToStaticMarkup(createElement(WorldBossStageBoard, {
  boss, teamsOf: (range) => saved[range] ?? [], openRange: null, onOpenRange: vi.fn(), onEdit: vi.fn(), onSwap: vi.fn(), onRemove: vi.fn(), ...props,
}));
const rowOf = (html: string, range: string) => html.split('<li ').find((row) => row.includes(`data-stage-range="${range}"`))!;

describe('World Boss selector', () => {
  const button = (progress: { currentStage: string; conquestLevel: string }, active = false, onClick = vi.fn()) => BossButton({ boss, active, progress, onClick }) as ReactElement<Record<string, unknown>>;
  const floor = (element: ReactElement) => elementTree(element).find((entry) => entry.props['data-testid'] === 'world-boss-current-stage-knull');

  it.each([
    { currentStage: '27', label: '도전 27층', active: true },
    { currentStage: '0', label: '도전 0층', active: false },
    { currentStage: '', label: '도전 미입력', active: false },
  ])('carries $label and the conquest level on the portrait', ({ currentStage, label, active }) => {
    const element = button({ currentStage, conquestLevel: '42' }, active);
    expect(element.props).toMatchObject({ role: 'radio', 'aria-checked': active, tabIndex: active ? 0 : -1, title: `널 · ${label} · 정복 Lv 42` });
    if (currentStage) expect(textContent(floor(element))).toBe(`${currentStage}층`);
    else expect(floor(element)).toBeUndefined();
    expect(textContent(element)).toContain('Lv42');
  });

  it('shows no visible boss name and leaves out an empty conquest level', () => {
    const onClick = vi.fn();
    const element = button({ currentStage: '18', conquestLevel: '' }, false, onClick);
    expect(textContent(element)).toBe('18층');
    expect(element.props['aria-label']).toBe('널 · 도전 18층');
    (element.props.onClick as () => void)();
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('steps progress inside 0–999, starting from an empty field', () => {
    expect(stepProgressValue('', 1)).toBe('1');
    expect(stepProgressValue('', -1)).toBe('0');
    expect(stepProgressValue('52', -1)).toBe('51');
    expect(stepProgressValue('999', 1)).toBe('999');
  });
});

describe('World Boss stage board', () => {
  it('lists every stage with its lead team and the number of others', () => {
    const html = renderBoard();
    expect(html.match(/data-testid="world-boss-stage-row"/g)).toHaveLength(4);
    expect(html).toContain('조합 <strong>2</strong> / 4구간');
    expect(rowOf(html, '1-9')).toContain('>가<');
    expect(rowOf(html, '1-9')).not.toContain('>라<');
    expect(rowOf(html, '1-9')).toContain('>+1<');
    expect(rowOf(html, '15-19')).not.toContain('>+');
    expect(rowOf(html, '10-14')).toContain('팀 추가');
    expect(html).not.toContain('Knull');
  });

  it('marks the challenged floor and dims what comes before it', () => {
    const html = renderBoard({ challenge: { range: '15-19', floor: 17 } });
    expect(rowOf(html, '15-19')).toContain('도전 17층');
    expect(rowOf(html, '15-19')).toContain('data-current="true"');
    expect(rowOf(html, '10-14')).toContain('data-cleared="true"');
    expect(rowOf(html, '20-24')).not.toContain('data-cleared');
  });

  it('labels unlock portraits and stages without entry conditions', () => {
    const html = renderBoard();
    expect(rowOf(html, '15-19')).toContain('alt="해금 베놈"');
    expect(rowOf(html, '10-14')).not.toContain('alt="해금');
    expect(rowOf(html, '10-14')).toContain('제한 없음');
  });

  it('asks for T4 on every floor of Legend+ and Mythic bosses only', () => {
    expect(renderBoard()).not.toContain('T4 전용');
    for (const mode of ['Legend+', 'Mythic'] as const) {
      const html = renderBoard({ boss: { ...boss, mode } });
      expect(html.match(/alt="T4 전용"/g)).toHaveLength(4);
      expect(html).not.toContain('제한 없음');
    }
  });

  it('opens a stage into its teams, the first one leading', () => {
    const row = rowOf(renderBoard({ openRange: '1-9' }), '1-9');
    expect(row).toContain('aria-expanded="true"');
    expect(row.match(/data-testid="world-boss-character-set"/g)).toHaveLength(2);
    expect(row).toContain('aria-label="대표"');
    expect(row).toContain('aria-label="Team 2 대표팀과 교체"');
    expect(row).not.toContain('aria-label="대표 대표팀과 교체"');
    expect(row).toContain('aria-label="Team 2 1번 라 편집"');
  });

  it('keeps an older two-member team with an empty slot to fill, and nothing to swap', () => {
    const row = rowOf(renderBoard({ openRange: '15-19' }), '15-19');
    expect(row).toContain('aria-label="대표 3번 빈 슬롯 편성"');
    expect(row).not.toContain('대표 이동');
  });

  it('never opens a stage without teams', () => {
    expect(rowOf(renderBoard({ openRange: '10-14' }), '10-14')).not.toContain('world-boss-set-list');
  });
});

describe('World Boss saved data', () => {
  it('uses a versioned team store and migrates legacy individual picks', () => {
    expect(source).toContain("stageTeamsStorageKey = 'mff-data-hub:world-boss-stage-teams:v3'");
    expect(source).toContain("legacyPicksStorageKey = 'mff-data-hub:world-boss-stage-picks:v2'");
    expect(source).toContain('normalizeWorldBossStageTeamStore(parsed)');
    expect(source).toContain('migrateLegacyWorldBossStagePicks(parsed)');
    expect(source).toContain('if (!teamsReady) return;');
    expect(source).toContain('if (!progressReady) return;');
  });

  it('stores current stage and conquest level per boss', () => {
    expect(source).toContain("worldBossProgressStorageKey = 'mff-data-hub:world-boss-progress:v1'");
    expect(source).toContain('...(current[bossId] ?? emptyBossProgress)');
  });

  it('writes edits and undo only into the account they came from', () => {
    expect(source).toContain('owner && isCurrentAccountScope(owner) ? updateWorldBossStageTeamMembers(stored, stageKey, team.id, team.members, members) : stored');
    expect(source).toContain('removed && isCurrentAccountScope(removed.owner)');
    expect(pickerSource).not.toContain('localStorage');
  });

  it('starts a fresh editor for each opened team and leaves scroll locking to the shared dialog', () => {
    expect(source).toContain("key={`${picker.stageKey}:${picker.team?.id ?? 'new'}:${picker.slot ?? ''}`}");
    expect(source).not.toContain('document.body.style.overflow');
    expect(pickerSource).not.toContain('lockScroll: false');
    expect(pickerStyles.match(/overscroll-behavior:\s*contain/g)).toHaveLength(2);
    expect(pickerStyles).toContain('100dvh');
  });
});
