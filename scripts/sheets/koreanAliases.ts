import { koreanCharacterNames } from '../../packages/data/src/characterNames';

export function normalizeAssetLabel(label: string): string {
  return label.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

const sheetAliases: Record<string, string> = {
  '샤론 로저스': 'captainamericasharonrogers',
  '샤론 로져스': 'captainamericasharonrogers',
  '캡틴 아메리카 (샤론 로져스)': 'captainamericasharonrogers',
  'M.O.D.O.K.': 'modok',
  'U.S. 에이전트': 'usagent',
  'X 23': 'x23',
  '로비 레예스': 'ghostriderrobbiereyes',
  '썬 버드': 'sunbird',
  '옐로우재킷': 'yellowjacket',
  '케이트 비숍': 'hawkeyekatebishop',
  '스파이터 우먼': 'spiderwoman',
  '미즈 마블': 'msmarvelkamalakhan',
  '제인 포스터': 'thorjanefoster',
  '아마데우스 조': 'hulkamadeuscho',
  '땅상어 제프': 'jeffthelandshark',
  '더 후드': 'thehood',
  '네가소닉': 'negasonicteenagewarhead',
  '나디아 반 다인': 'waspnadiavandyne',
  '벌쳐': 'vulture',
  '모비어스': 'morbius',
  '크레이븐': 'kraventhehunter',
  '키드 카이쥬': 'kidkaiju',
  '위플래쉬': 'whiplash',
  '비너스': 'venusaphrodite',
  '에이브릴 킨케이드': 'quasaravrilkincaid',
  '웬델 본': 'quasarwendellvaughn',
};

const aliases = new Map(Object.entries(sheetAliases).map(([label, id]) => [normalizeAssetLabel(label), id]));
const translatedNames = new Map(Object.entries(koreanCharacterNames).map(([english, korean]) => [
  normalizeAssetLabel(english), normalizeAssetLabel(korean),
]));

export function resolveCharacterFromKoreanLabel<T extends { id: string; name: string }>(label: string, catalog: T[]): T | undefined {
  const key = normalizeAssetLabel(label);
  if (!key) return undefined;
  const exact = catalog.filter(({ name }) => normalizeAssetLabel(name) === key);
  if (exact.length === 1) return exact[0];
  const id = aliases.get(key) ?? key;
  const byId = catalog.find((item) => item.id === id);
  if (byId) return byId;
  const translated = catalog.filter((item) => translatedNames.get(normalizeAssetLabel(item.name)) === key);
  return translated.length === 1 ? translated[0] : undefined;
}
