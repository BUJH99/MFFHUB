import { catalogCharacters, koreanCharacterNames } from '../../../packages/data/src';

// Human input → ids the ops SQL functions take. Everything here is local catalog data.

export const normalizeName = (value: string) =>
  value.normalize('NFKC').toLowerCase().replace(/[\s\-_.·'’"():,!?&/]/g, '');

type CatalogEntry = { id: string; name: string; english?: string; uniforms: Array<{ id: string; name: string; type?: string }> };

const englishByKorean = new Map(Object.entries(koreanCharacterNames).map(([english, korean]) => [normalizeName(korean), english]));

export const catalogEntries: CatalogEntry[] = catalogCharacters.map((character) => ({
  id: character.id,
  name: character.name,
  english: englishByKorean.get(normalizeName(character.name)),
  uniforms: character.uniforms.filter((uniform) => uniform.portraitId)
    .map((uniform) => ({ id: uniform.portraitId!, name: uniform.name, type: uniform.type })),
}));

const appearanceIndex = new Map(catalogEntries.flatMap((entry) => entry.uniforms.map((uniform) => [uniform.id, { entry, uniform }] as const)));
const characterIndex = new Map(catalogEntries.map((entry) => [entry.id, entry]));

export type ResolvedCharacter = { characterId: string; appearanceId?: string; label: string };

function describe(entry: CatalogEntry, uniform?: { id: string; name: string }) {
  return uniform ? `${entry.name}·${uniform.name}` : entry.name;
}

// Uniform names exist only in English; "진 그레이:3" picks appearance id jeangrey3 ("0" = base id).
function pickUniform(entry: CatalogEntry, query: string) {
  const q = normalizeName(query);
  // Appearance ids share a stem that is not always the character id (kangtheconqueror → kang, kang1).
  const stems = entry.uniforms.map((uniform) => uniform.id.replace(/\d+$/, ''));
  const stem = stems.sort((left, right) => stems.filter((x) => x === right).length - stems.filter((x) => x === left).length)[0] ?? entry.id;
  const numbered = /^\d+$/.test(q) ? entry.uniforms.find((uniform) => uniform.id === (q === '0' ? stem : `${stem}${q}`)) : undefined;
  if (numbered) return numbered;
  const exact = entry.uniforms.filter((uniform) => uniform.id === query.toLowerCase() || normalizeName(uniform.name) === q);
  const matches = exact.length ? exact : entry.uniforms.filter((uniform) => normalizeName(uniform.name).includes(q));
  if (matches.length === 1) return matches[0];
  const options = entry.uniforms.map((uniform) => `${uniform.id}=${uniform.name}`).join(', ');
  throw new Error(matches.length ? `유니폼 여러 개 일치: ${query} → ${matches.map((u) => u.id).join(', ')}` : `유니폼 없음: ${entry.name} "${query}" · ${options}`);
}

/** "진 그레이", "jeangrey", "Jean Grey", "jeangrey3", "진그레이:다크 피닉스". */
export function resolveCharacter(query: string): ResolvedCharacter {
  const [namePart, uniformPart] = query.split(/:(.*)/s, 2).map((part) => part?.trim());
  if (!namePart) throw new Error('캐릭터 이름 필요');
  const direct = appearanceIndex.get(namePart.toLowerCase());
  if (direct && !uniformPart) {
    return { characterId: direct.entry.id, appearanceId: direct.uniform.id, label: describe(direct.entry, direct.uniform) };
  }
  const q = normalizeName(namePart);
  const names = (entry: CatalogEntry) => [entry.id, normalizeName(entry.name), entry.english ? normalizeName(entry.english) : ''];
  const exact = catalogEntries.filter((entry) => names(entry).includes(q));
  const matches = exact.length ? exact : catalogEntries.filter((entry) => q.length >= 2 && names(entry).some((name) => name.includes(q)));
  if (!matches.length) throw new Error(`캐릭터 없음: ${namePart}`);
  if (matches.length > 1) {
    throw new Error(`캐릭터 여러 명 일치: ${namePart} → ${matches.slice(0, 10).map((entry) => `${entry.name}(${entry.id})`).join(', ')}${matches.length > 10 ? ' …' : ''}`);
  }
  const entry = matches[0];
  if (!uniformPart) return { characterId: entry.id, label: entry.name };
  const uniform = pickUniform(entry, uniformPart);
  return { characterId: entry.id, appearanceId: uniform.id, label: describe(entry, uniform) };
}

/** Ref the SQL side matches: appearance id when known, otherwise the character id. */
export const characterRef = (query: string) => {
  const resolved = resolveCharacter(query);
  return resolved.appearanceId ?? resolved.characterId;
};

export function appearanceLabel(appearanceId?: string, characterId?: string, withUniform = true) {
  const hit = appearanceId ? appearanceIndex.get(appearanceId) : undefined;
  if (hit) return withUniform ? describe(hit.entry, hit.uniform) : hit.entry.name;
  const entry = characterId ? characterIndex.get(characterId) : undefined;
  return entry?.name ?? appearanceId ?? characterId ?? '?';
}

export function findCharacters(query: string) {
  const q = normalizeName(query);
  return catalogEntries.filter((entry) => [entry.id, normalizeName(entry.name), entry.english ? normalizeName(entry.english) : '']
    .some((name) => name.includes(q)) || entry.uniforms.some((uniform) => uniform.id === query.toLowerCase() || normalizeName(uniform.name).includes(q)));
}

// Option values ------------------------------------------------------------------------------

export const ctpKorean: Record<string, string> = {
  rage: '분노', competition: '경쟁', insight: '통찰', liberation: '해방', ascent: '도약', conquest: '극복', greed: '탐욕',
  judgement: '심판', energy: '격동', destruction: '파괴', authority: '권능', regeneration: '재생', refinement: '제련',
  transcendence: '초월', patience: '인내', 'ultimate-obelisk': '오벨리스크', none: '미장착',
};
const ctpByKorean = new Map(Object.entries(ctpKorean).map(([id, korean]) => [korean, id]));
ctpByKorean.set('궁극의오벨리스크', 'ultimate-obelisk').set('오벨', 'ultimate-obelisk').set('없음', 'none');

export function resolveCtp(value: string, allowNone = false) {
  const raw = value.trim().toLowerCase();
  const key = normalizeName(value);
  const id = ctpKorean[raw] ? raw : ['obelisk', 'ultimateobelisk'].includes(key) ? 'ultimate-obelisk' : ctpByKorean.get(key);
  if (!id || (id === 'none' && !allowNone)) throw new Error(`CTP 없음: ${value} · ${Object.values(ctpKorean).join(' ')}`);
  return id;
}

const gradeAliases: Record<string, string> = { normal: 'normal', 일반: 'normal', mighty: 'mighty', 강력: 'mighty', brilliant: 'brilliant', 찬란: 'brilliant' };
export function resolveGrade(value: string) {
  const grade = gradeAliases[normalizeName(value)];
  if (!grade) throw new Error(`등급 없음: ${value} · 일반 강력 찬란`);
  return grade;
}

const tierAliases: Record<string, string> = {
  메타: 'meta', 니치: 'nichemeta', 니치메타: 'nichemeta', 서폿메타: 'supportmeta', 서포트메타: 'supportmeta',
  똥: 'pooptier', 똥티어: 'pooptier', 푸: 'pooptier', 푸어: 'poor',
};
export const resolveTier = (value: string) => tierAliases[normalizeName(value)] ?? value;

const docAliases: Record<string, string> = { 서포트: 'support', 서폿: 'support', 지원: 'support' };
export const resolveDoc = (value: string | undefined) => {
  if (!value) throw new Error('문서 필요: pve | pvp | support | abx | abl');
  return docAliases[normalizeName(value)] ?? value.toLowerCase();
};

// Kept in step with personalDataKeys in apps/web/src/lib/personalization.ts (see ops.test.ts).
export const personalKeys: Record<string, string> = {
  'character_info.cards': '카드',
  'character_info.cards_set_2': '카드 세트 2', 'character_info.card_collection': '카드 컬렉션', 'character_info.x_swords': 'X-소드', 'character_info.team_ups': '팀업',
  'character_info.ctp': 'CTP 인벤토리', 'character_info.emblems': '엠블럼', 'character_info.shield_archive': '쉴드 아카이브', 'world_boss.stage_picks': '월드보스 3인 세트',
  'world_boss.progress': '월드보스 진행', 'world_boss.account_stats': '월드보스 계정 수치', 'zombie_survival.workspace': '좀비 서바이벌', 'shadowland.workspace': '섀도우랜드', 'pvp.decks': 'PVP 덱',
  'pvp.otherworld_settings': '아더월드 점수·리그', 'pvp.otherworld_effects': '아더월드 전장 효과', 'pvp.team_battle_costs': '팀 배틀 아레나 코스트', 'pvp.restrictions': 'PVP 제한', 'pvp.team_battle_workspace': '팀배아 팀 설정',
  'pvp.timeline_tier': '타임라인 티어', 'my_characters.builds': '나의 캐릭터', 'my_characters.rotations': '캐릭터 로테이션', 'my_characters.uru_presets': '우루 프리셋',
  'alliance_battle.personal_sheet': 'ABX/ABL 나의 조합', 'tier_list.personal_pve': '나의 PVE 티어표',
  'tier_list.personal_pvp': '나의 PVP 티어표', 'tier_list.personal_support': '나의 Support 티어표',
  'my_characters.season_uniforms': '시즌 유니폼', 'analytics.scores': '통계 분석', 'scores.entries': '점수 입력',
  'board.local_posts': '게시판', 'account.profile': '계정 프로필', 'account.preferences': '화면 설정',
};

export function resolvePersonalKey(value: string) {
  if (personalKeys[value]) return value;
  const q = normalizeName(value);
  const matches = Object.entries(personalKeys).filter(([key, label]) =>
    normalizeName(label) === q || key.split('.').pop() === value || normalizeName(key).includes(q) || normalizeName(label).includes(q));
  if (matches.length === 1) return matches[0][0];
  const list = Object.entries(personalKeys).map(([key, label]) => `${key}(${label})`).join(', ');
  throw new Error(matches.length ? `개인 데이터 여러 개 일치: ${matches.map(([key]) => key).join(', ')}` : `개인 데이터 없음: ${value} · ${list}`);
}
