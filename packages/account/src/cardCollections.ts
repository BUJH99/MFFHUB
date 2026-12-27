import type { AccountStatKey } from './types';

/** 카드 컬렉션: owning every card of a set at Mythic rank adds a permanent account effect.
    Names, effects and card order were read from the in-game list; `cardIds` are catalogue ids matched to the covers shown there. */
export type CardCollection = { id: string; name: string; stat: AccountStatKey; value: number; cardIds: readonly string[] };

export const cardCollections: readonly CardCollection[] = [
  { id: 'secret-wars', name: '시크릿 워즈', stat: 'maxHp', value: 3, cardIds: ['modokassassin1', 'captainmarvelandthecarolcorps2', 'armorwars1', '1602witchhunterangela1', 'thors2keownvariant'] },
  { id: 'doctor-strange', name: '닥터 스트레인지', stat: 'allBasicAttack', value: 4, cardIds: ['doctorstrange201810', 'doctorstrange20235', 'doctorstrangetheoath2', 'doctorstrange20182', 'doctorstrangedamnation20184'] },
  { id: 'anniversary-7', name: '마블 퓨처파이트 7주년', stat: 'movementSpeed', value: 1, cardIds: ['futurefightfirstslunasnowcoaxvariant'] },
  { id: 'what-if', name: '왓 이프?', stat: 'maxHp', value: 4, cardIds: ['whatifthepunisher20181', 'whatifmagik20181', 'whatifghostrider20181', 'whatifspiderman20181', 'whatifthor20181'] },
  { id: 'anniversary-8', name: '마블 퓨처파이트 8주년', stat: 'attackSpeed', value: 1, cardIds: ['tigerdivision20221artgermvariant'] },
  { id: 'anniversary-6', name: '마블 퓨처파이트 6주년', stat: 'allBasicDefense', value: 1, cardIds: ['agentsofatlas20191youngvariant'] },
  { id: 'anniversary-5', name: '마블 퓨처파이트 5주년', stat: 'dodge', value: 1, cardIds: ['waroftherealmsnewagentsofatlas'] },
  { id: 'anniversary-4', name: '마블 퓨처파이트 4주년', stat: 'recoveryRate', value: 1, cardIds: ['marvelfuturefight2'] },
  { id: 'anniversary-3', name: '마블 퓨처파이트 3주년', stat: 'debuffDuration', value: 1, cardIds: ['marvelfuturefight1'] },
  { id: 'future-fight-firsts', name: '퓨처파이트 퍼스트', stat: 'attackSpeed', value: 3, cardIds: ['futurefightfirstslunasnow', 'futurefightfirstscrescentandio', 'futurefightfirstswhitefox'] },
  { id: 'monsters-unleashed', name: '몬스터즈 언리쉬드!', stat: 'allBasicAttack', value: 5, cardIds: ['monstersunleashed20174', 'monstersunleashed20172', 'monstersunleashed20171', 'monstersunleashed20173', 'monstersunleashed20175'] },
  { id: 'black-panther', name: '블랙 팬서', stat: 'criticalDamage', value: 3, cardIds: ['blackpanther35', 'blackpanther166'] },
  { id: 'anniversary-11', name: '마블 퓨처파이트 11주년', stat: 'energyAttack', value: 1, cardIds: ['marvelrivalsinfinitycomic202419'] },
  { id: '1872', name: '1872', stat: 'movementSpeed', value: 3, cardIds: ['18721', '18721shanervariant'] },
  { id: 'secret-wars-2099', name: '시크릿 워즈: 2099', stat: 'allBasicDefense', value: 3, cardIds: ['secretwars20991limvariant', 'secretwars20991', 'secretwars209920152'] },
  { id: 'marvel-zombies', name: '마블 좀비스', stat: 'physicalDefense', value: 3, cardIds: ['marvelzombies2', 'marvelzombies2waltavariant'] },
  { id: 'loki', name: '로키', stat: 'dodge', value: 3, cardIds: ['loki20042', 'lokiagentofasgard17', 'loki20101'] },
  { id: 'black-widow', name: '블랙 위도우', stat: 'criticalRate', value: 3, cardIds: ['blackwidow20161', 'blackwidow20', 'blackwidow201610'] },
  { id: 'punisher', name: '퍼니셔', stat: 'recoveryRate', value: 3, cardIds: ['thepunisher19', 'punisherwarjournal20061', 'punisher200460'] },
  { id: 'unbelievable-gwenpool', name: '언빌리버블 그웬풀', stat: 'ignoreDefense', value: 3, cardIds: ['theunbelievablegwenpool20166', 'theunbelievablegwenpool20162', 'theunbelievablegwenpool20161', 'gwenpool20163', 'theunbelievablegwenpool201617'] },
  { id: 'ant-man-and-wasp', name: '앤트맨 & 와스프', stat: 'criticalDamage', value: 3, cardIds: ['antmanandthewasp20101', 'antman20151', 'avengerstheinitiative200720', 'antman20155', 'avengers199871'] },
  { id: 'clash-of-beliefs', name: '신념의 대립', stat: 'attackSpeed', value: 3, cardIds: ['ironman200414', 'captainamerica200424', 'captainamerica200422', 'ironman200413', 'civilwar20067'] },
  { id: 'avengers-origins', name: '어벤져스 오리진', stat: 'cooldownDuration', value: 3, cardIds: ['avengersoriginsantmanandthewasp20131', 'avengersoriginslukecage20131', 'avengersoriginsthor20111', 'avengersoriginsquicksilverandthescarletwitch20131', 'avengersoriginsvision20131'] },
  { id: 'amazing-spider-man', name: '어메이징 스파이더맨', stat: 'allBasicAttack', value: 3, cardIds: ['amazingspiderman1999653', 'amazingspiderman1999533', 'amazingspiderman1999535', 'amazingspiderman1999605', 'amazingspiderman1999674'] },
  { id: 'uncanny-avengers', name: '언캐니 어벤져스', stat: 'ignoreDodge', value: 3, cardIds: ['uncannyavengers201514', 'uncannyavengers201510', 'uncannyavengers20153', 'uncannyavengers201512', 'uncannyavengers20126'] },
  { id: 'civil-war', name: '시빌 워', stat: 'physicalAttack', value: 3, cardIds: ['civilwar20065', 'civilwar20063', 'civilwartheinitiative20071', 'civilwar20064', 'civilwarfrontline20069'] },
  { id: 'secret-wars-battleworld', name: '시크릿 워즈: 배틀월드', stat: 'debuffDuration', value: 3, cardIds: ['secretwarsbattleworld20153', 'secretwarsbattleworld20152', 'secretwarsbattleworld20151'] },
  { id: 'shield', name: 'S.H.I.E.L.D.', stat: 'energyAttack', value: 3, cardIds: ['shield20148', 'shield20146nycvariant', 'shield20141youngvariant', 'shield20147', 'shield201412'] },
  { id: 'guardians-of-the-galaxy', name: '가디언즈 오브 갤럭시', stat: 'energyDefense', value: 3, cardIds: ['drax20151', 'starlord20152', 'guardiansofthegalaxy20131', 'groot20155', 'annihilationronan20061'] },
  { id: 'anniversary-10', name: '마블 퓨처파이트 10주년', stat: 'maxHp', value: 1, cardIds: ['deathofdoctorstrangewhitefox20211'] },
  { id: 'fantastic-four-classic', name: '판타스틱 4 클래식', stat: 'energyAttack', value: 3, cardIds: ['fantasticfour19614', 'fantasticfour19615', 'fantasticfour196149', 'fantasticfour196146', 'fantasticfour196152'] },
  { id: 'marvel-zombies-return', name: '마블 좀비스 리턴', stat: 'allBasicAttack', value: 3, cardIds: ['marvelzombiesreturn20094', 'marvelzombiesreturn20092', 'marvelzombiesreturn20091', 'marvelzombiesreturn20093', 'marvelzombiesreturn20095'] },
  { id: 'anniversary-9', name: '마블 퓨처파이트 9주년', stat: 'physicalAttack', value: 1, cardIds: ['marvelsvoicesinfinitycomic202233'] },
  { id: 'war-of-kings', name: '워 오브 킹즈', stat: 'recoveryRate', value: 3, cardIds: ['warofkings20095', 'warofkings20093', 'warofkings20091', 'warofkings20094', 'warofkings20096'] },
  { id: 'art-book', name: '아트북', stat: 'allBasicAttack', value: 3, cardIds: ['guardiansofthegalaxy20137', 'captainamerica1968109', 'avengers196312', 'amazingspiderman201413', 'allnewalldifferentavengers20151'] },
];
