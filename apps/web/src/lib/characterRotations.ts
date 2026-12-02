import { accountStorage } from '@/lib/accountStorage';
import type { CatalogUniform } from '@mff-data-hub/data';
import { readStoredJson } from './browserStorage';
import { isRecord } from './valueGuards';

export const rotationStorageKey = 'mff-data-hub:character-rotations:v1';
export const rotationTextLimits = { normalRotation: 200, enhancedRotation: 200, timingNotes: 2000 } as const;

export type RotationDraft = {
  normalRotation: string;
  enhancedRotation: string;
  timingNotes: string;
};

export type CharacterRotationEntry = RotationDraft & {
  characterId: string;
  uniformName: string;
  portraitId?: string;
  baseCharacter: boolean;
  updatedAt: string;
};

export type CharacterRotationStore = Record<string, CharacterRotationEntry>;
type RotationAppearance = Pick<CatalogUniform, 'name' | 'portraitId' | 'baseCharacter'>;
const draftFields = Object.keys(rotationTextLimits) as Array<keyof RotationDraft>;
const malformedStorageMessage = '저장된 로테이션 데이터의 형식을 확인해주세요. 기존 내용을 보호하기 위해 저장하지 않았습니다.';

function normalizedName(name: string) {
  return name.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}

/** Portrait identity survives catalogue reordering and renamed uniforms; base forms use a fixed sentinel. */
export function rotationKey(characterId: string, uniform: RotationAppearance) {
  const id = characterId.trim();
  if (!id) throw new Error('캐릭터 정보가 올바르지 않습니다.');
  if (uniform.baseCharacter) return JSON.stringify([id, 'base']);
  const portraitId = uniform.portraitId?.trim();
  if (portraitId) return JSON.stringify([id, 'portrait', portraitId]);
  const name = normalizedName(uniform.name);
  if (!name) throw new Error('유니폼 정보가 올바르지 않습니다.');
  // A JSON tuple avoids collisions between delimiters and user/source-provided names.
  return JSON.stringify([id, 'name', name]);
}

/** Recover bounded text from saved entries or session drafts without parsing skill notation. */
export function normalizeRotationDraft(value: unknown): RotationDraft {
  const record = isRecord(value) ? value : {};
  return {
    normalRotation: typeof record.normalRotation === 'string' ? record.normalRotation.slice(0, rotationTextLimits.normalRotation) : '',
    enhancedRotation: typeof record.enhancedRotation === 'string' ? record.enhancedRotation.slice(0, rotationTextLimits.enhancedRotation) : '',
    timingNotes: typeof record.timingNotes === 'string' ? record.timingNotes.slice(0, rotationTextLimits.timingNotes) : '',
  };
}

function normalizeEntry(value: unknown): CharacterRotationEntry | undefined {
  if (!isRecord(value) || typeof value.characterId !== 'string' || !value.characterId.trim()
    || typeof value.uniformName !== 'string' || !value.uniformName.trim()) return undefined;
  return {
    characterId: value.characterId.trim(),
    uniformName: value.uniformName,
    portraitId: typeof value.portraitId === 'string' && value.portraitId.trim() ? value.portraitId.trim() : undefined,
    baseCharacter: value.baseCharacter === true,
    ...normalizeRotationDraft(value),
    updatedAt: typeof value.updatedAt === 'string' && Number.isFinite(Date.parse(value.updatedAt)) ? value.updatedAt : '',
  };
}

function appearanceForEntry(entry: CharacterRotationEntry): RotationAppearance {
  return { name: entry.uniformName, portraitId: entry.portraitId, baseCharacter: entry.baseCharacter };
}

/** Keep valid unknown characters: catalogue removals or updates must not erase personal notes. */
export function normalizeCharacterRotations(value: unknown): CharacterRotationStore {
  if (!isRecord(value)) return {};
  const store: CharacterRotationStore = {};
  for (const candidate of Object.values(value)) {
    const entry = normalizeEntry(candidate);
    if (!entry) continue;
    const key = rotationKey(entry.characterId, appearanceForEntry(entry));
    const previous = store[key];
    if (!previous || Date.parse(entry.updatedAt) >= Date.parse(previous.updatedAt) || !previous.updatedAt) store[key] = entry;
  }
  return store;
}

