import type { Section } from '@/lib/navigation';

export const titles: Record<Section, string> = {
  accountCards: '카드',
  accountXSwords: 'X-소드',
  accountTeamUps: '팀업',
  ctpInventory: 'CTP',
  artifactInventory: 'Artifact',
  emblemInventory: 'Emblem',
  shieldArchive: '쉴드 아카이브',
  worldBoss: 'World Boss',
  allianceBattle: 'ABX & ABL',
  zombieSurvival: '좀비 서바이벌',
  shadowland: '섀도우랜드',
  tierList: '티어리스트',
  seasonUniforms: '시즌 유니폼',
  teamBattleArena: 'Team Battle Arena',
  otherworld: '아더월드',
  timeline: '타임라인',
  db: '캐릭터 DB',
  myCharacters: '나의 캐릭터',
  calculator: '데미지 계산기',
  analysis: '통계 / 분석',
  record: '내 기록',
  userScores: '사용자 랭킹',
  board: '게시판',
  admin: '관리자 콘솔',
  guide: '캐릭터 가이드',
};

const pveSections: Section[] = ['worldBoss', 'allianceBattle', 'zombieSurvival', 'shadowland'];

const pvpSections: Section[] = ['teamBattleArena', 'otherworld', 'timeline'];

const accountSections: Section[] = ['accountCards', 'accountXSwords', 'accountTeamUps', 'ctpInventory', 'artifactInventory', 'emblemInventory', 'shieldArchive'];

export const topNavigation: Array<{ label: string; section: Section; sections?: Section[] }> = [
  { label: '카드', section: 'accountCards' },
  { label: 'X-소드', section: 'accountXSwords' },
  { label: '팀업', section: 'accountTeamUps' },
  { label: 'CTP', section: 'ctpInventory' },
  { label: 'Artifact', section: 'artifactInventory' },
  { label: 'Emblem', section: 'emblemInventory' },
  { label: '쉴드 아카이브', section: 'shieldArchive' },
  { label: 'PVE', section: 'worldBoss', sections: pveSections },
  { label: 'PVP', section: 'teamBattleArena', sections: pvpSections },
  { label: '캐릭터 DB', section: 'db' },
  { label: '나의 캐릭터', section: 'myCharacters' },
  { label: '통계', section: 'analysis' },
  { label: '기록', section: 'record' },
  { label: '계산기', section: 'calculator' },
];

export const searchableSections = (Object.entries(titles) as Array<[Section, string]>).filter(([section]) => section !== 'admin');

export const searchAliases: Partial<Record<Section, string>> = {
  worldBoss: '월드보스 월보',
  accountXSwords: '엑스소드 엑소',
  accountTeamUps: '팀업 컬렉션',
  ctpInventory: 'CTP 인벤토리 씨티피 인벤토리',
  artifactInventory: '아티팩트 아티팩트 인벤토리',
  emblemInventory: '엠블럼 엠블렘 컬렉션 어메이징 스파이더맨 아이언맨 쉴드 인크레더블 헐크스 헐크 WBL+',
  shieldArchive: '실드 아카이브 Shield Archive 천성',
  teamBattleArena: '팀배틀 아레나',
  allianceBattle: '얼라이언스 배틀 극한 레전드 얼극 얼레',
  zombieSurvival: '좀서 Zombie Survival',
  shadowland: '섀랜 쉐도우랜드 쉐랜 Shadowland',
  tierList: 'PVE 티어리스트 PVP 티어리스트 Tier List',
};

export function sectionGroup(section: Section) {
  if (accountSections.includes(section) || section === 'db' || section === 'myCharacters' || section === 'guide') return '캐릭터 정보';
  if (pveSections.includes(section)) return 'PVE';
  if (pvpSections.includes(section)) return 'PVP';
  return 'MFF DATA HUB';
}
