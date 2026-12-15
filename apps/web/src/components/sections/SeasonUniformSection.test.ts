import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { catalogCharacters } from '@mff-data-hub/data';
import { SeasonUniformSection } from './SeasonUniformSection';
import { seasonUniforms } from '@/lib/seasonUniforms';

describe('season uniform tables', () => {
  const html = renderToStaticMarkup(createElement(SeasonUniformSection));

  it('renders every year through 2030 in the season matrix', () => {
    expect(html).toContain('aria-label="연도별 시즌 유니폼"');
    const yearHeadings = [...html.matchAll(/<th scope="col"[^>]*>(\d{4})<\/th>/g)].map((match) => Number(match[1]));
    expect(yearHeadings).toEqual(Array.from({ length: 8 }, (_, index) => 2019 + index));
    expect(html.match(/scope="rowgroup"/g)).toHaveLength(4); expect(html.match(/scope="row"/g)).toHaveLength(8);
  });

  it('uses the existing ownership keys for all 48 uniforms', () => {
    expect(html.match(/data-testid="season-owned-/g)).toHaveLength(48);
    expect(html).toContain('data-testid="season-owned-여름:여성:2026:진 그레이"');
    expect(html).toContain('data-testid="season-owned-여름:남성:2026:샌드맨"');
  });

  it('renders both recommendations with complete hero names', () => {
    expect(html).toContain('aria-label="PVP 추천"');
    expect(html).toContain('aria-label="PVE 추천"');
    expect(html).toContain('>매들린 프라이어</span>');
    expect(html).toContain('>스칼렛 스파이더</span>');
  });

  it('matches every season slot to its event uniform', () => {
    const uniforms = new Map(catalogCharacters.flatMap((character) => character.uniforms.flatMap((uniform) => uniform.portraitId ? [[uniform.portraitId, uniform] as const] : [])));
    const events = { 봄: 'April Fools Exclusive', 여름: 'Summer Exclusive', 할로윈: 'Halloween Exclusive', 홀리데이: 'Christmas Exclusive' } as const;
    for (const season of seasonUniforms) for (const row of season.rows) for (const [year, hero] of Object.entries(row.heroes)) {
      const uniform = uniforms.get(hero!.portraitId);
      const slot = `${year} ${season.name} ${row.gender} ${hero!.name} (${hero!.portraitId})`;
      expect(uniform?.acquisition ?? '', slot).toContain(events[season.name]);
      const released = Number(/(\d{4})$/.exec(uniform?.release ?? '')?.[1]);
      expect([Number(year), Number(year) + 1], slot).toContain(released);
      expect(hero!.imageUrl, slot).toBe(`/mff-assets/uniforms/${hero!.portraitId}.webp`);
    }
  });
});
