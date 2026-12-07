import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { slugify } from '../../src/identity';
import { buildCharacters, parseArrayPayload, parseRecordPayload, validateApiCatalogIdentities, validateCatalogIdentities } from './catalogJoin';
import { ROOT } from './config';
import type { AttributeRow, SyncedUniform } from './types';

const appearance = (extra: Partial<AttributeRow> = {}): AttributeRow => ({ character: 'Test Hero', characterId: 'testhero', portraitId: 'testhero', portraitUrl: '/base.webp', combatType: 'Combat', side: 'Hero', tags: ['base'], latestUniform: false, baseCharacter: true, ...extra });
const uniform: SyncedUniform = { character: 'Test Hero', characterId: 'testhero', name: 'Uniform', portraitId: 'testhero1', portraitUrl: '/uniform.webp', sourceUrl: 'https://example.test' };

describe('sync canonical identities and catalog joins', () => {
  it.each([['A & B', 'aandb'], ['Thor (Jane Foster)', 'thorjanefoster'], ['X-23', 'x23'], [' Mr. Fantastic ', 'mrfantastic']])('preserves the canonical ID for %s', (name, id) => {
    expect(slugify(name)).toBe(id);
  });

  it('uses the latest appearance, unions tags and keeps base rows unchanged', () => {
    const base = appearance();
    const latest = appearance({ baseCharacter: false, latestUniform: true, portraitUrl: '/latest.webp', combatType: 'Blast', tags: ['latest'] });
    const rows = buildCharacters([uniform], [], [], [base, latest]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: 'testhero', portraitUrl: '/latest.webp', combatType: 'Blast', tags: ['latest', 'base', 'uniform-data'] });
    expect(base.tags).toEqual(['base']);
  });

  it('keeps the first matching uniform fallback and stable name ordering', () => {
    const rows = buildCharacters([uniform, { ...uniform, portraitUrl: '/later.webp' }, { ...uniform, character: 'Alpha', characterId: 'alpha', portraitId: undefined }], [], [], []);
    expect(rows.map(row => row.id)).toEqual(['alpha', 'testhero']);
    expect(rows[1].portraitUrl).toBe('/uniform.webp');
    expect(rows[0].combatType).toBe('Unknown');
  });

  it('rejects incomplete or wrong-shaped API responses before output is written', () => {
    expect(parseArrayPayload('[1,2]', 'test', 2)).toEqual([1, 2]);
    expect(parseRecordPayload('{"a":1}', 'test', 1)).toEqual({ a: 1 });
    for (const raw of ['[]', '{}', 'null', '{']) expect(() => parseArrayPayload(raw, 'test', 1)).toThrow();
    for (const raw of ['[]', '{}', 'null']) expect(() => parseRecordPayload(raw, 'test', 1)).toThrow();
  });

  it('anchors generated paths to the repository, not the invoking workspace directory', () => {
    expect(ROOT).toBe(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..'));
  });

  it('rejects duplicate source portraits, mismatched base IDs, and orphan uniform metadata', () => {
    const base = { portrait: 'testhero', base_portrait: 'testhero', character: 'Test Hero', uniform: 'Modern', uniformed: false, id: '1' };
    const variant = { ...base, portrait: 'testhero1', uniformed: true, uniform: '???', uniform_id: '123' };
    expect(() => validateApiCatalogIdentities([base, variant], {})).not.toThrow();
    expect(() => validateApiCatalogIdentities([base, variant, variant], {})).toThrow(/Duplicate source appearance/);
    expect(() => validateApiCatalogIdentities([base, { ...variant, id: '2' }], {})).toThrow(/Invalid base identity/);
    expect(() => validateApiCatalogIdentities([base, variant], { unknown: {} })).toThrow(/invalid uniform portrait/);
  });

  it('rejects two artifacts for the same character before runtime can select only one', () => {
    const attributes = [appearance()];
    const characters = buildCharacters([], [], [], attributes);
    const artifact = { characterId: 'testhero', character: 'Test Hero', name: 'Heirloom', effects: [],
      imageUrl: '/art.png', sourceUrl: 'https://example.test' };
    expect(() => validateCatalogIdentities(characters, attributes, [], [artifact])).not.toThrow();
    expect(() => validateCatalogIdentities(characters, attributes, [], [artifact, { ...artifact, imageUrl: '/second.png' }]))
      .toThrow(/Conflicting artifact identity/);
  });
});
