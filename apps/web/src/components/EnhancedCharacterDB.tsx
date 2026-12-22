'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { catalogCharacters, type CatalogCharacter } from '@mff-data-hub/data';
import { accountStorage, subscribeAccountData } from '@/lib/accountStorage';
import { isMyCharacterOwned, myCharacterStorageKey, normalizeMyBuild, readStoredMyBuilds, type MyCharacterBuild, type StoredMyCharacterBuild } from '@/lib/myCharacterBuild';
import { subscribePersonalDataScope } from '@/lib/personalDataScope';
import { migrateLegacySeasonOwnership, seasonUniformOwnershipStorageKey } from '@/lib/seasonUniforms';
import { CharacterCatalogRegister } from './CharacterCatalogRegister';
import { MyCharactersLedger } from './MyCharactersLedger';

type Props = {
  selectedId?: string;
  onSelect?: (id: string) => void;
  onSelectCatalog?: (character: CatalogCharacter) => void;
  mode?: 'catalog' | 'my';
  openEditorToken?: number;
  onEditorRequestHandled?: () => void;
};

type StoredBuilds = Record<string, StoredMyCharacterBuild>;

const characterById = new Map(catalogCharacters.map((character) => [character.id, character]));
const defaultBuilds = new Map<string, MyCharacterBuild>();
const normalizedBuilds = new WeakMap<StoredMyCharacterBuild, MyCharacterBuild>();

/** Stored builds are never mutated, so an unchanged one keeps its normalized object and its table row does not render again. */
function buildFor(character: CatalogCharacter, stored?: StoredMyCharacterBuild) {
  const known = stored ? normalizedBuilds.get(stored) : defaultBuilds.get(character.id);
  if (known) return known;
  const build = normalizeMyBuild(character, stored);
  if (stored) normalizedBuilds.set(stored, build);
  else defaultBuilds.set(character.id, build);
  return build;
}

function MyCharactersDatabase({ selectedId, onSelect, openEditorToken = 0, onEditorRequestHandled }: Props) {
  const [stored, setStored] = useState<StoredBuilds>({});
  const [revision, setRevision] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const lastPersisted = useRef<string | null>(null);
  const storedRef = useRef(stored);
  storedRef.current = stored;
  const builds = useMemo(() => new Map(catalogCharacters.map((character) => [character.id, buildFor(character, stored[character.id])])), [stored]);
  const owned = useMemo(() => new Set(catalogCharacters.filter((character) => isMyCharacterOwned(character, stored[character.id])).map((character) => character.id)), [stored]);

  useEffect(() => {
    const hydrate = () => {
      migrateLegacySeasonOwnership();
      const restored = readStoredMyBuilds();
      lastPersisted.current = JSON.stringify(restored);
      setStored(restored);
      setRevision((current) => current + 1);
      setLoaded(true);
      setSaveFailed(false);
    };
    hydrate();
    const unsubscribeData = subscribeAccountData([myCharacterStorageKey, seasonUniformOwnershipStorageKey], hydrate);
    // Season page ownership saved before the merge joins the builds once this account's cloud data is in.
    const unsubscribeScope = subscribePersonalDataScope(() => { if (migrateLegacySeasonOwnership()) hydrate(); });
    return () => { unsubscribeData(); unsubscribeScope(); };
  }, []);

  const persist = useCallback(() => {
    try {
      const raw = JSON.stringify(stored);
      accountStorage.setItem(myCharacterStorageKey, raw);
      lastPersisted.current = raw;
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
    }
  }, [stored]);

  useEffect(() => {
    if (loaded && JSON.stringify(stored) !== lastPersisted.current) persist();
  }, [loaded, persist, stored]);

  /** Editing any value also checks the base uniform, so the character becomes owned. */
  const change = (id: string, patch: Partial<MyCharacterBuild>) => {
    const character = characterById.get(id);
    if (character) setStored((current) => ({ ...current, [id]: { ...buildFor(character, current[id]), owned: true, ...patch } }));
  };
  const capture = (id: string) => {
    const before = storedRef.current[id];
    return () => setStored((current) => {
      const next = { ...current };
      if (before) next[id] = before;
      else delete next[id];
      return next;
    });
  };

  return <MyCharactersLedger builds={builds} owned={owned} revision={revision} saveState={!loaded ? 'loading' : saveFailed ? 'error' : 'saved'} onChange={change} onCapture={capture} onRetrySave={persist}
    onSelect={onSelect} openId={selectedId} openToken={openEditorToken} onOpenHandled={onEditorRequestHandled} />;
}

export function EnhancedCharacterDB(props: Props) {
  return props.mode === 'my'
    ? <MyCharactersDatabase {...props} />
    : <CharacterCatalogRegister selectedId={props.selectedId} onSelect={props.onSelect} onSelectCatalog={props.onSelectCatalog} />;
}
