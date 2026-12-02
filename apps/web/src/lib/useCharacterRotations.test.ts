import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMemoryStorage } from '../test/memoryStorage';
import * as scopedStorage from './accountStorage';
import * as rotations from './characterRotations';
import type { useCharacterRotations } from './useCharacterRotations';

type HookResult = ReturnType<typeof useCharacterRotations>;
type Appearance = Parameters<typeof rotations.rotationKey>[1];
type Effect = () => void | (() => void);
const draftKey = 'mff-data-hub:character-rotation-drafts:v1';
const uniformA: Appearance = { name: 'First uniform', portraitId: 'hero-first', baseCharacter: false };
const uniformB: Appearance = { name: 'Second uniform', portraitId: 'hero-second', baseCharacter: false };
const source = readFileSync(new URL('./useCharacterRotations.ts', import.meta.url), 'utf8');
const output = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;

function createBrowser(localStorage = createMemoryStorage(), sessionStorage = createMemoryStorage()) {
  const listeners = new Map<string, Set<(event: unknown) => void>>();
  return {
    localStorage, sessionStorage,
    addEventListener(name: string, listener: (event: unknown) => void) {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name)!.add(listener);
    },
    removeEventListener(name: string, listener: (event: unknown) => void) { listeners.get(name)?.delete(listener); },
    dispatch(name: string, event: unknown = {}) { listeners.get(name)?.forEach((listener) => listener(event)); },
    listeners,
  };
}

