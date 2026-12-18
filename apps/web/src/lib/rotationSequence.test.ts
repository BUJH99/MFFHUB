import { describe, expect, it } from 'vitest';
import {
  applyRotationDrop, changedRotationSteps, insertRotationStep, moveRotationStep, nextRotationLink, parseRotation,
  removeRotationStep, rotationNoteSegments, rotationStats, rotationStepLimit, serializeRotation, setRotationLink,
  type RotationStep,
} from './rotationSequence';

const steps = (value: string) => parseRotation(value) as RotationStep[];

describe('rotation notation', () => {
  it('reads compact and spaced c/dc sequences without changing order or repeated steps', () => {
    const expected = [
      { skill: '1', link: 'c' }, { skill: '2', link: 'dc' }, { skill: '1', link: '' }, { skill: '1', link: 'c' },
    ];
    expect(parseRotation('1c2dc11c')).toEqual(expected);
    expect(parseRotation('1c 2dc 1 1c')).toEqual(expected);
  });

  it('treats 6 as T3 and 7 as T4 and normalizes letter case', () => {
    expect(parseRotation('t3DC T4c 6C 7 5dC')).toEqual([
      { skill: 'T3', link: 'dc' }, { skill: 'T4', link: 'c' }, { skill: 'T3', link: 'c' },
      { skill: 'T4', link: '' }, { skill: '5', link: 'dc' },
    ]);
  });

  it('accepts whitespace and supported punctuation between steps', () => {
    expect(serializeRotation(steps(' 1c\t→ 2dc > 3 / 4, 5 - 6\nT4 '))).toBe('1c 2dc 3 4 5 T3 T4');
  });

  it.each(['', ' \t\r\n '])('returns no steps for blank input %j', (value) => {
    expect(parseRotation(value)).toEqual([]);
  });

  it.each(['custom timing', '1c wait 2', '8', '0', 'T2', '1dcc 2', '3+4', '1 (2)', '① → ②', '→ / , -'])('keeps unsupported notation as free text: %s', (value) => {
    expect(parseRotation(value)).toBeNull();
  });

  it(`reads at most ${rotationStepLimit} steps and falls back instead of truncating`, () => {
    const limit = Array.from({ length: rotationStepLimit }, () => '1c').join(' ');
    expect(parseRotation(limit)).toHaveLength(rotationStepLimit);
    expect(parseRotation(`${limit} 2`)).toBeNull();
  });

  it('writes the canonical form that it reads back', () => {
    const value = '3c 5dc T3 3c T4 1c';
    expect(serializeRotation(steps(value))).toBe(value);
    expect(serializeRotation([])).toBe('');
  });
});

describe('rotation editing', () => {
  const base = steps('3c 5dc 4 2');

  it('inserts, removes and sets links without touching the other steps', () => {
    expect(serializeRotation(insertRotationStep(base, 1, 'T4'))).toBe('3c T4 5dc 4 2');
    expect(serializeRotation(insertRotationStep(base, 99, '1'))).toBe('3c 5dc 4 2 1');
    expect(serializeRotation(removeRotationStep(base, 1))).toBe('3c 4 2');
    expect(serializeRotation(setRotationLink(base, 2, 'dc'))).toBe('3c 5dc 4dc 2');
    expect(['', 'c', 'dc'].map((link) => nextRotationLink(link as RotationStep['link']))).toEqual(['c', 'dc', '']);
  });

  it('stops adding at the step limit', () => {
    const full = steps(Array.from({ length: rotationStepLimit }, () => '1').join(' '));
    expect(insertRotationStep(full, 0, '2')).toHaveLength(rotationStepLimit);
  });

  it('moves a skill with its link to an insertion point', () => {
    expect(serializeRotation(moveRotationStep(base, 3, 0))).toBe('2 3c 5dc 4');
    expect(serializeRotation(moveRotationStep(base, 0, 4))).toBe('5dc 4 2 3c');
    expect(serializeRotation(moveRotationStep(base, 1, 2))).toBe('3c 5dc 4 2');
  });

  it('applies drops on skills, gaps and the end slot', () => {
    expect(serializeRotation(applyRotationDrop(base, { kind: 'skill', skill: 'T3' }, { zone: 'tile', index: 2 }))).toBe('3c 5dc T3 4 2');
    expect(serializeRotation(applyRotationDrop(base, { kind: 'skill', skill: 'T3' }, { zone: 'gap', index: 2 }))).toBe('3c 5dc 4 T3 2');
    expect(serializeRotation(applyRotationDrop(base, { kind: 'skill', skill: '1' }, { zone: 'end', index: 4 }))).toBe('3c 5dc 4 2 1');
    expect(serializeRotation(applyRotationDrop(base, { kind: 'step', index: 3 }, { zone: 'tile', index: 0 }))).toBe('2 3c 5dc 4');
    expect(serializeRotation(applyRotationDrop(base, { kind: 'step', index: 0 }, { zone: 'end', index: 4 }))).toBe('5dc 4 2 3c');
    expect(serializeRotation(applyRotationDrop(base, { kind: 'link', link: 'dc' }, { zone: 'gap', index: 3 }))).toBe('3c 5dc 4 2dc');
    expect(serializeRotation(applyRotationDrop(base, { kind: 'link', link: 'c' }, { zone: 'tile', index: 0 }))).toBe('3c 5dc 4 2');
    expect(serializeRotation(applyRotationDrop(base, { kind: 'link', link: 'c' }, { zone: 'end', index: 4 }))).toBe('3c 5dc 4 2');
  });

  it('counts links and marks enhanced steps that differ from the normal rotation', () => {
    expect(rotationStats(steps('3c 5dc 4 3c 2 1c'))).toEqual({ steps: 6, cancel: 3, delay: 1 });
    expect(changedRotationSteps(steps('3c 5dc T3 3c'), steps('3c 5dc 4'))).toEqual([false, false, true, true]);
  });
});

describe('timing note keycaps', () => {
  it('turns skill mentions into keycaps and keeps the rest of the text', () => {
    expect(rotationNoteSegments('5번 연출 확인 → 바로 6번\nT4 후 2번')).toEqual([
      { text: '5', skill: '5' }, { text: '번' }, { text: ' 연출 확인 → 바로 ' }, { text: 'T3', skill: 'T3' },
      { text: '\n' }, { text: 'T4', skill: 'T4' }, { text: ' 후 ' }, { text: '2', skill: '2' }, { text: '번' },
    ]);
  });

  it('ignores numbers that are not skill mentions', () => {
    expect(rotationNoteSegments('15번째 시도 · 8번 · T35')).toEqual([{ text: '15번째 시도 · 8번 · T35' }]);
  });
});