export function readCharacterRotations(): CharacterRotationStore {
  return normalizeCharacterRotations(readStoredJson(rotationStorageKey));
}

export function getCharacterRotation(store: CharacterRotationStore, characterId: string, uniform: RotationAppearance) {
  const exact = store[rotationKey(characterId, uniform)];
  if (exact) return exact;
  // An older catalogue can lack portrait IDs. Restore its name-based entry when an ID becomes available.
  if (!uniform.baseCharacter && uniform.portraitId?.trim()) {
    const nameEntry = store[rotationKey(characterId, { name: uniform.name })];
    if (nameEntry && !nameEntry.portraitId && !nameEntry.baseCharacter) return nameEntry;
  }
  return undefined;
}

export function rotationDraft(entry?: CharacterRotationEntry): RotationDraft {
  return normalizeRotationDraft(entry);
}

export function isRotationDraftChanged(draft: RotationDraft, entry?: CharacterRotationEntry) {
  const saved = rotationDraft(entry);
  return draftFields.some((field) => draft[field] !== saved[field]);
}

function isLosslessEntry(key: string, value: unknown) {
  if (!isRecord(value)) return false;
  const entry = normalizeEntry(value);
  if (!entry || typeof value.baseCharacter !== 'boolean' || !entry.updatedAt) return false;
  if (value.portraitId !== undefined && (typeof value.portraitId !== 'string' || !value.portraitId.trim())) return false;
  if (draftFields.some((field) => typeof value[field] !== 'string' || value[field].length > rotationTextLimits[field])) return false;
  return key === rotationKey(entry.characterId, appearanceForEntry(entry));
}

function readStoreForSave(): CharacterRotationStore {
  if (typeof window === 'undefined') throw new Error('로테이션은 브라우저에서 저장할 수 있습니다.');
  let raw: string | null;
  try { raw = accountStorage.getItem(rotationStorageKey); }
  catch { throw new Error('기존 로테이션을 읽을 수 없어 저장하지 않았습니다. 브라우저 저장 권한을 확인해주세요.'); }
  if (raw === null) return {};
  let parsed: unknown;
  try { parsed = JSON.parse(raw); }
  catch { throw new Error(malformedStorageMessage); }
  if (!isRecord(parsed) || Object.entries(parsed).some(([key, value]) => !isLosslessEntry(key, value))) throw new Error(malformedStorageMessage);
  // Keep unknown metadata on otherwise valid entries when writing another appearance.
  return parsed as CharacterRotationStore;
}

/** Called only by explicit Save. Reading the latest store preserves unrelated edits from other tabs. */
export function saveCharacterRotation(characterId: string, uniform: RotationAppearance, draft: RotationDraft): CharacterRotationStore {
  if (!uniform.name.trim()) throw new Error('유니폼 정보가 올바르지 않습니다.');
  if (draftFields.some((field) => typeof draft[field] !== 'string' || draft[field].length > rotationTextLimits[field])) {
    throw new Error('일반·강화 로테이션은 각각 200자, 타이밍 메모는 2,000자까지 입력할 수 있습니다.');
  }
  const key = rotationKey(characterId, uniform);
  const current = readStoreForSave();
  const entry: CharacterRotationEntry = {
    characterId: characterId.trim(),
    uniformName: uniform.name,
    portraitId: uniform.portraitId?.trim() || undefined,
    baseCharacter: Boolean(uniform.baseCharacter),
    ...normalizeRotationDraft(draft),
    updatedAt: new Date().toISOString(),
  };
  const next = { ...current, [key]: entry };
  const prior = getCharacterRotation(current, characterId, uniform);
  if (prior && !prior.portraitId && !prior.baseCharacter && uniform.portraitId?.trim()) {
    delete next[rotationKey(characterId, { name: prior.uniformName })];
  }
  try { accountStorage.setItem(rotationStorageKey, JSON.stringify(next)); }
  catch { throw new Error('로테이션을 저장하지 못했습니다. 브라우저 저장 공간과 권한을 확인해주세요.'); }
  return next;
}
