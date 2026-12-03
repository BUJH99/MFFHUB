

export type AccountStatKey =
  | 'allBasicAttack'
  | 'physicalAttack'
  | 'energyAttack'
  | 'maxHp'
  | 'cooldownDuration'
  | 'ignoreDefense'
  | 'ignoreDodge'
  | 'criticalRate'
  | 'criticalDamage'
  | 'attackSpeed'
  | 'allBasicDefense'
  | 'physicalDefense'
  | 'energyDefense'
  | 'dodge'
  | 'recoveryRate'
  | 'movementSpeed'
  | 'debuffDuration'
  | 'fireResist'
  | 'coldResist'
  | 'lightningResist'
  | 'poisonResist'
  | 'mindResist'
  | 'allResistances'
  | 'concentration'
  | 'elementalDamage'
  | 'instinctAttack'
  | 'pierce'
  | 'physicalDamageTakenDecrease'
  | 'energyDamageTakenDecrease'
  | 'pierceDamageTakenDecrease';

export type StatBlock = Partial<Record<AccountStatKey, number>>;

export type ComicCardType = 'Premium' | 'Normal' | 'Semi-Premium' | 'Chest Semi-Premium' | 'Rare' | 'Rare?' | 'Support' | 'Event';

export type ComicCardDefinition = {
  id: string;
  name: string;
  type: ComicCardType;
  fixedStats: string[];
  optionalStats: Record<'stat4' | 'stat5' | 'stat6', string[]> & { stat3?: string[] };
  sourceImageUrl: string;
  localImageUrl?: string;
  sourceUrl: string;
  note: string;
};

export type EquippedComicCard = {
  cardId: string;
  quality: number;
  craftedStars: number;
  blueStars: number;
  attackContribution: number;
  pierce: number;
  selectedOptions: string[];
  stats: StatBlock;
  priority: 'core' | 'upgrade' | 'replace';
};

export type XSwordElementId = 'strength' | 'intelligence' | 'judgement' | 'psionic' | 'stamina' | 'dexterity';

export type XSwordElement = {
  id: XSwordElementId;
  name: string;
  koreanName: string;
  colorName: string;
  colorClass: string;
  statKey: AccountStatKey;
  statLabel: string;
  levelValues: number[];
  sourceImageUrl: string;
};

export type EquippedXSword = {
  id: string;
  elementId: XSwordElementId;
  level: number;
  runes: XSwordElementId[];
  optionStats: StatBlock;
  quality: 'shaping' | 'sharpening' | 'refining' | 'honing';
  note: string;
};

export type TeamUpCollectionTheme = {
  id: string;
  name: string;
  targetHeroIds: string[];
  targetHeroes: string[];
  iconImageUrl: string;
  sourceUrl: string;
  recommendedOptions: string[];
};

export type TeamUpOptionId =
  | 'all-basic-attack'
  | 'physical-attack'
  | 'energy-attack'
  | 'critical-damage'
  | 'attack-speed'
  | 'skill-cooldown'
  | 'ignore-defense'
  | 'ignore-dodge'
  | 'dodge'
  | 'max-hp'
  | 'pierce'
  | 'basic-damage'
  | 'damage-reduction';

export type TeamUpOptionDefinition = {
  id: TeamUpOptionId;
  label: string;
  shortLabel: string;
};

export type UserTeamUpCollection = {
  themeId: string;
  completedSteps: number;
  collectionLevel: number;
  optionLevel: number;
  selectedOptions: Array<TeamUpOptionId | null>;
  appliedOption: string;
  stats: StatBlock;
  tokenProgress: number;
  tokenGoal: number;
  status: 'active' | 'farm' | 'locked';
};

export type TeamUpLevelEffect = {
  level: number;
  allBasicAttack: number;
  pierce: number;
  attackIncrease: number;
  pierceIncrease: number;
};
