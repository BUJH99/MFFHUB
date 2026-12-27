import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createDefaultShieldArchive, normalizeShieldArchive, type ShieldArchive } from '../../lib/shieldArchive';
import { elementTree } from '../../test/reactTree';

const editor = vi.hoisted(() => ({ value: {} as unknown, update: vi.fn() }));
vi.mock('@/lib/useStoredEditor', () => ({ useStoredEditor: () => [editor.value, editor.update] }));
import { ShieldArchiveSection } from './ShieldArchiveSection';

beforeEach(() => { editor.value = createDefaultShieldArchive(); editor.update.mockReset(); });

describe('ShieldArchiveSection', () => {
  it('shows both groups with four editable effects each and no filled gauge on a new account', () => {
    const html = renderToStaticMarkup(createElement(ShieldArchiveSection));
    expect(html).toContain('<h1 id="shield-archive-title">쉴드 아카이브</h1>');
    const [offense, defense] = html.split('id="shield-archive-offense"')[1].split('id="shield-archive-defense"');
    for (const part of [offense, defense]) expect(part.match(/<input/g)).toHaveLength(4);
    expect(html).toContain('aria-label="천성 치명타 피해 감소율 증가 현재값 (최대 1280)"');
    expect(html).not.toContain('shield-archive-gauge-');
    expect(html).toContain('보유 중인 모든 영웅에게 적용');
  });

  it('fills each gauge by its share of the maximum', () => {
    editor.value = normalizeShieldArchive({ accuracy: 275, criticalDefense: 1150 });
    const html = renderToStaticMarkup(createElement(ShieldArchiveSection));
    expect(html).toMatch(/stroke-dasharray="25 100"[^>]*data-testid="shield-archive-gauge-accuracy"/);
    // A full gauge is a plain closed circle: a dash would leave a hairline seam at the top.
    expect(html).toMatch(/<circle(?![^>]*dasharray)[^>]*data-testid="shield-archive-gauge-criticalDefense"/);
    expect(html.match(/data-testid="shield-archive-gauge-/g)).toHaveLength(2);
  });

  it('saves only the edited effect, caps it at the maximum and ignores unusable text', () => {
    const input = elementTree(ShieldArchiveSection()).find(({ props }) => String(props['aria-label']).startsWith('천성 회피율'))!;
    const type = (value: string) => (input.props.onChange as (event: unknown) => void)({ target: { value } });
    const current: ShieldArchive = normalizeShieldArchive({ attack: 10, dodge: 20 });
    type('5000');
    expect(editor.update.mock.calls[0][0](current)).toEqual({ ...current, dodge: 1100 });
    type('-3');
    expect(editor.update).toHaveBeenCalledTimes(1);
  });
});
