import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { elementTree, textContent } from '../../test/reactTree';
import { CharacterGuideSection, GuideAttributeIcon, GuideSkillCard } from './CharacterGuideSection';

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
}));
vi.mock('@mff-data-hub/data', () => ({ thanosvibsAttributeIconUrl: (filename: string) => `/attributes/${filename}`, catalogCharacters: [
  { id: 'luna-snow', name: '루나 스노우', imageUrl: '/luna.webp', type: 'Speed', side: 'Hero', sourceStatus: 'synced', tags: ['Gender:Female'],
    uniforms: [{ name: '기본', baseCharacter: true, leader: ['기본 리더 | All Basic Attacks +10%'], passive: [], uniformEffect: [] }, { name: '빛나는 무대', type: 'Blast', leader: ['무대 리더 | All Basic Attacks +40%'], passive: ['무대 패시브'], uniformEffect: ['무대 효과'] }],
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
    effects: () => elementTree(tree).filter((element) => element.type === GuideSkillCard).map((element) => `${element.props.kind}:${element.props.line}`),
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
    expect(view.effects()).toEqual(['leader:기본 리더 | All Basic Attacks +10%']);
    view.uniform(1);
    expect(view.effects()).toEqual(['leader:무대 리더 | All Basic Attacks +40%', 'passive:무대 패시브', 'uniform:무대 효과']);
    view.click('아티팩트');
    expect(view.text()).toContain('여섯 성급 효과');
    expect(view.text()).not.toContain('세 성급 효과');
    view.click('3성');
    expect(view.text()).toContain('세 성급 효과');
    expect(view.text()).not.toContain('여섯 성급 효과');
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
    expect(view.text()).toContain('등록된 전용 아티팩트가 없어요');
    view.click('내 캐릭터 관리');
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
