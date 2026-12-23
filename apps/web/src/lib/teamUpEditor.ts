import {
  getTeamUpLevelStats,
  teamUpCollectionThemes,
  teamUpLevelEffects,
  teamUpOptionDefinitions,
  userTeamUpCollections,
  type TeamUpCollectionTheme,
  type TeamUpOptionId,
  type UserTeamUpCollection,
} from '@mff-data-hub/account';

export type EditableTeamUpCollection = UserTeamUpCollection;

const teamUpMaxLevel = teamUpLevelEffects[teamUpLevelEffects.length - 1]?.level ?? 18;
export const teamUpMaxOptionLevel = 10;
const teamUpEffectLabel = '모든 공격력 / 추가 관통 피해';
const teamUpOptionIds = new Set<TeamUpOptionId>(teamUpOptionDefinitions.map((option) => option.id));

export function clampTeamUpLevel(value: unknown) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.min(teamUpMaxLevel, Math.max(0, Math.round(number)));
}

export function clampTeamUpOptionLevel(value: unknown) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.min(teamUpMaxOptionLevel, Math.max(0, Math.round(number)));
}

const seededTeamUpCollectionsByThemeId = new Map(userTeamUpCollections.map((collection) => [collection.themeId, collection]));

function createEmptyTeamUpCollection(theme: TeamUpCollectionTheme): UserTeamUpCollection {
  return {
    themeId: theme.id,
    completedSteps: 0,
    collectionLevel: 0,
    optionLevel: 0,
    selectedOptions: Array<TeamUpOptionId | null>(teamUpMaxOptionLevel).fill(null),
    appliedOption: teamUpEffectLabel,
    stats: {},
    tokenProgress: 0,
    tokenGoal: 0,
    status: 'locked',
  };
}

function normalizeSelectedOptions(value: unknown, fallback: Array<TeamUpOptionId | null>) {
  const options = Array.isArray(value) ? value : [];

  return Array.from({ length: teamUpMaxOptionLevel }, (_, index): TeamUpOptionId | null => {
    const option = options[index];
    if (option === null) return null;
    if (typeof option === 'string' && teamUpOptionIds.has(option as TeamUpOptionId)) return option as TeamUpOptionId;
    return index in options ? null : fallback[index] ?? null;
  });
}

function getDefaultTeamUpCollections() {
  return teamUpCollectionThemes.map((theme) => seededTeamUpCollectionsByThemeId.get(theme.id) ?? createEmptyTeamUpCollection(theme));
}

function normalizeTeamUpCollection(value: unknown, fallback: UserTeamUpCollection): EditableTeamUpCollection {
  const raw = value && typeof value === 'object'
    ? value as Partial<UserTeamUpCollection>
    : {};
  const collectionLevel = clampTeamUpLevel(raw.collectionLevel ?? fallback.collectionLevel);
  const hasSavedOptions = Array.isArray(raw.selectedOptions);
  const optionLevel = clampTeamUpOptionLevel(hasSavedOptions ? raw.optionLevel : fallback.optionLevel);
  const selectedOptions = normalizeSelectedOptions(raw.selectedOptions, fallback.selectedOptions)
    .map((optionId, index) => (index < optionLevel ? optionId : null));
  const completedSteps = collectionLevel;
  const unlockedStatus = fallback.status === 'locked' ? 'farm' : fallback.status;

  return {
    ...fallback,
    collectionLevel,
    optionLevel,
    selectedOptions,
    completedSteps,
    appliedOption: teamUpEffectLabel,
    stats: getTeamUpLevelStats(collectionLevel),
    status: collectionLevel > 0 ? unlockedStatus : 'locked',
  };
}

export function createDefaultTeamUpCollections(): EditableTeamUpCollection[] {
  return getDefaultTeamUpCollections().map((collection) => normalizeTeamUpCollection(collection, collection));
}

export function normalizeTeamUpCollections(value: unknown): EditableTeamUpCollection[] {
  const defaults = getDefaultTeamUpCollections();
  if (!Array.isArray(value)) return createDefaultTeamUpCollections();

  const byThemeId = new Map(
    value
      .filter((item): item is Partial<UserTeamUpCollection> => Boolean(item) && typeof item === 'object')
      .map((item) => [item.themeId, item]),
  );

  return defaults.map((fallback, index) => {
    const raw = byThemeId.get(fallback.themeId) ?? value[index];
    return normalizeTeamUpCollection(raw, fallback);
  });
}

export function updateTeamUpCollectionLevel(collections: EditableTeamUpCollection[], collectionIndex: number, collectionLevel: unknown) {
  const defaults = getDefaultTeamUpCollections();

  return normalizeTeamUpCollections(
    collections.map((collection, index) => (
      index === collectionIndex
        ? { ...collection, collectionLevel: clampTeamUpLevel(collectionLevel) }
        : collection
    )).map((collection, index) => ({
      ...collection,
      themeId: defaults[index]?.themeId ?? collection.themeId,
    })),
  );
}

export function updateTeamUpOptionLevel(collections: EditableTeamUpCollection[], collectionIndex: number, optionLevel: unknown) {
  return normalizeTeamUpCollections(
    collections.map((collection, index) => (
      index === collectionIndex
        ? { ...collection, optionLevel: clampTeamUpOptionLevel(optionLevel) }
        : collection
    )),
  );
}

export function updateTeamUpOption(
  collections: EditableTeamUpCollection[],
  collectionIndex: number,
  optionIndex: number,
  optionId: TeamUpOptionId | null,
) {
  if (optionIndex < 0 || optionIndex >= teamUpMaxOptionLevel) return normalizeTeamUpCollections(collections);

  return normalizeTeamUpCollections(
    collections.map((collection, index) => {
      if (index !== collectionIndex || optionIndex >= collection.optionLevel) return collection;

      return {
        ...collection,
        selectedOptions: collection.selectedOptions.map((current, currentIndex) => {
          if (currentIndex === optionIndex) return optionId;
          return optionId !== null && current === optionId ? null : current;
        }),
      };
    }),
  );
}
