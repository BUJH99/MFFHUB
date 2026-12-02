import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { catalogCharacters } from '@mff-data-hub/data';
import { EnhancedCharacterDB } from './EnhancedCharacterDB';

describe('character database route', () => {
  it('renders the catalog by default, separately from personal growth editing', () => {
    const html = renderToStaticMarkup(createElement(EnhancedCharacterDB));
    for (const marker of ['character-db-register-table', 'character-db-pagination', 'character-db-icon-filters', 'catalog-mobile-sort']) expect(html.includes(marker), marker).toBe(true);
    expect(html.includes('my-character-ledger-table')).toBe(false);
  });

  it('expands the requested first-page character using actual catalog images and effects', () => {
    const character = catalogCharacters[0];
    const html = renderToStaticMarkup(createElement(EnhancedCharacterDB, { selectedId: character.id }));
    expect(html.includes('data-testid="catalog-expanded-' + character.id + '"')).toBe(true);
    expect(html.includes('data-testid="catalog-uniform-effects-' + character.id + '"')).toBe(true);
    expect(html.includes('aria-controls="catalog-details-' + character.id + '"')).toBe(true);
    expect(html.includes('data-trait-group="type"')).toBe(true);
  });
});
