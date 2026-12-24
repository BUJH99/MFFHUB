import { accountStorage } from '@/lib/accountStorage';
import { analysisCsv } from './analysisCsv';
import type { CatalogCharacter, CatalogUniform } from '@mff-data-hub/data';
import { ctpDefinitions, obeliskOptionFor, obeliskOptions, parseCtpName, type CtpGrade, type CtpRole } from './ctpInventory';
import { getMyCharacterLevelCap, iso8SetOptions, maxEliteGearLevel, myCharacterStorageKey, normalUruOptions, odinBlessingOptions, uniformOwnershipKey, uniformRankOptions } from './myCharacterBuild';
import { isRecord } from './valueGuards';

export type AnalysisTier = 'T4' | 'T3' | '초월' | 'T2' | 'T1';
export type UniformRank = (typeof uniformRankOptions)[number]['value'];
export const tierOrder: AnalysisTier[] = ['T4', 'T3', '초월', 'T2', 'T1'];
export const tierLabels: Record<AnalysisTier, string> = { T4: '티어 4', T3: '티어 3', 초월: '초월', T2: '티어 2', T1: '티어 1' };
export const combatTypeLabels: Record<CatalogCharacter['type'], string> = { Combat: '컴뱃', Speed: '스피드', Blast: '블래스트', Universal: '유니버셜', Unknown: '기타' };
export const sideLabels: Record<CatalogCharacter['side'], string> = { Hero: '영웅', Villain: '빌런', Neutral: '중립', Unknown: '기타' };
export const uniformRankOrder = uniformRankOptions.map(item => item.value);
export const uniformRankLabels = Object.fromEntries(uniformRankOptions.map(item => [item.value, item.label])) as Record<UniformRank, string>;

export type GearState =
  | { kind: 'ctp'; label: string; raw: string; ctpId: string; grade: CtpGrade; role: CtpRole }
  | { kind: 'obelisk'; label: string; raw: string; iconSrc: string }
  | { kind: 'empty' | 'missing' | 'unrecognized'; label: string; raw: string };

export type UniformEntry = {
  key: string;
  name: string;
  imageUrl?: string;
  owned: boolean | null;
  rank: UniformRank | null;
  base: boolean;
};

export type AnalysisUru = {
  source: 'slots' | 'legacy-odin' | 'legacy-count' | 'missing';
  slots: Array<string | null>;
  knownSlots: number;
  equipped: number;
  normal: number;
  odin: number;
  empty: number;
  odinKnown: boolean;
};

export type AnalysisRow = {
  id: string;
  sourceKey: string;
  character: CatalogCharacter;
  type: CatalogCharacter['type'];
  side: CatalogCharacter['side'];
  gender: string;
  species: string;
  imageUrl: string;
  appearance: { status: 'selected' | 'unspecified' | 'unresolved'; name: string; key: string | null; base: boolean; owned: boolean | null; rank: UniformRank | null };
  build: {
    tier: AnalysisTier | null;
    level: number | null;
    typeEnhancement: number | null;
    eliteGearUnlocked: boolean | null;
    eliteGearLevel: number | null;
    artifactStars: number | null;
    iso8Set: string | null;
  };
  gear: GearState;
  uniforms: UniformEntry[];
  uru: AnalysisUru;
  issues: string[];
};

export type AnalysisDataset = {
  rows: AnalysisRow[];
  catalogCount: number;
  savedEntryCount: number;
  skipped: Array<{ key: string; reason: 'invalid' | 'unmatched' | 'duplicate' }>;
};

export type AnalysisFilters = { search: string; tier: string; type: string; side: string; gear: string };
export const emptyAnalysisFilters: AnalysisFilters = { search: '', tier: 'all', type: 'all', side: 'all', gear: 'all' };

