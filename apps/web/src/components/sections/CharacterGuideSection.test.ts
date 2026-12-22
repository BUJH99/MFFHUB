import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { elementTree, textContent } from '../../test/reactTree';
import { CharacterGuideSection, GuideArtifactRow, GuideAttributeIcon, GuideSkillRow } from './CharacterGuideSection';

const hooks = vi.hoisted(() => ({ values: [] as unknown[], index: 0 }));
vi.mock('react', async (importOriginal) => ({
  ...await importOriginal<typeof import('react')>(),
  useState: (initial: unknown) => {
    const index = hooks.index++;
    if (!(index in hooks.values)) hooks.values[index] = typeof initial === 'function' ? initial() : initial;
    return [hooks.values[index], (next: unknown) => { hooks.values[index] = typeof next === 'function' ? next(hooks.values[index]) : next; }];
  },
  useMemo: (factory: () => unknown) => factory(),
  useDeferredValue: (value: unknown) => value,
  useRef: (current: unknown) => ({ current }),
  useEffect: () => undefined,
}));
vi.mock('@mff-data-hub/data', () => ({ thanosvibsAttributeIconUrl: (filename: string) => `/attributes/${filename}`, catalogCharacters: [
  { id: 'luna-snow', name: '루나 스노우', imageUrl: '/luna.webp', type: 'Speed', side: 'Hero', sourceStatus: 'synced', tags: ['Gender:Female'],
    uniforms: [{ name: 'Modern', baseCharacter: true, leader: ['기본 리더 | All Basic Attacks +10%'], passive: [], uniformEffect: [] }, { name: '옛 무대', release: 'Update 4.6 · November 28, 2018', acquisition: '1750 Crystals', leader: ['옛 리더 | All Basic Attacks +20%'], passive: [], uniformEffect: [] }, { name: '빛나는 무대', release: 'Update 11.8.5 · April 29, 2026', acquisition: '1750 Crystals', type: 'Blast', leader: ['무대 리더 | All Basic Attacks +40%'], passive: ['무대 패시브'], uniformEffect: ['무대 효과'] }],
    artifact: { name: '겨울의 조각', skill: '얼음의 힘', effects: ['3★: 세 성급 효과', '6★: 여섯 성급 효과'] } },
  { id: 'captain', name: '캡틴', imageUrl: '/captain.webp', type: 'Combat', side: 'Hero', sourceStatus: 'synced', tags: [], uniforms: [{ name: '기본', baseCharacter: true, leader: [], passive: [], uniformEffect: [] }] },
  { id: 'manual', name: '예시 캐릭터', imageUrl: '/manual.webp', type: 'Combat', side: 'Hero', sourceStatus: 'manual', tags: [], uniforms: [{ name: '가짜 추천', leader: ['임의 효과'] }] },
].reverse() }));

type Element = ReactElement<Record<string, unknown>>;
function guide() {
  let tree: ReactElement;
  const onNavigate = vi.fn();
  const render = () => { hooks.index = 0; tree = CharacterGuideSection({ onNavigate }); };
  const find = (predicate: (element: Element) => boolean) => {
    const result = elementTree(tree).find(predicate);
    if (!result) throw new Error('Guide control was not rendered.');
    return result;
  };
  render();
  return {
    text: () => textContent(tree),
    navigate: onNavigate,
    effects: () => elementTree(tree).filter((element) => element.type === GuideSkillRow).map((element) => `${element.props.kind}:${(element.props.skill as { name: string }).name}`),
    artifactStars: () => elementTree(tree).filter((element) => element.type === GuideArtifactRow).map((element) => `${element.props.star}:${(element.props.lines as string[]).join()}`),
    uniform: (index: number) => { (elementTree(find((element) => element.props['aria-label'] === '루나 스노우 가이드 유니폼')).filter((element) => element.type === 'button')[index].props.onClick as () => void)(); render(); },
    firstCharacterSelected: () => elementTree(find((element) => element.props['aria-label'] === '가이드 캐릭터 목록')).find((element) =>
      element.type === 'button' && 'aria-pressed' in element.props && !element.props['aria-label'])?.props['aria-pressed'],
    change: (label: string, value: string) => { (find((element) => element.props['aria-label'] === label).props.onChange as (event: { currentTarget: { value: string } }) => void)({ currentTarget: { value } }); render(); },
    selectType: (label: string) => { (find((element) => element.type === 'button' && element.props['aria-label'] === label).props.onClick as () => void)(); render(); },
    click: (label: string) => { (find((element) => element.type === 'button' && textContent(element).includes(label)).props.onClick as () => void)(); render(); },
  };
}

beforeEach(() => { hooks.values = []; hooks.index = 0; });

describe('character guide catalogue interactions', () => {
  it('only presents synchronized characters and changes effects with the chosen appearance', () => {
    const view = guide();
    expect(view.text()).toContain('루나 스노우');
    expect(view.text()).not.toContain('예시 캐릭터');
    expect(view.firstCharacterSelected()).toBe(true);
    expect(view.effects()).toEqual(['leader:무대 리더', 'passive:무대 패시브', 'uniform:무대 효과']);
    view.uniform(2);
    expect(view.effects()).toEqual(['leader:기본 리더']);
  });

  it('opens on the newest uniform and shows its year, date, price and the real base name', () => {
    const view = guide();
    expect(view.text()).toContain('2026.04.29');
    expect(view.text()).toContain('11.8.5');
    expect(view.text()).toContain('1,750 수정');
    expect(view.text()).toMatch(/2026빛나는 무대2018옛 무대기본Modern/);
    expect(view.text()).not.toContain('Upda');
    view.uniform(2);
    expect(view.text()).toContain('기본 제공');
  });

  it('keeps the uniform strip on every tab and the tab on another character', () => {
    const view = guide();
    for (const tab of ['유니폼 비교', '로테이션', '아티팩트', '스킬·효과']) {
      view.click(tab);
      expect(view.text(), tab).toContain('2018옛 무대');
    }
    view.click('아티팩트');
    view.click('캡틴');
    expect(view.text()).toContain('등록된 전용 아티팩트 없음');
  });

  it('lists every artifact grade at once without borrowing another grade', () => {
    const view = guide();
    view.click('아티팩트');
    expect(view.artifactStars()).toEqual(['6:여섯 성급 효과', '5:', '4:', '3:세 성급 효과']);
  });

  it('searches all uniform names and resets appearance on a different character', () => {
    const view = guide();
    view.change('가이드 캐릭터 검색', '빛나는 무대');
    expect(view.text()).toContain('검색 결과 1');
    view.change('가이드 캐릭터 검색', '');
    view.selectType('블래스트');
    expect(view.text()).toContain('검색 결과 1');
    view.selectType('전체');
    view.uniform(1);
    view.click('캡틴');
    expect(view.effects()).toEqual([]);
    view.click('아티팩트');
    expect(view.text()).toContain('등록된 전용 아티팩트 없음');
    view.click('나의 캐릭터');
    expect(view.navigate).toHaveBeenCalledWith('myCharacters');
  });

  it('only reveals an attribute icon once its image has actually loaded', () => {
    const icon = GuideAttributeIcon({ src: '/unavailable-icon.png' });
    const image = { naturalWidth: 0, style: { display: '' } };
    icon.props.onError({ currentTarget: image });
    expect(image.style.display).toBe('none');
    icon.props.onLoad({ currentTarget: image });
    expect(image.style.display).toBe('none');
    image.naturalWidth = 21;
    icon.props.onLoad({ currentTarget: image });
    expect(image.style.display).toBe('block');
    expect(icon.props.loading).toBe('eager');
  });
});
