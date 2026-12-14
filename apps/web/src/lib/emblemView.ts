import { emblemCatalog, emblemCollections, type Emblem, type EmblemBuffCategory, type EmblemCollectionId, type EmblemRarity } from '@mff-data-hub/data';
import { resolveMffImageUrl } from '@mff-data-hub/data/images';
import { badgeSvg, renderArt, renderImage } from './effectArt';
import { art } from './effectParse';
import { getMffAttributeIcon } from './mffAttributeIcons';
import { getEmblemStatValue, emblemMaxLevel, type EmblemLevels } from './emblemInventory';

/** Game contents grouped as the game's own filter; only the four with a dedicated collection have their own emblems, the rest get 모든 콘텐츠 emblems only. */
export const emblemContentGroups = [
  { label: '공통', items: [['all', '모든 콘텐츠']] },
  { label: '스토리·임무', items: [['story', '이야기'], ['dim-mission', '차원 임무'], ['dispatch', '파견 임무'], ['epic', '에픽 퀘스트'], ['shadowland', '섀도우랜드']] },
  { label: '보스·레이드', items: [['world-boss', '월드 보스'], ['giant-boss', '거대 보스 레이드'], ['dimension-rift', '차원의 틈'], ['zombie', '좀비 서바이벌']] },
  { label: '대전', items: [['timeline', '타임라인 배틀'], ['otherworld', '아더월드 배틀'], ['tba', '팀 배틀 아레나'], ['ranking', '랭킹 토너먼트']] },
  { label: '얼라이언스', items: [['alliance', '얼라이언스 배틀'], ['conquest', '연합 점령전'], ['alliance-tournament', '얼라이언스 토너먼트']] },
] as const;
export type EmblemContent = (typeof emblemContentGroups)[number]['items'][number][0];
export const emblemContentLabels = Object.fromEntries(emblemContentGroups.flatMap(group => group.items as readonly (readonly [string, string])[])) as Record<EmblemContent, string>;

export const emblemCollectionColors = {
  'amazing-spider-man': '#c81e3a', 'iron-man': '#b7791f', shield: '#1e3a8a', 'incredible-hulks': '#2f8a3e', none: '#475569',
} satisfies Record<EmblemCollectionId, string>;
export const emblemRarityColors = {
  Mythic: '#dc2626', Legendary: '#b45309', Heroic: '#7c3aed', Rare: '#1d4ed8', Advanced: '#15803d', Normal: '#475569',
} satisfies Record<EmblemRarity, string>;
export const emblemRarityOrder: readonly EmblemRarity[] = ['Mythic', 'Legendary', 'Heroic', 'Rare', 'Advanced', 'Normal'];
/** Content → color of the collection dedicated to it (contents without one have no dot). */
export const emblemDedicatedContent: Partial<Record<EmblemContent, string>> = Object.fromEntries(
  emblemCollections.map(collection => [collection.modeScope, emblemCollectionColors[collection.id]]),
);

export function emblemAppliesTo(emblem: Emblem, content: EmblemContent) {
  return emblem.modeScope === 'all' || emblem.modeScope === content;
}

/** Effect filter as the game's emblem filter lists it. */
export const emblemFxGroups = [
  { label: '공격', items: [['instinct', '천성 공격력'], ['allAtk', '모든 일반 공격력'], ['phys', '물리 공격력'], ['energy', '에너지 공격력'], ['dmg', '피해량']] },
  { label: '방어', items: [['dmgRed', '받는 피해량 감소'], ['hp', '생명력'], ['resist', '저항력'], ['allDef', '모든 일반 방어력'], ['physDef', '물리 방어력'], ['energyDef', '에너지 방어력'], ['pierce', '추가 관통 피해 감소']] },
  { label: '기타', items: [['speed', '이동 속도'], ['ignDodge', '회피 무시'], ['dodge', '회피율'], ['heal', '회복률']] },
] as const;
export type EmblemFx = (typeof emblemFxGroups)[number]['items'][number][0];
export const emblemFxLabels = Object.fromEntries(emblemFxGroups.flatMap(group => group.items as readonly (readonly [string, string])[])) as Record<EmblemFx, string>;
const fxByBuff: Record<string, EmblemFx> = {
  'Instinct Attack': 'instinct', 'All Basic Attacks': 'allAtk', 'Physical Attack': 'phys', 'Energy Attack': 'energy', HP: 'hp',
  'All Resistances': 'resist', 'Decreases Additional Pierce Damage': 'pierce', 'Movement Speed': 'speed', 'Ignore Dodge': 'ignDodge',
  Dodge: 'dodge', 'Recovery Rate': 'heal', 'Physical Defense': 'physDef', 'Energy Defense': 'energyDef', 'All Basic Defenses': 'allDef',
};
export function emblemFx(buffEn: string): EmblemFx {
  return fxByBuff[buffEn] ?? (buffEn.startsWith('Decreases Basic Damage Received') ? 'dmgRed' : 'dmg');
}

