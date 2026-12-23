import type { StudioReviewItem, UnifiedAsset } from '@mff-data-hub/data/studio';

const partLabels: Record<string, string> = {
  appearanceAbilityEffects: '스킬 효과', appearanceAbilities: '스킬', appearanceAbilityCoverage: '스킬', attributes: '기본 정보', supports: '서포트',
  uniforms: '유니폼', characters: '캐릭터', artifacts: '아티팩트', characterEffects: '캐릭터 효과', effects: '캐릭터 효과', comicCards: '카드',
  allianceBattleConditions: '연합 전투', bosses: '스테이지',
};

export type ReviewEntry = { key: string; name: string; asset?: UnifiedAsset; added: boolean; note: string };
type Library = { byId: ReadonlyMap<string, UnifiedAsset>; bosses: readonly UnifiedAsset[] };

const uniformId = (characterId: string, portraitId: string) => ['catalog', 'uniform', characterId, portraitId].map(encodeURIComponent).join(':');

/** One face per changed character: the uniform when only one changed, otherwise the character with how many. */
export function reviewEntries(changes: NonNullable<StudioReviewItem['changes']>, { byId, bosses }: Library): ReviewEntry[] {
  const groups = new Map<string, NonNullable<StudioReviewItem['changes']>>();
  for (const change of changes) {
    const key = change.characterId ?? change.details.entityId;
    groups.set(key, [...groups.get(key) ?? [], change]);
  }
  return [...groups].map(([key, rows]) => {
    const slug = key.split(':').at(-1)!;
    const hero = byId.get('catalog:character:' + encodeURIComponent(key))
      ?? bosses.find((boss) => (boss.sourceKey ?? boss.previewUrl).toLowerCase().includes(slug.split('-')[0]));
    const worn = rows.flatMap((row) => row.appearanceId ? [byId.get(uniformId(key, row.appearanceId))] : []).filter((item) => item !== undefined);
    const parts = [...new Set(rows.flatMap((row) => row.details.collections.map((part) => partLabels[part] ?? part)))];
    const only = rows.length === 1 ? worn[0] : undefined;
    return {
      key, name: hero?.title ?? slug, asset: only ?? hero, added: rows.some((row) => row.kind === 'added'),
      note: [only?.title ?? (worn.length > 1 ? `유니폼 ${worn.length}종` : ''), ...parts.slice(0, 2)].filter(Boolean).join(' · '),
    };
  });
}

const missingNotices: [RegExp, string][] = [
  [/^uniform names not published by [^:]+: (.+)$/, '유니폼 이름'],
  [/^appearance skills not published for: (.+)$/, '스킬'],
];

/** Source warnings about one uniform become that uniform; anything else stays as the message it was. */
export function readWarnings(warnings: readonly string[], assets: readonly UnifiedAsset[]) {
  const missing = new Map<string, string[]>();
  const messages: string[] = [];
  for (const warning of warnings) {
    const notice = missingNotices.flatMap(([pattern, what]) => { const ids = pattern.exec(warning)?.[1]; return ids ? [{ ids: ids.split(', '), what }] : []; })[0];
    if (!notice) { messages.push(warning); continue; }
    for (const id of notice.ids) missing.set(id, [...missing.get(id) ?? [], notice.what]);
  }
  const uniforms = new Map(assets.flatMap((asset) => asset.id.startsWith('catalog:uniform:') ? [[decodeURIComponent(asset.id.split(':')[3] ?? ''), asset] as const] : []));
  return {
    messages,
    missing: [...missing].map(([id, what]) => ({ id, asset: uniforms.get(id), what: what.join(' · ') })),
  };
}
