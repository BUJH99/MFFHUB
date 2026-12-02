import { describe, expect, it } from 'vitest';
import source from '../generated/thanosvibs.json';
import { catalogCharacters, catalogCharactersWithPlaceholders, catalogStats, manualCatalogCharacters, placeholderCatalogCharacters } from '../src/catalog';
import { buildRuntimeCatalog } from './catalogBuilder';

describe('prepared runtime catalog fidelity', () => {
  it('preserves the full source join, appearance skills, diagnostics, and ordering', () => {
    const prepared = buildRuntimeCatalog(source);
    const serialize = (value: unknown) => JSON.parse(JSON.stringify(value));
    for (const [actual, expected] of [
      [catalogCharacters, prepared.catalogCharacters],
      [catalogCharactersWithPlaceholders, prepared.catalogCharactersWithPlaceholders],
      [manualCatalogCharacters, prepared.manualCatalogCharacters],
      [placeholderCatalogCharacters, prepared.placeholderCatalogCharacters],
      [catalogStats, prepared.catalogStats],
    ]) expect(serialize(actual)).toEqual(serialize(expected));
  });

  it('uses newly supplied source data rather than a previously imported snapshot', () => {
    const payload = { characters: [{ id: 'fixture', name: 'Fixture Hero', combatType: 'Speed', side: 'Hero', portraitUrl: '/fixture.png' }] };
    const first = buildRuntimeCatalog(payload);
    const second = buildRuntimeCatalog({ ...payload, characters: [{ ...payload.characters[0], combatType: 'Blast' }] });
    expect(first.catalogCharacters).toHaveLength(1);
    expect(first.catalogCharacters[0].type).toBe('Speed');
    expect(second.catalogCharacters[0].type).toBe('Blast');
    expect(first.catalogCharacters[0].type).toBe('Speed');
  });
});