// Run the actual hook against independent in-memory browser storage. The renderer
// implements only its React hook lifecycle; persistence and normalization are real.
function mountHook(browser = createBrowser(), initialCharacter = 'hero', initialUniform = uniformA, hydrate = true) {
  vi.stubGlobal('window', browser);
  scopedStorage.setAccountScope(null);
  const states: unknown[] = [];
  const refs: Array<{ current: unknown }> = [];
  const dependencies: unknown[][] = [];
  const cleanups: Array<(() => void) | undefined> = [];
  const effects: Array<() => void> = [];
  let stateIndex = 0;
  let refIndex = 0;
  let effectIndex = 0;
  let changed = false;
  let characterId = initialCharacter;
  let appearance = initialUniform;
  let result: HookResult;
  const exports: Record<string, unknown> = {};
  runInNewContext(output, {
    exports, window: browser,
    require: (name: string) => {
      if (name === './characterRotations') return rotations;
      if (name === '@/lib/accountStorage') return scopedStorage;
      if (name !== 'react') throw new Error(`Unexpected dependency: ${name}`);
      return {
        useState(initial: unknown) {
          const index = stateIndex++;
          if (!(index in states)) states[index] = typeof initial === 'function' ? initial() : initial;
          return [states[index], (value: unknown) => {
            const next = typeof value === 'function' ? value(states[index]) : value;
            if (!Object.is(next, states[index])) { states[index] = next; changed = true; }
          }];
        },
        useRef(initial: unknown) { const index = refIndex++; refs[index] ??= { current: initial }; return refs[index]; },
        useMemo: (factory: () => unknown) => factory(),
        useCallback: (callback: unknown) => callback,
        useEffect(effect: Effect, nextDependencies: unknown[]) {
          const index = effectIndex++;
          if (!dependencies[index] || nextDependencies.some((value, i) => !Object.is(value, dependencies[index][i]))) {
            dependencies[index] = [...nextDependencies];
            effects.push(() => { cleanups[index]?.(); cleanups[index] = effect() || undefined; });
          }
        },
      };
    },
  });
  const hook = exports.useCharacterRotations as typeof useCharacterRotations;
  const render = () => {
    for (let pass = 0; pass < 12; pass += 1) {
      changed = false;
      stateIndex = 0; refIndex = 0; effectIndex = 0;
      result = hook(characterId, appearance);
      if (hydrate) effects.splice(0).forEach((effect) => effect());
      if (!changed) return;
    }
    throw new Error('Hook did not settle.');
  };
  render();
  return {
    browser,
    get current() { return result; },
    act<T>(action: (current: HookResult) => T) { const value = action(result); render(); return value; },
    select(nextCharacter: string, nextUniform: Appearance) { characterId = nextCharacter; appearance = nextUniform; render(); },
    dispatch(name: string, event: unknown = {}) { browser.dispatch(name, event); render(); },
    hydrate() { hydrate = true; render(); },
    unmount() { cleanups.forEach((cleanup) => cleanup?.()); },
  };
}

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('character rotation editor lifecycle', () => {
  it('keeps typing session-only until explicit Save, then removes only the saved draft', () => {
    const hook = mountHook();
    const writes = vi.spyOn(scopedStorage.accountStorage, 'setItem');
    hook.act((current) => current.startEditing());
    hook.act((current) => current.updateDraft({ normalRotation: '3c4c5', enhancedRotation: '3c4c5c6', timingNotes: '5번의 이펙트를 확인한 뒤 취소' }));
    expect(hook.current.editing).toBe(true);
    expect(hook.current.dirty).toBe(true);
    expect(writes).not.toHaveBeenCalled();
    expect(JSON.parse(scopedStorage.accountSessionStorage.getItem(draftKey)!)[rotations.rotationKey('hero', uniformA)].normalRotation).toBe('3c4c5');
    expect(hook.act((current) => current.save())).toBe(true);
    expect(hook.current.entry?.normalRotation).toBe('3c4c5');
    expect(hook.current.entry?.timingNotes).toBe('5번의 이펙트를 확인한 뒤 취소');
    expect(hook.current.editing).toBe(false);
    expect(hook.current.dirty).toBe(false);
    expect(scopedStorage.accountSessionStorage.getItem(draftKey)).toBeNull();
    expect(writes).toHaveBeenCalledTimes(1);
    hook.unmount();
  });

  it('restores independent unfinished uniform drafts after selection, cancel, navigation and reload', () => {
    const hook = mountHook();
    hook.act((current) => current.startEditing());
    hook.act((current) => current.updateDraft({ normalRotation: 'first pending' }));
    hook.select('hero', uniformB);
    expect(hook.current.editing).toBe(false);
    hook.act((current) => current.startEditing());
    hook.act((current) => current.updateDraft({ timingNotes: 'second pending' }));
    hook.select('hero', uniformA);
    expect(hook.current.draft.normalRotation).toBe('first pending');
    hook.act((current) => current.cancel());
    expect(hook.current.editing).toBe(false);
    expect(hook.current.draft.normalRotation).toBe('');
    hook.select('hero', uniformB);
    expect(hook.current.draft.timingNotes).toBe('second pending');
    hook.unmount();
    const restored = mountHook(hook.browser, 'hero', uniformB);
    expect(restored.current.ready).toBe(true);
    expect(restored.current.editing).toBe(true);
    expect(restored.current.draft.timingNotes).toBe('second pending');
    expect(scopedStorage.accountStorage.getItem(rotations.rotationStorageKey)).toBeNull();
    restored.select('other-hero', uniformB);
    expect(restored.current.editing).toBe(false);
    restored.select('hero', uniformA);
    expect(restored.current.editing).toBe(false);
    restored.unmount();
    expect([...hook.browser.listeners.values()].every((listeners) => listeners.size === 0)).toBe(true);
  });

  it('waits for hydration without overwriting saved or pending data', () => {
    const browser = createBrowser();
    const pending = { [rotations.rotationKey('hero', uniformA)]: { normalRotation: 'restored', enhancedRotation: '', timingNotes: '' } };
    browser.sessionStorage.setItem(draftKey, JSON.stringify(pending));
    const writes = vi.spyOn(browser.sessionStorage, 'setItem');
    const hook = mountHook(browser, 'hero', uniformA, false);
    expect(hook.current.ready).toBe(false);
    hook.act((current) => current.updateDraft({ normalRotation: 'premature input' }));
    expect(hook.act((current) => current.save())).toBe(false);
    expect(writes).not.toHaveBeenCalled();
    hook.hydrate();
    expect(hook.current.draft.normalRotation).toBe('restored');
    expect(writes).not.toHaveBeenCalled();
    hook.unmount();
  });

  it('refreshes external saved changes without replacing in-progress edits and saves against the latest store', () => {
    const hook = mountHook();
    hook.act((current) => current.startEditing());
    hook.act((current) => current.updateDraft({ normalRotation: 'my draft' }));
    rotations.saveCharacterRotation('hero', uniformA, { normalRotation: 'remote value', enhancedRotation: '', timingNotes: '' });
    hook.dispatch('storage', { key: 'unrelated-key' });
    expect(hook.current.entry).toBeUndefined();
    hook.dispatch('storage', { key: rotations.rotationStorageKey });
    expect(hook.current.entry?.normalRotation).toBe('remote value');
    expect(hook.current.draft.normalRotation).toBe('my draft');
    rotations.saveCharacterRotation('other-hero', uniformB, { normalRotation: 'unrelated edit', enhancedRotation: '', timingNotes: '' });
    expect(hook.act((current) => current.save())).toBe(true);
    expect(rotations.getCharacterRotation(rotations.readCharacterRotations(), 'other-hero', uniformB)?.normalRotation).toBe('unrelated edit');
    hook.act((current) => current.startEditing());
    hook.act((current) => current.updateDraft({ normalRotation: 'keep this' }));
    rotations.saveCharacterRotation('hero', uniformA, { normalRotation: 'hydrated', enhancedRotation: '', timingNotes: '' });
    hook.dispatch('mff-data-hub:personal-data-hydrated');
    expect(hook.current.entry?.normalRotation).toBe('hydrated');
    expect(hook.current.draft.normalRotation).toBe('keep this');
    hook.act((current) => current.cancel());
    expect(hook.current.draft.normalRotation).toBe('hydrated');
    hook.browser.localStorage.clear();
    hook.dispatch('storage', { key: null });
    expect(hook.current.entry).toBeUndefined();
    hook.unmount();
  });

  it('retains editable drafts on local save failure and allows retry', () => {
    const hook = mountHook();
    hook.act((current) => current.startEditing());
    hook.act((current) => current.updateDraft({ normalRotation: 'do not lose' }));
    const denied = vi.spyOn(hook.browser.localStorage, 'setItem').mockImplementation(() => { throw new Error('quota'); });
    expect(hook.act((current) => current.save())).toBe(false);
    expect(hook.current.editing).toBe(true);
    expect(hook.current.draft.normalRotation).toBe('do not lose');
    expect(hook.current.error).toContain('저장');
    expect(scopedStorage.accountSessionStorage.getItem(draftKey)).toContain('do not lose');
    denied.mockRestore();
    expect(hook.act((current) => current.save())).toBe(true);
    expect(hook.current.error).toBe('');
    expect(hook.current.entry?.normalRotation).toBe('do not lose');
    hook.unmount();
  });

  it('warns when session storage is blocked while retaining edits in memory', () => {
    const hook = mountHook();
    vi.spyOn(hook.browser.sessionStorage, 'setItem').mockImplementation(() => { throw new Error('denied'); });
    hook.act((current) => current.startEditing());
    hook.act((current) => current.updateDraft({ normalRotation: 'memory only', timingNotes: 'keep whitespace\n  exactly' }));
    expect(hook.current.draft.normalRotation).toBe('memory only');
    expect(hook.current.draft.timingNotes).toBe('keep whitespace\n  exactly');
    expect(hook.current.error).toContain('임시 저장');
    hook.select('hero', uniformB);
    hook.select('hero', uniformA);
    expect(hook.current.draft.normalRotation).toBe('memory only');
    hook.unmount();
  });
});
