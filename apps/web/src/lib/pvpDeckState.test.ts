import { describe, expect, it } from 'vitest';
import { parsePvpDeckOverrideStore, pvpDeckStorageKey, resolvePvpDeckMember, revertPvpDeckChanges } from './pvpDeckState';

describe('PVP deck slot overrides', () => {
  const preset = { id: 'jean-grey' };
  const replacement = { id: 'doctor-voodoo' };
  const slotKey = 'Timeline Battle:0:0';

  it.each([null, '', '{broken', 'null', 'false', '42', '[]'])('safely ignores an invalid stored value: %s', (raw) => {
    expect(parsePvpDeckOverrideStore(raw)).toEqual({});
  });

  it('retains the v1 storage key and preserves other modes and explicit nulls', () => {
    const stored = { Otherworld: { 'Otherworld:1:0': replacement }, 'Timeline Battle': { [slotKey]: null } };
    expect(pvpDeckStorageKey).toBe('mff-data-hub:pvp-deck-customizations:v1');
    expect(parsePvpDeckOverrideStore(JSON.stringify(stored))).toEqual(stored);
  });

  it('keeps the existing preset when no override is stored', () => {
    expect(resolvePvpDeckMember({}, slotKey, preset)).toBe(preset);
  });

  it('keeps a deliberately empty slot empty after serialization and reload', () => {
    const stored = JSON.parse(JSON.stringify({ [slotKey]: null }));
    expect(resolvePvpDeckMember(stored, slotKey, preset)).toBeNull();
  });

  it('uses the saved replacement without mutating the store or preset', () => {
    const stored = Object.freeze({ [slotKey]: replacement });
    expect(resolvePvpDeckMember(stored, slotKey, preset)).toBe(replacement);
    expect(stored).toEqual({ [slotKey]: replacement });
    expect(preset.id).toBe('jean-grey');
  });

  it('does not let an override for another content or slot change this slot', () => {
    expect(resolvePvpDeckMember({ 'Otherworld:0:0': null, 'Timeline Battle:0:1': replacement }, slotKey, preset)).toBe(preset);
  });

  it('restores the preset when the override is removed and supports absent presets', () => {
    expect(resolvePvpDeckMember({}, slotKey, preset)).toBe(preset);
    expect(resolvePvpDeckMember({}, slotKey, null)).toBeNull();
  });
});

describe('undoing one deck write', () => {
  const member = (id: string) => ({ id, name: id, portraitUrl: `/${id}.webp` });

  it('puts back changed slots, drops added ones and keeps later edits elsewhere', () => {
    const before = { a: member('jean'), b: null };
    const after = { ...before, a: member('thor'), c: member('loki') };
    const current = { ...after, b: member('later'), d: member('other') };
    expect(revertPvpDeckChanges(current, before, after)).toEqual({ a: member('jean'), b: member('later'), d: member('other') });
  });

  it('restores slots a reset removed', () => {
    const before = { a: member('jean'), b: null };
    expect(revertPvpDeckChanges({}, before, {})).toEqual(before);
  });
});