export type AnalysisSource = { status: 'ready' | 'missing' | 'invalid' | 'unavailable'; value: unknown };
export function readAnalysisSource(storage?: Pick<Storage, 'getItem'>, key = myCharacterStorageKey, shape: 'object' | 'array' = 'object'): AnalysisSource {
  try {
    const target = storage ?? (typeof window === 'undefined' ? undefined : accountStorage);
    if (!target) return { status: 'unavailable', value: {} };
    const raw = target.getItem(key);
    if (raw === null) return { status: 'missing', value: {} };
    try {
      const parsed: unknown = JSON.parse(raw);
      return (shape === 'array' ? Array.isArray(parsed) : isRecord(parsed)) ? { status: 'ready', value: parsed } : { status: 'invalid', value: {} };
    } catch {
      return { status: 'invalid', value: {} };
    }
  } catch {
    return { status: 'unavailable', value: {} };
  }
}

export function normalizeAnalysisTier(value: unknown): AnalysisTier | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const tiers: Record<string, AnalysisTier> = {
    T4: 'T4', 'Native T4': 'T4', '4': 'T4', T3: 'T3', 'Native T3': 'T3', '3': 'T3',
    Awakened: '초월', Transcended: '초월', 초월: '초월', T2: 'T2', 'Native T2': 'T2', '2': 'T2', T1: 'T1', '1': 'T1',
  };
  return tiers[String(value).trim()] ?? null;
}

/** Reject invalid values instead of manufacturing a clamped measurement. */
export function savedInteger(value: unknown, min: number, max: number): number | null {
  if (typeof value !== 'number' && (typeof value !== 'string' || value.trim() === '')) return null;
  const number = Number(value);
  return Number.isInteger(number) && number >= min && number <= max ? number : null;
}

function normalizedKey(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9가-힣]+/g, '');
}

export function parseAnalysisGear(value: unknown): GearState {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!raw) return { kind: 'missing', label: '미입력', raw };
  if (['none', '미장착', '없음'].includes(raw.toLowerCase())) return { kind: 'empty', label: '미장착', raw };
  const obelisk = obeliskOptionFor(raw);
  if (obelisk) return { kind: 'obelisk', label: obelisk === obeliskOptions[0] ? '오벨리스크' : obelisk.label, raw, iconSrc: obelisk.iconSrc };
  let parsed = parseCtpName(raw);
  if (!parsed) {
    const grade: CtpGrade = raw.startsWith('찬란 ') ? 'brilliant' : raw.startsWith('강력 ') ? 'mighty' : 'normal';
    const name = raw.replace(/^(강력|찬란)\s+/, '');
    const definition = ctpDefinitions.find(item => item.koreanName === name || (item.id === 'energy' && name === '격동'));
    if (definition) parsed = { ctpId: definition.id, grade };
  }
  const definition = parsed ? ctpDefinitions.find(item => item.id === parsed.ctpId) : undefined;
  return parsed && definition
    ? { kind: 'ctp', label: definition.koreanName, raw, ctpId: definition.id, grade: parsed.grade, role: definition.role }
    : { kind: 'unrecognized', label: '분류 미확인', raw };
}

const validNormalUru = new Set(normalUruOptions.map(item => 'normal:' + item.value));
const validOdinUru = new Set(odinBlessingOptions.filter(item => item.value !== 'none').map(item => 'odin:' + item.value));
const legacyOdinNames: Record<string, string> = { '물리 공격': 'strike', '에너지 공격': 'magic', '모든 공격': 'flame', HP: 'heal', '치명타 피해': 'steel', '스킬 쿨타임': 'insight', '방어 무시': 'resist' };

function validUruSlot(value: unknown): string | null {
  return typeof value === 'string' && (value === 'none' || validNormalUru.has(value) || validOdinUru.has(value)) ? value : null;
}

function legacyOdin(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  if (value === 'none' || value === '없음' || value === 'odin:none') return 'none';
  const name = legacyOdinNames[value] ?? value;
  const option = odinBlessingOptions.find(item => item.value === name || item.name === name || item.label === name);
  const normalized = option && option.value !== 'none' ? 'odin:' + option.value : name.startsWith('odin:') ? name : 'odin:' + name;
  return validOdinUru.has(normalized) ? normalized : null;
}

