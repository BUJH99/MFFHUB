import { createBrowserStore } from './browserStore';
import { createDefaultCardCollection, normalizeCardCollection } from './cardCollection';
import { createDefaultCardSlots, normalizeCardSlots } from './comicCardEditor';
import { createDefaultXSwordSlots, normalizeXSwordSlots } from './xSwordEditor';
import { normalizeOtherworldEffects, type OtherworldEffect } from './otherworldEffects';
import { normalizeTeamBattleCosts, type TeamBattleCosts } from './teamBattleCost';
import { createDefaultShieldArchive, normalizeShieldArchive } from './shieldArchive';
import { createDefaultTeamUpCollections, normalizeTeamUpCollections } from './teamUpEditor';

export const comicCardStore = createBrowserStore({
  storageKey: 'mff-data-hub:comic-card-editor:v1',
  cookieKey: 'mff_comic_card_editor_v1',
  hashKey: 'cards',
  createDefault: createDefaultCardSlots,
  normalize: normalizeCardSlots,
});

/** Set 2 has its own key, so clients that only know set 1 can never overwrite it.
    It skips the cookie: one set is about 3.4 KB, close to the per-cookie limit and heavy on request headers. */
export const comicCardSecondStore = createBrowserStore({
  storageKey: 'mff-data-hub:comic-card-editor:v1:set-2',
  cookieKey: null,
  hashKey: 'cards2',
  createDefault: createDefaultCardSlots,
  normalize: normalizeCardSlots,
});

/** Card ownership at Mythic rank, shared by both card sets. */
export const cardCollectionStore = createBrowserStore({
  storageKey: 'mff-data-hub:card-collection:v1',
  cookieKey: null,
  hashKey: 'cardCollection',
  createDefault: createDefaultCardCollection,
  normalize: normalizeCardCollection,
});

export const xSwordStore = createBrowserStore({
  storageKey: 'mff-data-hub:x-sword-editor:v1',
  cookieKey: 'mff_x_sword_editor_v1',
  hashKey: 'swords',
  createDefault: createDefaultXSwordSlots,
  normalize: normalizeXSwordSlots,
});

export const teamUpStore = createBrowserStore({
  storageKey: 'mff-data-hub:team-up-editor:v1',
  cookieKey: 'mff_team_up_editor_v1',
  hashKey: 'teamUps',
  createDefault: createDefaultTeamUpCollections,
  normalize: normalizeTeamUpCollections,
});

export const shieldArchiveStore = createBrowserStore({
  storageKey: 'mff-data-hub:shield-archive:v1',
  cookieKey: null,
  hashKey: 'shieldArchive',
  createDefault: createDefaultShieldArchive,
  normalize: normalizeShieldArchive,
});

export const otherworldEffectStore = createBrowserStore<OtherworldEffect[]>({
  storageKey: 'mff-data-hub:otherworld-effects:v1',
  cookieKey: null,
  hashKey: 'otherworldEffects',
  createDefault: () => [],
  normalize: normalizeOtherworldEffects,
});

export const teamBattleCostStore = createBrowserStore<TeamBattleCosts>({
  storageKey: 'mff-data-hub:team-battle-costs:v1',
  cookieKey: null,
  hashKey: 'teamBattleCosts',
  createDefault: () => ({}),
  normalize: normalizeTeamBattleCosts,
});
