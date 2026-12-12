import { describe, expect, it } from 'vitest';
import { parseSkill } from './effectParse';
import { teamEffectGroups } from './worldBossTeamEffects';

const summary = (skills: ReturnType<typeof parseSkill>[]) =>
  teamEffectGroups(skills).map((group) => [group.target.label, group.trigger?.when ?? null, group.effects.map((effect) => [effect.key, effect.v])]);

describe('teamEffectGroups', () => {
  it('keeps only what teammates receive (마일즈 모랄레스 Ancient Curse leader)', () => {
    const leader = parseSkill('True Courage | Target: All Allies for the first effect, Self for the second effect | Cooldown 0s | Increases All Speeds by 6%. | Increases all Basic Attacks by 70%');
    expect(summary([leader])).toEqual([['전체 팀원', null, [['allSpd', 6]]]]);
  });

  it('adds the same team effect from several members and keeps receivers apart', () => {
    const a = parseSkill('A | Target: All Allies | Cooldown 0s | Increases All Speeds by 6%.');
    const b = parseSkill('B | Target: All Allies | Cooldown 0s | Increases All Speeds by 4%.');
    const self = parseSkill('C | Target: Self | Cooldown 0s | Increases all Basic Attacks by 70%');
    expect(summary([a, b, self])).toEqual([['전체 팀원', null, [['allSpd', 10]]]]);
  });
});
