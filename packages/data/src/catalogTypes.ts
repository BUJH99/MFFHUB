export type CatalogCombatType = 'Combat' | 'Blast' | 'Speed' | 'Universal' | 'Unknown';
export type CatalogSide = 'Hero' | 'Villain' | 'Neutral' | 'Unknown';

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

