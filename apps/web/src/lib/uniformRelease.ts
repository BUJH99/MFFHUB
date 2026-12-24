import type { CatalogUniform } from '@mff-data-hub/data';

const pad = (value: number) => String(value).padStart(2, '0');

/** Catalog text "Update 11.8.5 · April 29, 2026" → version, year, 2026.04.29 and a sortable time (-1 when unknown). */
export function uniformRelease(uniform?: Pick<CatalogUniform, 'release'>) {
  const [, version = '', date = ''] = /^Update (\S+) · (.+)$/.exec(uniform?.release ?? '') ?? [];
  const day = new Date(`${date} UTC`);
  const time = date ? day.getTime() : Number.NaN;
  if (Number.isNaN(time)) return { version, year: '', date: '', time: -1 };
  const year = String(day.getUTCFullYear());
  return { version, year, date: `${year}.${pad(day.getUTCMonth() + 1)}.${pad(day.getUTCDate())}`, time };
}

const seasons = { Christmas: '크리스마스', Halloween: '할로윈', Summer: '여름', 'April Fools': '만우절' } as const;

/** Catalog acquisition text → short Korean price plus the season it is limited to. */
export function uniformPrice(uniform?: Pick<CatalogUniform, 'acquisition' | 'baseCharacter'>) {
  if (!uniform || uniform.baseCharacter) return { price: '기본 제공', season: '' };
  const raw = uniform.acquisition ?? '';
  const season = (Object.keys(seasons) as (keyof typeof seasons)[]).find((key) => raw.startsWith(key));
  const amount = /(\d+) (Crystals|Gold)/.exec(raw);
  const price = amount ? `${Number(amount[1]).toLocaleString('ko-KR')} ${amount[2] === 'Gold' ? '골드' : '수정'}`
    : raw.includes('Paywall') ? '유료 패키지' : raw.startsWith('Free') ? '무료' : raw ? '특별 획득' : '—';
  return { price, season: season ? `${seasons[season]} 한정` : '' };
}

/** Pairs the game lists against the catalog dates or numbers: the key comes right before its value. */
const inGameBefore: Record<string, string> = { thor5: 'thor6', yelenabelova2: 'yelenabelova1' };
const portraitNumber = (portraitId?: string) => Number(/\d*$/.exec(portraitId ?? '')![0]);

/**
 * The in-game uniform order: newest first, the higher portrait number first on the same day, base appearance last.
 * Display only. Saved builds are keyed by catalog index, so never reorder the catalog itself.
 */
export function newestUniformsFirst<T extends Pick<CatalogUniform, 'release' | 'baseCharacter' | 'portraitId'>>(uniforms: readonly T[]) {
  const sorted = [...uniforms].sort((a, b) => Number(Boolean(a.baseCharacter)) - Number(Boolean(b.baseCharacter))
    || uniformRelease(b).time - uniformRelease(a).time || portraitNumber(b.portraitId) - portraitNumber(a.portraitId));
  for (const [first, second] of Object.entries(inGameBefore)) {
    const from = sorted.findIndex((uniform) => uniform.portraitId === first);
    const to = sorted.findIndex((uniform) => uniform.portraitId === second);
    if (to >= 0 && from > to) sorted.splice(to, 0, ...sorted.splice(from, 1));
  }
  return sorted;
}
