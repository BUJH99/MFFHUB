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
    expect(html).toMatch(/title="타입 · /);
  });

  it('lists instinct, every uniform and the artifact in the row and keeps the details to skills', () => {
    const character = catalogCharacters.find((entry) => entry.artifact && entry.uniforms.length > 2 && entry.tags.some((tag) => tag.startsWith('Instinct:')))!;
    const html = renderToStaticMarkup(createElement(EnhancedCharacterDB, { selectedId: character.id }));
    expect(html).toMatch(new RegExp('title="천성 · (정의|냉혹|질서|파멸)"'));
    expect(html).toMatch(/title="능력 · /);
    expect(html).toContain('<span>능력</span><span>천성</span>');
    for (let index = 0; index < character.uniforms.length; index += 1) expect(html.includes(`data-testid="catalog-uniform-select-${character.id}-${index}"`)).toBe(true);
    expect(html.includes(`data-testid="catalog-artifact-${character.id}"`)).toBe(true);
    expect(html.includes('data-skill-label="아티팩트"')).toBe(false);
    expect(html.includes('개씩')).toBe(false);
    expect(html).toContain('aria-label="50명씩 보기"');
  });

  it('draws name, trait, ability and instinct cells exactly like My Characters', () => {
    const cells = (html: string, id: string) => {
      const row = html.slice(html.indexOf(`data-character-id="${id}"`));
      return [/<span class="[^"]*identity.*?<\/strong>/, /<img[^>]*title="타입 · [^>]*>/, /<span class="[^"]*abilities[^"]*">(.*?)<\/span>/, /<span class="[^"]*instinct[^"]*"[^>]*>(.*?)<\/span>/]
        .map((pattern) => { const match = pattern.exec(row); return match?.[1] ?? match?.[0]; });
    };
    const html = renderToStaticMarkup(createElement(EnhancedCharacterDB));
    const id = /data-character-id="([^"]+)"/.exec(html)![1];
    const catalog = cells(html, id);
    expect(catalog.every(Boolean)).toBe(true);
    expect(cells(renderToStaticMarkup(createElement(EnhancedCharacterDB, { mode: 'my' })), id)).toEqual(catalog);
  });
});
