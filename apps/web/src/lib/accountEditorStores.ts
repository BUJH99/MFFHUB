import { createBrowserStore } from './browserStore';
import { createDefaultCardSlots, normalizeCardSlots } from './comicCardEditor';
import { createDefaultXSwordSlots, normalizeXSwordSlots } from './xSwordEditor';
import { createDefaultTeamUpCollections, normalizeTeamUpCollections } from './teamUpEditor';

export const comicCardStore = createBrowserStore({
  storageKey: 'mff-data-hub:comic-card-editor:v1',
  cookieKey: 'mff_comic_card_editor_v1',
  hashKey: 'cards',
  createDefault: createDefaultCardSlots,
  normalize: normalizeCardSlots,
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
