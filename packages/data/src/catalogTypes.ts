export type CatalogCombatType = 'Combat' | 'Blast' | 'Speed' | 'Universal' | 'Unknown';
export type CatalogSide = 'Hero' | 'Villain' | 'Neutral' | 'Unknown';

export type CatalogSkillKind = 'leader' | 'passive' | 'uniform';
/** One effect as THANO$VIB$ publishes it: ability code + English sentence. */
export type CatalogSkillEffect = { code?: number; text: string; duration?: number };
/** Effects that share a target and activation. "first effect / second effect" in `target` count this stage's effects. */
export type CatalogSkillStage = { target?: string; activation?: string; effects: CatalogSkillEffect[] };
export type CatalogSkill = { kind: CatalogSkillKind; name: string; cooldown?: number | string; stages: CatalogSkillStage[] };

export type CatalogUniform = {
  name: string;
  portraitId?: string;
  baseCharacter?: boolean;
  imageUrl?: string;
  sourceImageUrl?: string;
  acquisition?: string;
  release?: string;
  type?: CatalogCombatType;
  side?: CatalogSide;
  gender?: string;
  species?: string;
  tags?: string[];
  leader?: string[];
  passive?: string[];
  uniformEffect?: string[];
  /** Structured leader / passive / uniform skills. The runtime JSON stores only this; the text rows above are derived on load. */
  skills?: CatalogSkill[];
};

export type CatalogArtifact = {
  name: string;
  skill: string;
  imageUrl?: string;
  sourceImageUrl?: string;
  pve?: 'Low' | 'Medium' | 'High';
  pvp?: 'Low' | 'Medium' | 'High';
  effects: string[];
};

export type CatalogCharacter = {
  id: string;
  name: string;
  imageUrl: string;
  type: CatalogCombatType;
  side: CatalogSide;
  tags: string[];
  artifact?: CatalogArtifact;
  uniforms: CatalogUniform[];
  sourceStatus: 'synced' | 'manual' | 'placeholder';
};