/** Short effect name for tiles and rows: 외계인 대상 기본 피해량 증가 → 외계인 피해. */
export function emblemShortBuff(buffKo: string) {
  return buffKo.replace(' 기본 피해량 증가', ' 피해').replace('에게 받는 기본 피해량 감소', ' 받는 피해↓')
    .replace(' 대상', '').replace('대상에게', '').replace(' 피해량', ' 피해');
}

export function formatEmblemPercent(value: number) {
  return `${(Math.round(value * 10) / 10).toFixed(1).replace(/\.0$/, '')}%`;
}

const attributeOf: Record<string, string> = {
  Villains: 'villain', Humans: 'human', Aliens: 'alien', Mutants: 'mutant', Females: 'female', Males: 'male', Blasts: 'blast', Combats: 'combat',
  'Phoenix Force Ability': 'phoenixforce', 'Energy Projection Ability': 'energyprojection', 'Strong Ability': 'strong', 'Machine Ability': 'machine',
};
const effectKeyOf: Record<string, string> = {
  'All Basic Attacks': 'allAtk', 'Physical Attack': 'phys', 'Energy Attack': 'energy', 'All Element Damage': 'allElem', 'Lightning Damage': 'lightning',
  'Poison Damage': 'poison', 'Fire Damage': 'flame', 'Cold Damage': 'cold', 'Mind Damage': 'mind', HP: 'hp', 'All Resistances': 'resist', Dodge: 'dodge',
  'Movement Speed': 'allSpd', 'Ignore Dodge': 'ignDodge', 'Recovery Rate': 'heal', 'Decreases Additional Pierce Damage': 'pierce',
  'Physical Defense': 'def', 'Energy Defense': 'def', 'All Basic Defenses': 'def',
};

/** One emblem effect icon (HTML): effect art, vs-attribute disc bottom-right, change badge top-right. */
export function emblemEffectIconHtml(buffEn: string, size: number, id: string) {
  const dealt = /^Basic Damage Dealt to (.+)$/.exec(buffEn)?.[1];
  const received = /^Decreases Basic Damage Received from (.+)$/.exec(buffEn)?.[1];
  const target = dealt ?? received;
  let main: string;
  let vs: string | undefined;
  let badge: 'dmg' | 'down' | undefined;
  if (target && /Boss/.test(target)) {
    main = art(dealt ? 'boss' : 'dmgRed', size, { badge: null, id });
    if (dealt) badge = 'dmg';
    else vs = 'boss';
  } else if (target) {
    const icon = getMffAttributeIcon(attributeOf[target] ?? target);
    if (dealt) {
      main = icon ? renderImage(resolveMffImageUrl(icon.src), size, null) : art('faction', size, { badge: null, id });
      badge = 'dmg';
    } else {
      main = art('dmgRed', size, { badge: null, id });
      if (icon) vs = resolveMffImageUrl(icon.src);
    }
  } else if (buffEn === 'Instinct Attack') {
    // 천성 공격력 has no effect key of its own: the attack tile in the magenta family reads apart from 모든 일반 공격력.
    main = renderArt('allAtk', size, 'magenta', { badge: null, id });
  } else {
    main = art(effectKeyOf[buffEn] ?? 'etc', size, { badge: null, id });
    if (buffEn === 'Decreases Additional Pierce Damage') badge = 'down';
  }
  const vsSize = Math.round(size * 0.52);
  const offset = Math.max(3, Math.round(size * 0.11));
  const vsHtml = !vs ? '' : vs === 'boss'
    ? `<span style="position: absolute; right: -${offset}px; bottom: -${offset}px; display: block; border-radius: 999px; box-shadow: 0 0 0 1.5px #fff">${art('boss', vsSize, { badge: null, id: `${id}v` })}</span>`
    : `<img src="${vs}" alt="" width="${vsSize}" height="${vsSize}" decoding="async" style="position: absolute; right: -${offset}px; bottom: -${offset}px; display: block; width: ${vsSize}px; height: ${vsSize}px; border-radius: 999px; background: #fff; box-shadow: 0 0 0 1.5px #fff">`;
  const badgeHtml = badge ? badgeSvg(badge, Math.round(size * 0.46), `position: absolute; right: -${offset}px; top: -${offset}px; display: block`) : '';
  return `<span style="position: relative; display: block; width: ${size}px; height: ${size}px; line-height: 0">${main}${vsHtml}${badgeHtml}</span>`;
}

