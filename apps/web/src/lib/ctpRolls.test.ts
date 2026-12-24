import { describe, expect, it } from 'vitest';
import type { CatalogCharacter } from '@mff-data-hub/data';
import { ctpRollSlots, normalizeCtpRolls, summarizeCtpRolls, withCtpGear, withCtpRoll, type CtpRolls } from './ctpRolls';
import { normalizeMyBuild } from './myCharacterBuild';
import { withCharacterCtp } from './pvpCtp';

const rage: CtpRolls = [{ id: 'proc-rage', value: 0.9 }];
const mightyRage: CtpRolls = [...rage, { id: 'reforge-rage', value: 200 }];
const oneHit: CtpRolls = [{ id: 'crit-damage', value: 29.08 }, { id: 'immune-stun' }, { id: 'one-hit', value: 160 }];

describe('CTP option numbers', () => {
  it('sums up each Obelisk option in its own unit', () => {
    expect(summarizeCtpRolls({ ctp: 'Ultimate Obelisk (One-Hit Damage)', ctpRolls: oneHit })).toMatchObject({ main: '160%', sub: '치피 29.1 · 기절' });
    expect(summarizeCtpRolls({ ctp: 'Ultimate Obelisk (Invincible)', ctpRolls: [null, null, { id: 'invincible', value: 5, extra: 40 }] }))
      .toEqual({ main: '5초', sub: '', title: '무적 5초 (HP 40%)' });
    expect(summarizeCtpRolls({ ctp: 'Ultimate Obelisk (Damage)', ctpRolls: [{ id: 'immune-guard-break' }, null, { id: 'crit-scaling', value: 0.8 }] }))
      .toMatchObject({ main: '0.8%', basis: '치확', sub: '가브' });
  });

  it.each([
    ['Rage', 'proc-rage', ['reforge-attack', 'reforge-rage']],
    ['Competition', 'proc-competition', ['reforge-attack', 'reforge-competition']],
    ['Insight', 'proc-insight', ['reforge-insight-boss', 'reforge-insight-pierce']],
    ['Liberation', 'proc-liberation', ['reforge-liberation-damage', 'reforge-liberation-guard']],
    ['Conquest', 'proc-conquest', ['reforge-attack', 'reforge-conquest']],
    ['Greed', 'proc-greed', ['reforge-attack', 'reforge-greed']],
    ['Judgement', 'proc-judgement', ['reforge-attack', 'reforge-judgement']],
    ['Energy', 'proc-energy', ['reforge-attack', 'reforge-energy']],
    ['Destruction', 'proc-destruction', ['reforge-attack', 'reforge-destruction']],
    ['Authority', 'proc-authority', ['reforge-attack', 'reforge-authority']],
    ['Ascent', 'proc-ascent', ['reforge-ascent-boss', 'reforge-ascent-ignore']],
    ['Regeneration', 'proc-regeneration', ['reforge-attack', 'reforge-foresight']],
    ['Refinement', 'proc-refinement', ['reforge-attack', 'reforge-refinement']],
    ['Transcendence', 'proc-transcendence', ['reforge-foresight', 'reforge-energy']],
    ['Patience', 'proc-patience', ['reforge-attack', 'reforge-patience']],
  ])('keeps only the proc and one reforge option on %s', (ctp, proc, reforge) => {
    expect(ctpRollSlots(ctp)).toEqual([[proc]]);
    expect(ctpRollSlots(`Mighty ${ctp}`)).toEqual([[proc], reforge]);
    expect(ctpRollSlots(`Brilliant ${ctp}`)).toEqual([[proc], reforge]);
  });

  it('leads a CTP with its proc at every grade and adds the reforge option', () => {
    expect(summarizeCtpRolls({ ctp: 'Rage' })).toEqual({ main: undefined, sub: '', title: '' });
    expect(summarizeCtpRolls({ ctp: 'Brilliant Authority', ctpRolls: [{ id: 'proc-authority', value: 6 }, { id: 'reforge-authority', value: 60 }] }))
      .toEqual({ main: '6초', sub: '강철 60%', title: '무적 6초\n강철 · 받는 피해 감소 60%' });
    expect(summarizeCtpRolls({ ctp: 'Brilliant Energy', ctpRolls: [{ id: 'proc-energy', value: 240 }, { id: 'reforge-energy', value: 10 }] })).toMatchObject({ main: '240%', sub: '압도 10%' });
    expect(summarizeCtpRolls({ ctp: 'Mighty Refinement', ctpRolls: [{ id: 'proc-refinement', value: 6 }, { id: 'reforge-refinement', value: 15 }] })).toMatchObject({ main: '6회', sub: '활력 15%' });
    expect(summarizeCtpRolls({ ctp: 'Brilliant Patience', ctpRolls: [{ id: 'proc-patience', value: 6 }, { id: 'reforge-patience', value: 10 }] })).toMatchObject({ main: '6초', sub: '방호 10회' });
    expect(summarizeCtpRolls({ ctp: 'Brilliant Ascent', ctpRolls: [{ id: 'proc-ascent', value: 30 }, { id: 'reforge-ascent-ignore', value: 25 }] })).toMatchObject({ main: '30%', sub: '무시 25%' });
    expect(summarizeCtpRolls({ ctp: 'Rage', ctpRolls: rage })).toMatchObject({ main: '0.9%', sub: '' });
    expect(summarizeCtpRolls({ ctp: 'Mighty Rage', ctpRolls: mightyRage })).toMatchObject({ main: '0.9%', sub: '격노 200%' });
    expect(summarizeCtpRolls({ ctp: 'Brilliant Competition', ctpRolls: [{ id: 'proc-competition', value: 160 }, { id: 'reforge-attack', value: 20 }] })).toMatchObject({ main: '160%', sub: '모공 20%' });
    expect(summarizeCtpRolls({ ctp: 'Mighty Liberation', ctpRolls: [{ id: 'proc-liberation', value: 20 }, { id: 'reforge-liberation-damage', value: 17 }] })).toMatchObject({ main: '20%', sub: '피증 17%' });
    expect(summarizeCtpRolls({ ctp: 'Mighty Liberation', ctpRolls: [{ id: 'proc-liberation', value: 20 }, { id: 'reforge-liberation-guard', value: 10 }] })).toMatchObject({ main: '20%', sub: '피감 10%' });
    expect(summarizeCtpRolls({ ctp: 'Mighty Insight', ctpRolls: [{ id: 'proc-insight', value: 20 }, { id: 'reforge-insight-boss', value: 15 }] })).toMatchObject({ main: '20%', sub: '피증 15%' });
    expect(summarizeCtpRolls({ ctp: 'Mighty Insight', ctpRolls: [{ id: 'proc-insight', value: 20 }, { id: 'reforge-insight-pierce', value: 20 }] })).toMatchObject({ main: '20%', sub: '피감 20%' });
    expect(normalizeCtpRolls('Mighty Rage', [rage[0], { id: 'reforge-rage', value: 200, extra: 40 }])).toEqual(mightyRage);
  });

  it('keeps only saved options that fit the gear', () => {
    expect(normalizeCtpRolls('Insight', mightyRage)).toBeUndefined();
    expect(normalizeCtpRolls('Mighty Destruction', [{ id: 'proc-destruction', value: '31' }, { id: 'nope', value: 1 }])).toEqual([{ id: 'proc-destruction' }, null]);
    expect(normalizeCtpRolls('Destruction', [{ id: 'proc-destruction', value: 5000 }])).toEqual([{ id: 'proc-destruction', value: 999 }]);
    expect(normalizeCtpRolls('미장착', rage)).toBeUndefined();
    expect(normalizeCtpRolls('Rage', 'broken')).toBeUndefined();
  });

  it('carries options through grade changes and drops them with the CTP', () => {
    expect(withCtpGear({ ctp: 'Rage', ctpRolls: rage }, 'Mighty Rage')).toEqual({ ctp: 'Mighty Rage', ctpRolls: [...rage, null] });
    expect(withCtpGear({ ctp: 'Mighty Rage', ctpRolls: mightyRage }, 'Brilliant Rage').ctpRolls).toEqual(mightyRage);
    expect(withCtpGear({ ctp: 'Mighty Rage', ctpRolls: mightyRage }, 'Rage').ctpRolls).toEqual(rage);
    expect(withCtpGear({ ctp: 'Rage', ctpRolls: rage }, 'Insight')).toEqual({ ctp: 'Insight', ctpRolls: undefined });
  });

  it('rolls stats and immunities on Obelisk options 1 and 2 and only the proc on option 3', () => {
    const [first, second, third] = ctpRollSlots('Ultimate Obelisk');
    expect(third).toEqual(['invincible', 'one-hit', 'crit-scaling', 'dodge-scaling']);
    expect(second).toEqual(first);
    expect(first).toEqual(expect.arrayContaining(['immune-stun', 'immune-mind-control', 'recovery', 'hp', 'defense', 'fire-damage', 'mind-resist']));
    expect(first.filter((id) => third.includes(id) || /^(proc|reforge)-/.test(id))).toEqual([]);
    expect(normalizeCtpRolls('Ultimate Obelisk', [{ id: 'one-hit', value: 160 }, { id: 'hp', value: 30 }, { id: 'immune-stun' }])).toEqual([null, { id: 'hp', value: 30 }, null]);
  });

  it('keeps the Obelisk option and its proc in step both ways', () => {
    const invincible = withCtpGear({ ctp: 'Ultimate Obelisk (One-Hit Damage)', ctpRolls: oneHit }, 'Ultimate Obelisk (Invincible)');
    expect(invincible.ctpRolls).toEqual([oneHit[0], oneHit[1], { id: 'invincible' }]);
    expect(withCtpRoll(invincible, 2, { id: 'dodge-scaling', value: 1 }).ctp).toBe('Ultimate Obelisk (Damage)');
    expect(withCtpRoll(invincible, 2, null)).toEqual({ ctp: 'Ultimate Obelisk', ctpRolls: [oneHit[0], oneHit[1], null] });
    expect(withCtpGear({ ctp: 'Rage', ctpRolls: rage }, 'Ultimate Obelisk (Damage)').ctpRolls).toEqual([null, null, { id: 'crit-scaling' }]);
  });

  it('saves with the build and follows a change made on a PvP deck', () => {
    const character = { id: 'ctp-roll-test', name: 'Test', type: 'Speed', side: 'Hero', imageUrl: '/x.webp', tags: [], uniforms: [] } as unknown as CatalogCharacter;
    expect(normalizeMyBuild(character, JSON.parse(JSON.stringify({ ctp: 'Mighty Rage', ctpRolls: mightyRage }))).ctpRolls).toEqual(mightyRage);
    expect(normalizeMyBuild(character, { ctp: 'Rage' })).not.toHaveProperty('ctpRolls');
    const builds = { thor: { ctp: 'Mighty Rage', ctpRolls: mightyRage } };
    expect(withCharacterCtp(builds, 'thor', 'Rage').thor).toEqual({ ctp: 'Rage', ctpRolls: rage });
    expect(withCharacterCtp(builds, 'thor', 'Greed').thor).toEqual({ ctp: 'Greed' });
  });
});
