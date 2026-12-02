import type { ReactElement } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { calcDamage } from '@mff-data-hub/core';
import type { DamageCalculatorInput } from '@mff-data-hub/types';
import { elementTree, textContent } from '../test/reactTree';
import { DamageCalculator } from './DamageCalculator';

const hooks = vi.hoisted(() => ({ values: [] as unknown[], index: 0 }));
vi.mock('react', async (importOriginal) => ({
  ...await importOriginal<typeof import('react')>(),
  useState: (initial: unknown) => {
    const index = hooks.index++;
    if (!(index in hooks.values)) hooks.values[index] = typeof initial === 'function' ? initial() : initial;
    return [hooks.values[index], (next: unknown) => {
      hooks.values[index] = typeof next === 'function' ? next(hooks.values[index]) : next;
    }];
  },
}));

type Element = ReactElement<Record<string, unknown>>;
function calculator() {
  let tree: ReactElement;
  const render = () => { hooks.index = 0; tree = DamageCalculator(); };
  const find = (predicate: (element: Element) => boolean) => {
    const result = elementTree(tree).find(predicate);
    if (!result) throw new Error('Expected calculator control was not rendered.');
    return result;
  };
  const inputs = () => elementTree(tree).filter((element) => element.type === 'input');
  const button = (label: string) => find((element) => element.type === 'button' && textContent(element).includes(label));
  render();
  return {
    text: () => textContent(tree),
    inputs: () => Object.fromEntries(inputs().map((element) => [String(element.props.id).replace('damage-', ''), Number(element.props.value)])) as unknown as DamageCalculatorInput,
    metric: (testId: string) => textContent(find((element) => element.props['data-testid'] === testId)),
    change: (key: keyof DamageCalculatorInput, value: string) => {
      const control = find((element) => element.props.id === `damage-${key}`);
      (control.props.onChange as (event: { target: { value: string } }) => void)({ target: { value } });
      render();
    },
    click: (label: string) => { (button(label).props.onClick as () => void)(); render(); },
    disabled: (label: string) => button(label).props.disabled,
    invalid: (key: keyof DamageCalculatorInput) => find((element) => element.props.id === `damage-${key}`).props['aria-invalid'],
  };
}

beforeEach(() => { hooks.values = []; hooks.index = 0; });

describe('DamageCalculator comparison controls', () => {
  it('uses all original inputs and the shared formula, then keeps a stable comparison snapshot', () => {
    const view = calculator();
    const defaults = view.inputs();
    const expected = calcDamage(defaults).expected;
    expect(Object.keys(defaults)).toHaveLength(11);
    expect(defaults).toMatchObject({ baseAttack: 42000, leadershipAttack: 35, supportDamageVillain: 65, procMultiplier: 200, critDamage: 200 });
    expect(view.metric('damage-expected')).toBe(expected.toLocaleString('ko-KR'));
    view.click('비교 기준으로 설정');
    view.change('baseAttack', '84000');
    expect(view.metric('damage-baseline')).toBe(expected.toLocaleString('ko-KR'));
    expect(view.metric('damage-expected')).toBe(calcDamage({ ...defaults, baseAttack: 84000 }).expected.toLocaleString('ko-KR'));
    expect(view.text()).toContain('+100.0%');
    view.click('기준 갱신');
    expect(view.metric('damage-difference')).toBe('0');
    view.click('전체 초기화');
    expect(view.inputs()).toEqual(defaults);
    expect(view.metric('damage-expected')).toBe(expected.toLocaleString('ko-KR'));
    expect(view.text()).toContain('비교 기준을 설정하면');
  });

  it.each(['', '-1', 'Infinity', 'NaN', '1e300'])('blocks invalid or overflowing input %s without changing the saved baseline', (value) => {
    const view = calculator();
    view.click('비교 기준으로 설정');
    const original = view.metric('damage-baseline');
    view.change('baseAttack', value);
    expect(view.metric('damage-expected')).toBe('—');
    expect(view.metric('damage-baseline')).toBe(original);
    expect(view.disabled('기준 갱신')).toBe(true);
    expect(view.metric('damage-difference')).toBe('—');
    view.change('baseAttack', '42000');
    expect(view.invalid('baseAttack')).toBe(false);
    expect(view.disabled('기준 갱신')).toBe(false);
  });

  it('handles a zero baseline without presenting infinity as percentage growth', () => {
    const view = calculator();
    view.change('baseAttack', '0');
    view.click('비교 기준으로 설정');
    expect(view.metric('damage-difference')).toBe('0');
    view.change('baseAttack', '1');
    expect(view.text()).toContain('기준이 0이면 비율 비교 불가');
    expect(view.text()).not.toContain('Infinity');
    expect(view.metric('damage-difference')).toMatch(/^\+\d/);
  });
});