export function readAnalysisUru(stored: Record<string, unknown>): AnalysisUru {
  const result: AnalysisUru = { source: 'missing', slots: Array.from({ length: 20 }, () => null), knownSlots: 0, equipped: 0, normal: 0, odin: 0, empty: 0, odinKnown: false };
  if (Array.isArray(stored.uruSlots)) {
    result.source = 'slots';
    result.slots = Array.from({ length: 20 }, (_, index) => validUruSlot((stored.uruSlots as unknown[])[index]));
    for (const value of result.slots) {
      if (value === null) continue;
      result.knownSlots += 1;
      if (value === 'none') result.empty += 1;
      else if (value.startsWith('normal:')) result.normal += 1;
      else result.odin += 1;
    }
    result.equipped = result.normal + result.odin;
    result.odinKnown = result.knownSlots === 20;
  } else if (Array.isArray(stored.odinBlessings)) {
    const legacy = Array.from({ length: 20 }, (_, index) => legacyOdin((stored.odinBlessings as unknown[])[index]));
    result.source = 'legacy-odin';
    result.odin = legacy.filter(value => value && value !== 'none').length;
    result.odinKnown = legacy.every(value => value !== null);
    // Old formats describe blessings only. They do not establish ordinary/empty slots.
  } else if (savedInteger(stored.odinBlessingCount, 0, 20) !== null) {
    result.source = 'legacy-count';
    result.odin = savedInteger(stored.odinBlessingCount, 0, 20)!;
    result.odinKnown = true;
  }
  return result;
}

/** Rejoin saved uniform keys after catalogue reordering; never guess ambiguous names. */
function uniformMapValue(map: unknown, uniform: CatalogUniform, index: number): unknown {
  if (!isRecord(map)) return undefined;
  const key = uniformOwnershipKey(uniform, index);
  if (Object.hasOwn(map, key)) return map[key];
  const matches = Object.entries(map).filter(([savedKey]) => savedKey.slice(savedKey.indexOf(':') + 1) === uniform.name);
  return matches.length === 1 ? matches[0][1] : undefined;
}

function savedRank(value: unknown): UniformRank | null {
  if (!Array.isArray(value)) return null;
  const ranks = value.filter((item): item is string => typeof item === 'string').map(item => item.toLowerCase());
  return [...uniformRankOrder].reverse().find(rank => ranks.includes(rank)) ?? null;
}

