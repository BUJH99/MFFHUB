import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { emptyZombieStore, noZombieConditions, setZombieTeam, zombieStageConditions, zombieTeamSlots, type ZombieConditions } from '../../lib/zombieSurvival';
import { ZombieConditionsCard } from '../zombie/ZombieConditionsCard';
import { ZombieHero } from '../zombie/ZombieHero';
import { ZombieStageBar } from '../zombie/ZombieStageBar';
import { ZombieStageTeam } from '../zombie/ZombieStageTeam';

const conditions: ZombieConditions = { ...noZombieConditions, lockedSkills: [1, 4], hazard: '폭탄', hazardFrom: 6, bans: [{ id: 'app-hela', catalogId: 'hela', name: '헬라', kind: 'custom-banned', note: '' }], bansFrom: 8 };
const store = [7, 8].reduce((current, stage) => setZombieTeam(current, stage, [{ id: 'app-hela', catalogId: 'hela', name: '헬라', portraitUrl: '/hela.webp' }]), emptyZombieStore());
const at = (stage: number) => zombieStageConditions(conditions, stage);
const team = (stage: number, cleared = false) => renderToStaticMarkup(createElement(ZombieStageTeam, {
  stage, slots: zombieTeamSlots(store, stage), restrictedIds: at(stage).restrictedIds, cleared, disabled: false, copyFrom: 8, onOpen: vi.fn(), onSwap: vi.fn(), onCopy: vi.fn(), onClear: vi.fn(), onCleared: vi.fn(),
}));

describe('zombie survival screen', () => {
  it('shows how far this week and last week got', () => {
    const html = renderToStaticMarkup(createElement(ZombieHero, { cleared: 7, previous: 0, remaining: '6일 21시간' }));
    expect(html).toContain('>7</strong>');
    expect(html).toContain('/ 10단계');
    expect(html).toContain('>—</strong>');
    expect(html).toContain('6일 21시간');
  });

  it('fills every stage up to the cleared one and marks where rules start', () => {
    const html = renderToStaticMarkup(createElement(ZombieStageBar, { stage: 8, cleared: 7, conditionsAt: at, onSelect: vi.fn() }));
    expect(html.match(/role="radio"/g)).toHaveLength(10);
    expect(html.match(/aria-checked="true"/g)).toHaveLength(1);
    expect(html.match(/data-cleared/g)).toHaveLength(7);
    expect(html).toContain('aria-label="5단계 · 클리어 · 방어력·생명력 +1,920%"');
    expect(html).toContain('aria-label="8단계 · 방어력·생명력 +6,190% · 위험 요소 폭탄 · 금지 영웅 1"');
  });

  it('says a week without conditions is unfilled instead of free of rules', () => {
    const card = (value?: ZombieConditions) => renderToStaticMarkup(createElement(ZombieConditionsCard, { conditions: value, disabled: false, onChange: vi.fn(), onEditBans: vi.fn() }));
    expect(card()).toContain('미입력');
    expect(card(conditions)).not.toContain('미입력');
    expect(card(conditions).match(/aria-pressed="true"/g)).toHaveLength(2);
  });

  it('shows the stage boosts, slot roles and a hero the stage bans', () => {
    expect(team(10)).toContain('+10,940%');
    expect(team(8)).toContain('8단계 출전 1 · 헬라 편집 · 제한 캐릭터');
    expect(team(7)).toContain('7단계 출전 1 · 헬라 편집"');
    expect(team(9)).toContain('9단계 예비 3 · 빈 슬롯 편성');
    expect(team(9, true)).toContain('클리어됨');
  });
});
