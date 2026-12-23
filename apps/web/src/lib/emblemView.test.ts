import { emblemById, emblemCatalog } from '@mff-data-hub/data';
import { art } from './effectParse';
import { describe, expect, it } from 'vitest';
import {
  emblemContentLabels, emblemDedicatedContent, emblemEffectIconHtml, emblemEffectTotals, emblemFx, emblemFxCounts, emblemShortBuff,
  formatEmblemPercent, inEmblemFx, inEmblemScope, sortEmblems,
} from './emblemView';

describe('emblem view helpers', () => {
  it('shortens effect names the way the list shows them', () => {
    expect(emblemShortBuff('외계인 대상 기본 피해량 증가')).toBe('외계인 피해');
    expect(emblemShortBuff('슈퍼 빌런에게 받는 기본 피해량 감소')).toBe('슈퍼 빌런 받는 피해↓');
    expect(emblemShortBuff('기계 능력 대상에게 받는 기본 피해량 감소')).toBe('기계 능력 받는 피해↓');
    expect(emblemShortBuff('냉기 피해량')).toBe('냉기 피해');
    expect(formatEmblemPercent(12.4)).toBe('12.4%');
    expect(formatEmblemPercent(21)).toBe('21%');
  });

  it('uses in-game effect wording and covers every effect filter with data', () => {
    const buffs = new Set(emblemCatalog.map(emblem => emblem.buffKo));
    for (const name of ['천성 공격력', '모든 일반 공격력', '모든 일반 방어력', '전기 피해량', '생명력']) expect(buffs).toContain(name);
    for (const old of ['본능 공격력', '모든 기본 공격력', '전격 피해량', '최대 생명력']) expect(buffs).not.toContain(old);
    expect(emblemFx('Instinct Attack')).toBe('instinct');
    expect(emblemFx('Decreases Basic Damage Received from Villains')).toBe('dmgRed');
    expect(emblemFx('Basic Damage Dealt to Aliens')).toBe('dmg');
    expect(Object.values(emblemFxCounts).reduce((sum, count) => sum + (count ?? 0), 0)).toBe(emblemCatalog.length);
  });

  it('marks the four contents that have a dedicated collection', () => {
    expect(Object.keys(emblemDedicatedContent).sort()).toEqual(['alliance', 'dimension-rift', 'timeline', 'world-boss']);
    expect(emblemContentLabels.all).toBe('모든 콘텐츠');
  });

  it('sums a content as its own emblems plus every 모든 콘텐츠 emblem', () => {
    const all = emblemCatalog.filter(emblem => emblem.modeScope === 'all');
    const alliance = emblemCatalog.filter(emblem => emblem.modeScope === 'all' || emblem.modeScope === 'alliance');
    const count = (totals: ReturnType<typeof emblemEffectTotals>) => [...totals.offensive, ...totals.defensive].reduce((sum, row) => sum + row.totalCount, 0);
    expect(count(emblemEffectTotals({}, 'all'))).toBe(all.length);
    expect(count(emblemEffectTotals({}, 'alliance'))).toBe(alliance.length);
    expect(count(emblemEffectTotals({}, 'story'))).toBe(all.length);
    const owned = emblemEffectTotals({ 'emblem-spider-man-peter-parker': 30 }, 'all').offensive;
    expect(owned[0]).toMatchObject({ buffEn: 'Instinct Attack', current: 12.4, ownedCount: 1 });
  });

  it('filters by scope and effect and sorts by rarity or level', () => {
    const skaar = emblemById.get('emblem-skaar')!;
    expect(inEmblemScope(skaar, '')).toBe(true);
    expect(inEmblemScope(skaar, 'alliance')).toBe(true);
    expect(inEmblemScope(skaar, 'all')).toBe(false);
    expect(inEmblemFx(skaar, `b:${skaar.buffEn}`)).toBe(true);
    expect(inEmblemFx(skaar, 'instinct')).toBe(false);
    const sorted = sortEmblems(emblemCatalog, { 'emblem-skaar': 5 }, 'level');
    expect(sorted[0].id).toBe('emblem-skaar');
    expect(sortEmblems(emblemCatalog, {}, 'rarity')[0].rarity).toBe('Mythic');
  });

  it('draws effect icons with a vs disc or a damage mark', () => {
    expect(emblemEffectIconHtml('Decreases Basic Damage Received from Villains', 24)).toMatch(/<img src="[^"]+" alt="" width="12"/);
    expect(emblemEffectIconHtml('Basic Damage Dealt to Villains', 24)).toMatch(/<img [^>]+><svg/);
    expect(emblemEffectIconHtml('Basic Damage Dealt to Boss Types', 24)).toContain(art('boss', 24));
    expect(emblemEffectIconHtml('Instinct Attack', 24)).toContain('<svg');
  });
});