export type EmblemEffectTotal = {
  buffEn: string;
  buffKo: string;
  label: string;
  category: EmblemBuffCategory;
  current: number;
  max: number;
  ownedCount: number;
  totalCount: number;
};

/** Effect totals for one content: its dedicated emblems plus every 모든 콘텐츠 emblem, owned ones first. */
export function emblemEffectTotals(levels: EmblemLevels, content: EmblemContent): Record<EmblemBuffCategory, EmblemEffectTotal[]> {
  const rows = new Map<string, EmblemEffectTotal>();
  for (const emblem of emblemCatalog) {
    if (!emblemAppliesTo(emblem, content)) continue;
    const level = levels[emblem.id] ?? 0;
    const row = rows.get(emblem.buffEn) ?? {
      buffEn: emblem.buffEn, buffKo: emblem.buffKo, label: emblemShortBuff(emblem.buffKo), category: emblem.buffCategory,
      current: 0, max: 0, ownedCount: 0, totalCount: 0,
    };
    row.current += getEmblemStatValue(emblem, level);
    row.max += getEmblemStatValue(emblem, emblemMaxLevel);
    row.ownedCount += level > 0 ? 1 : 0;
    row.totalCount++;
    rows.set(emblem.buffEn, row);
  }
  const sorted = [...rows.values()].map(row => ({ ...row, current: Math.round(row.current * 10) / 10, max: Math.round(row.max * 10) / 10 }))
    .sort((a, b) => Number(b.current > 0) - Number(a.current > 0) || b.current / b.max - a.current / a.max || b.max - a.max);
  return { offensive: sorted.filter(row => row.category === 'offensive'), defensive: sorted.filter(row => row.category === 'defensive') };
}

export type EmblemSort = 'rarity' | 'level';
export function sortEmblems(emblems: readonly Emblem[], levels: EmblemLevels, sort: EmblemSort) {
  const rank = (emblem: Emblem) => emblemRarityOrder.indexOf(emblem.rarity);
  const level = (emblem: Emblem) => levels[emblem.id] ?? 0;
  return [...emblems].sort((a, b) => sort === 'level'
    ? level(b) - level(a) || rank(a) - rank(b)
    : rank(a) - rank(b) || level(b) - level(a));
}

/** Scope filter: '' every emblem, 'all' only 모든 콘텐츠 emblems, a content its dedicated plus 모든 콘텐츠 emblems. */
export function inEmblemScope(emblem: Emblem, scope: EmblemContent | '') {
  return !scope || (scope === 'all' ? emblem.modeScope === 'all' : emblemAppliesTo(emblem, scope));
}

/** Effect filter: '' every emblem, an fx group key, or `b:<buffEn>` for one exact effect. */
export function inEmblemFx(emblem: Emblem, fx: string) {
  return !fx || (fx.startsWith('b:') ? emblem.buffEn === fx.slice(2) : emblemFx(emblem.buffEn) === fx);
}

export const emblemFxCounts = emblemCatalog.reduce<Partial<Record<EmblemFx, number>>>((counts, emblem) => {
  const fx = emblemFx(emblem.buffEn);
  counts[fx] = (counts[fx] ?? 0) + 1;
  return counts;
}, {});