export function normalizeAnalysisRow(character: CatalogCharacter, stored: Record<string, unknown>, sourceKey = character.id): AnalysisRow {
  const issues: string[] = [];
  const uniforms: UniformEntry[] = character.uniforms.map((uniform, index) => {
    const owned = uniformMapValue(stored.ownedUniforms, uniform, index);
    return { key: uniformOwnershipKey(uniform, index), name: uniform.name, imageUrl: uniform.imageUrl, base: Boolean(uniform.baseCharacter),
      owned: typeof owned === 'boolean' ? owned : null, rank: savedRank(uniformMapValue(stored.uniformRanks, uniform, index)) };
  });
  const selectedKey = typeof stored.selectedUniformKey === 'string' ? stored.selectedUniformKey.trim() : '';
  let selectedIndex = selectedKey ? uniforms.findIndex(item => item.key === selectedKey) : -1;
  if (selectedIndex < 0 && selectedKey) {
    const name = selectedKey.slice(selectedKey.indexOf(':') + 1);
    const matches = uniforms.map((item, index) => ({ item, index })).filter(({ item }) => item.name === name);
    if (matches.length === 1) selectedIndex = matches[0].index;
  }
  const uniform = selectedIndex >= 0 ? character.uniforms[selectedIndex] : undefined;
  const selected = uniforms[selectedIndex];
  const gear = parseAnalysisGear(stored.ctp);
  const artifactValue = savedInteger(stored.artifactStars, 0, 6);
  const artifactStars = (artifactValue === 0 && stored.artifactOwned !== true) || (artifactValue !== null && artifactValue >= 3) ? artifactValue : null;
  const iso8 = typeof stored.iso8Set === 'string' ? iso8SetOptions.find(item => item.value === stored.iso8Set || item.label === stored.iso8Set) : undefined;
  const tier = normalizeAnalysisTier(stored.tier);
  const build = {
    tier, level: savedInteger(stored.level, 1, getMyCharacterLevelCap(tier)),
    typeEnhancement: savedInteger(stored.typeEnhancement, 0, 6),
    eliteGearUnlocked: typeof stored.eliteGearUnlocked === 'boolean' ? stored.eliteGearUnlocked : null,
    eliteGearLevel: savedInteger(stored.eliteGearLevel, 0, maxEliteGearLevel), artifactStars, iso8Set: iso8?.value ?? null,
  };
  for (const field of ['tier', 'level', 'typeEnhancement', 'eliteGearUnlocked', 'eliteGearLevel', 'artifactStars', 'iso8Set'] as const) {
    if (stored[field] !== undefined && stored[field] !== null && stored[field] !== '' && build[field] === null) issues.push(field + ':invalid');
  }
  if (gear.kind === 'unrecognized') issues.push('ctp:unrecognized');
  if (selectedKey && !selected) issues.push('uniform:unresolved');
  if (selected && !selected.base && selected.owned === false) issues.push('uniform:selected-not-owned');
  const uru = readAnalysisUru(stored);
  if (Array.isArray(stored.uruSlots) && stored.uruSlots.some((value, index) => index < 20 && validUruSlot(value) === null)) issues.push('uru:invalid');
  const tags = uniform?.tags?.length ? uniform.tags : character.tags;
  const tag = (prefix: string) => tags.find(item => item.startsWith(prefix))?.slice(prefix.length) ?? character.tags.find(item => item.startsWith(prefix))?.slice(prefix.length) ?? 'Unknown';
  return {
    id: character.id, sourceKey, character, build, gear, uniforms: uniforms.filter(item => !item.base), uru, issues,
    type: uniform?.type ?? character.type, side: uniform?.side ?? character.side,
    gender: uniform?.gender ?? tag('Gender:'), species: uniform?.species ?? tag('Species:'),
    imageUrl: uniform?.imageUrl ?? character.imageUrl,
    appearance: { status: selected ? 'selected' : selectedKey ? 'unresolved' : 'unspecified',
      key: selected?.key ?? null, name: uniform?.name ?? '외형 미지정 · 기본 정보 기준', base: selected?.base ?? false,
      owned: selected?.owned ?? null, rank: selected?.owned ? selected.rank : null },
  };
}

const buildFields = new Set(['tier', 'level', 'typeEnhancement', 'eliteGearUnlocked', 'eliteGearLevel', 'artifactStars', 'ctp', 'iso8Set', 'uruSlots', 'odinBlessings', 'odinBlessingCount', 'ownedUniforms', 'uniformRanks', 'selectedUniformKey']);
export function buildAnalysisDataset(catalog: readonly CatalogCharacter[], stored: unknown): AnalysisDataset {
  const rows: AnalysisRow[] = [];
  const skipped: AnalysisDataset['skipped'] = [];
  const entries = isRecord(stored) ? Object.entries(stored) : [];
  const byId = new Map(catalog.map(character => [character.id, character]));
  const normalized = new Map<string, CatalogCharacter[]>();
  for (const character of catalog) {
    const key = normalizedKey(character.id);
    normalized.set(key, [...(normalized.get(key) ?? []), character]);
  }
  const matched = new Set<string>();
  // Canonical IDs always win over older punctuation aliases, independently of JSON order.
  const ordered = [...entries].sort(([left], [right]) => Number(byId.has(right)) - Number(byId.has(left)));
  for (const [key, raw] of ordered) {
    const aliases = normalized.get(normalizedKey(key));
    const character = byId.get(key) ?? (aliases?.length === 1 ? aliases[0] : undefined);
    if (!character) { skipped.push({ key, reason: 'unmatched' }); continue; }
    if (!isRecord(raw) || !Object.keys(raw).some(field => buildFields.has(field))) { skipped.push({ key, reason: 'invalid' }); continue; }
    if (matched.has(character.id)) { skipped.push({ key, reason: 'duplicate' }); continue; }
    // Unchecked in My Characters: the build is kept for later but no longer counts as owned.
    if (raw.owned === false) { matched.add(character.id); continue; }
    rows.push(normalizeAnalysisRow(character, raw, key));
    matched.add(character.id);
  }
  return { rows, catalogCount: catalog.length, savedEntryCount: entries.length, skipped };
}

