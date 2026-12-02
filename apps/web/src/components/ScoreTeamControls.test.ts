import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { characters } from '@/lib/data';
import { ScoreTeamControls, ScoreTeamPreview } from './ScoreTeamControls';

describe('saved score team display', () => {
  it('shows a character-only legacy team without fabricating its uniform, CTP or persisting a migration', () => {
    const change = vi.fn();
    const html = renderToStaticMarkup(createElement(ScoreTeamControls, { date: '2026-10-17', content: 'ABX', characterIds: [characters[0].id, '', ''], onChange: change }));
    expect(html).toContain('장비 미기록');
    expect(html).toContain('유니폼 미기록');
    expect(html).toContain('팀 상세 편집');
    expect(change).not.toHaveBeenCalled();
  });
  it('does not invite edits in a read-only ranking with no attached team', () => {
    const html = renderToStaticMarkup(createElement(ScoreTeamPreview));
    expect(html).toContain('저장된 조합이 없습니다.');
    expect(html).not.toContain('<button');
  });
});
