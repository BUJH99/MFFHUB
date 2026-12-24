import { catalogCharacters, type CatalogArtifact, type CatalogCharacter } from '@mff-data-hub/data';
import { catalogArtifactStars } from './characterCatalog';
import { getRosterForCharacter, hasMyArtifact, type StoredMyCharacterBuild } from './myCharacterBuild';
import { clampInteger } from './valueGuards';

export const artifactCategories = [
  { value: 'team', label: '팀 버프' },
  { value: 'undying', label: '불굴' },
  { value: 'revive', label: '부활' },
  { value: 'reflect', label: '반사' },
  { value: 'personal', label: '개인 버프' },
] as const;

export const artifactStatuses = [
  { value: 'owned', label: '보유' },
  { value: 'missing', label: '미보유' },
] as const;

export type ArtifactCategory = typeof artifactCategories[number]['value'];
export type ArtifactStatus = typeof artifactStatuses[number]['value'];
export type ArtifactRecord = { grade: number; status: ArtifactStatus };

export type ArtifactCatalogEntry = {
  character: CatalogCharacter;
  artifact: CatalogArtifact;
  category: ArtifactCategory;
  searchText: string;
  defaultGrade: number;
};

/** Whether any effect reaches teammates (전체 or attribute-limited allies) rather than only its owner. */
export function artifactBuffsTeam(effects: readonly string[]): boolean {
  return /\bapplies to:[^\n]*(?:\ballies\b|\bteam members\b)|적용 대상:[^\n]*(?:팀원|아군)/i.test(effects.join('\n'));
}

export function classifyArtifact(effects: readonly string[]): ArtifactCategory {
  const text = effects.join('\n');
  if (/\brevives?\s+with\b|\bresurrects?\s+with\b|부활하/i.test(text)) return 'revive';
  if (/HP does not drop to 1 or below|HP (?:will not|cannot) drop below 1|불굴|생명력이 1 이하로 떨어지지/i.test(text)) return 'undying';
  if (/\breflects?\s+(?:a portion of|\d+(?:\.\d+)?%)|받은 피해.{0,30}반사/i.test(text)) return 'reflect';
  if (artifactBuffsTeam(effects)) return 'team';
  return 'personal';
}

export function normalizeArtifactSearch(value: string) {
  return value.normalize('NFKC').toLocaleLowerCase('ko-KR').replace(/\s+/g, '');
}

export const artifactCatalog: ArtifactCatalogEntry[] = catalogCharacters.flatMap((character) => {
  const artifact = character.artifact;
  if (!artifact) return [];
  return [{
    character,
    artifact,
    category: classifyArtifact(artifact.effects),
    searchText: [character.name, character.id, artifact.name, artifact.skill].map(normalizeArtifactSearch).join('|'),
    defaultGrade: getRosterForCharacter(character)?.artifactStars ?? 0,
  }];
});

export function getArtifactRecord(entry: ArtifactCatalogEntry, stored?: StoredMyCharacterBuild): ArtifactRecord {
  const grade = clampInteger(stored?.artifactStars, entry.defaultGrade, 0, 6);
  return { grade, status: hasMyArtifact({ artifactStars: grade, artifactOwned: stored?.artifactOwned }) ? 'owned' : 'missing' };
}

export const artifactMemoMaxLength = 100;

export function getArtifactMemo(stored?: StoredMyCharacterBuild) {
  return typeof stored?.artifactMemo === 'string' ? stored.artifactMemo : '';
}

/** Stores a single-line memo with the build; an empty memo removes the field. */
export function updateArtifactMemo(stored: StoredMyCharacterBuild | undefined, memo: string): StoredMyCharacterBuild {
  const value = memo.replace(/\s+/g, ' ').trim().slice(0, artifactMemoMaxLength);
  const next: StoredMyCharacterBuild = { ...stored };
  delete next.artifactMemo;
  return value ? { ...next, artifactMemo: value } : next;
}

export function updateArtifactRecord(stored: StoredMyCharacterBuild | undefined, record: ArtifactRecord): StoredMyCharacterBuild {
  if (record.status === 'missing') {
    return { ...stored, artifactStars: 0, artifactOwned: undefined, artifactEquipped: undefined };
  }
  if (record.grade === 0) return { ...stored, artifactStars: 0, artifactOwned: true };
  const grade = catalogArtifactStars.find((star) => star === record.grade)
    ?? ((record.grade === 1 || record.grade === 2) && record.grade === stored?.artifactStars ? stored.artifactStars : undefined);
  if (!grade) return { ...stored };
  return { ...stored, artifactStars: grade, artifactOwned: undefined };
}