export function hasOwnedUniform(row: AnalysisRow): boolean | null {
  return row.uniforms.some(item => item.owned === true) ? true : row.uniforms.every(item => item.owned === false) ? false : null;
}
export function hasMythicUniform(row: AnalysisRow): boolean | null {
  if (row.uniforms.some(item => item.owned === true && item.rank === 'mythic')) return true;
  return row.uniforms.some(item => item.owned === null || (item.owned && item.rank === null)) ? null : false;
}
export function knownGear(row: AnalysisRow) {
  return row.gear.kind === 'ctp' || row.gear.kind === 'obelisk' || row.gear.kind === 'empty';
}
export function matchesAnalysisFilters(row: AnalysisRow, filters: AnalysisFilters) {
  const query = filters.search.trim().toLowerCase();
  return (!query || [row.character.name, row.id, row.appearance.name, row.gear.raw].join(' ').toLowerCase().includes(query))
    && (filters.tier === 'all' || (filters.tier === 'unknown' ? row.build.tier === null : row.build.tier === filters.tier))
    && (filters.type === 'all' || row.type === filters.type)
    && (filters.side === 'all' || row.side === filters.side)
    && (filters.gear === 'all' || row.gear.kind === filters.gear);
}

export type ChartDatum = { key: string; label: string; value: number; color: string; ids: string[] };
export const analysisColors = ['#007456', '#43a68d', '#71bfae', '#a7d8ca', '#bdd8d5', '#789295', '#a7adb8'];
export function distribution(rows: readonly AnalysisRow[], specs: Array<{ key: string; label: string; matches: (row: AnalysisRow) => boolean; color?: string }>): ChartDatum[] {
  return specs.map((spec, index) => {
    const ids = rows.filter(spec.matches).map(row => row.id);
    return { key: spec.key, label: spec.label, value: ids.length, ids, color: spec.color ?? analysisColors[index % analysisColors.length] };
  });
}
export function tierDistribution(rows: readonly AnalysisRow[]) {
  return distribution(rows, [...tierOrder.map(tier => ({ key: tier, label: tierLabels[tier], matches: (row: AnalysisRow) => row.build.tier === tier })),
    { key: 'unknown', label: '미입력 / 오류', matches: row => row.build.tier === null, color: '#b5bac3' }]);
}
export function artifactDistribution(rows: readonly AnalysisRow[]) {
  return distribution(rows, [0, 3, 4, 5, 6].map(stars => ({ key: String(stars), label: stars === 0 ? '미장착' : stars + '성', matches: (row: AnalysisRow) => row.build.artifactStars === stars }))
    .concat([{ key: 'unknown', label: '미입력 / 오류', matches: row => row.build.artifactStars === null }]));
}
export function ctpDistribution(rows: readonly AnalysisRow[]) {
  const colors = ['#7056e8', '#913bed', '#2c99e0', '#38b9c8', '#667392', '#c19ad9', '#147cc5', '#29aab5', '#a879bd', '#91a4b7', '#5668b2', '#708d9c', '#96b9cd', '#b4c4d0'];
  return distribution(rows, ctpDefinitions.map((ctp, index) => ({ key: ctp.id, label: ctp.koreanName, color: colors[index % colors.length], matches: (row: AnalysisRow) => row.gear.kind === 'ctp' && row.gear.ctpId === ctp.id })))
    .filter(item => item.value > 0).sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, 'ko'));
}
export function gearDistribution(rows: readonly AnalysisRow[]) {
  return distribution(rows, [
    { key: 'ctp', label: 'CTP', matches: row => row.gear.kind === 'ctp' },
    { key: 'obelisk', label: '오벨리스크', matches: row => row.gear.kind === 'obelisk' },
    { key: 'empty', label: '미장착', matches: row => row.gear.kind === 'empty', color: '#acb7c2' },
    { key: 'missing', label: '미입력', matches: row => row.gear.kind === 'missing', color: '#d1d6de' },
    { key: 'unrecognized', label: '분류 미확인', matches: row => row.gear.kind === 'unrecognized', color: '#bd8b4e' },
  ]);
}
export function uniformDistribution(rows: readonly AnalysisRow[]): ChartDatum[] {
  const colors: Record<UniformRank, string> = { normal: '#91a3b6', advanced: '#73ad9b', rare: '#4d82ed', heroic: '#8c69d7', legendary: '#f5a21d', mythic: '#ed3c47' };
  return [...uniformRankOrder, 'unknown' as const].map(rank => {
    const matching = rows.flatMap(row => row.uniforms.filter(item => item.owned === true && (rank === 'unknown' ? item.rank === null : item.rank === rank)).map(() => row.id));
    return { key: rank, label: rank === 'unknown' ? '등급 미입력' : uniformRankLabels[rank], value: matching.length,
      color: rank === 'unknown' ? '#bbc2cc' : colors[rank], ids: [...new Set(matching)] };
  }).reverse();
}

export function numericalSummary(values: Array<number | null>) {
  const known = values.filter((value): value is number => value !== null).sort((a, b) => a - b);
  const size = known.length;
  return { count: size, unknown: values.length - size, total: known.reduce((sum, value) => sum + value, 0),
    average: size ? known.reduce((sum, value) => sum + value, 0) / size : null,
    median: size ? (known[Math.floor((size - 1) / 2)] + known[Math.ceil((size - 1) / 2)]) / 2 : null,
    min: size ? known[0] : null, max: size ? known[size - 1] : null };
}

export function formatNumber(value: number | null, digits = 0) {
  return value === null || !Number.isFinite(value) ? '—' : value.toLocaleString('ko-KR', { maximumFractionDigits: digits });
}
export function formatPercent(value: number | null) {
  return value === null || !Number.isFinite(value) ? '—' : formatNumber(value, 1) + '%';
}

export function analysisRowsCsv(rows: readonly AnalysisRow[]) {
  const headers = ['캐릭터 ID', '캐릭터', '선택 외형', '외형 상태', '타입', '진영', '티어', '레벨', '타입강화', '엘리트 개방', '엘리트 레벨', '특수장비', '장비 상태', 'CTP 등급', '아티팩트 별', '확인된 보유 유니폼 수', '확인된 신화 유니폼 수', '유니폼 보유 미입력 수', 'ISO-8', '확인된 우루 슬롯', '일반 우루 슬롯', '오딘의 축복 수', '우루 저장 형식', '데이터 확인사항'];
  return analysisCsv(headers, rows.map(row => [
    row.id, row.character.name, row.appearance.name, row.appearance.status, row.type, row.side,
    row.build.tier, row.build.level, row.build.typeEnhancement, row.build.eliteGearUnlocked, row.build.eliteGearLevel,
    row.gear.raw, row.gear.kind, row.gear.kind === 'ctp' ? row.gear.grade : null, row.build.artifactStars,
    row.uniforms.filter(item => item.owned === true).length, row.uniforms.filter(item => item.owned === true && item.rank === 'mythic').length,
    row.uniforms.filter(item => item.owned === null).length, row.build.iso8Set, row.uru.knownSlots, row.uru.source === 'slots' ? row.uru.normal : null,
    row.uru.source === 'missing' ? null : row.uru.odin, row.uru.source, row.issues.join('; '),
  ]));
}

