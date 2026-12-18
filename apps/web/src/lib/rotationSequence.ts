/** Skills 1–5 are base skills; the 6th is T3 and the 7th is T4. */
export const rotationSkills = ['1', '2', '3', '4', '5', 'T3', 'T4'] as const;
export type RotationSkill = typeof rotationSkills[number];
/** `c` = 캔슬, `dc` = 딜레이 캔슬, '' = plain follow-up. The link belongs to the gap after its skill. */
export type RotationLink = '' | 'c' | 'dc';
export type RotationStep = { skill: RotationSkill; link: RotationLink };
export const rotationStepLimit = 24;
export const rotationLinkNames: Record<RotationLink, string> = { '': '이어서', c: '캔슬', dc: '딜레이 캔슬' };

const skillAliases: Record<string, RotationSkill> = { 6: 'T3', 7: 'T4' };
const tokenPattern = /(T[34]|[1-7])(dc|c)?/gi;

function canonicalSkill(token: string): RotationSkill {
  const upper = token.toUpperCase();
  return skillAliases[upper] ?? (upper as RotationSkill);
}

/**
 * Reads saved notation (`3c 5dc T3`, compact `1c2dc`, 6 → T3, 7 → T4).
 * Anything else returns null so older free text is shown as written and never rewritten silently.
 */
export function parseRotation(value: string): RotationStep[] | null {
  if (!value.trim()) return [];
  if (value.replace(tokenPattern, '').replace(/[\s→>/,-]+/g, '')) return null;
  const steps = [...value.matchAll(tokenPattern)].map((match): RotationStep => ({
    skill: canonicalSkill(match[1]),
    link: (match[2]?.toLowerCase() ?? '') as RotationLink,
  }));
  return steps.length && steps.length <= rotationStepLimit ? steps : null;
}

export function serializeRotation(steps: readonly RotationStep[]) {
  return steps.map((step) => step.skill + step.link).join(' ');
}

export function insertRotationStep(steps: readonly RotationStep[], index: number, skill: RotationSkill): RotationStep[] {
  if (steps.length >= rotationStepLimit) return [...steps];
  const at = Math.max(0, Math.min(index, steps.length));
  return [...steps.slice(0, at), { skill, link: '' }, ...steps.slice(at)];
}

/** `to` is an insertion point in the original order (0 = front, length = end). */
export function moveRotationStep(steps: readonly RotationStep[], from: number, to: number): RotationStep[] {
  if (from < 0 || from >= steps.length) return [...steps];
  const next = [...steps];
  const [moved] = next.splice(from, 1);
  const at = Math.max(0, Math.min(to > from ? to - 1 : to, next.length));
  next.splice(at, 0, moved);
  return next;
}

export function removeRotationStep(steps: readonly RotationStep[], index: number): RotationStep[] {
  return steps.filter((_, position) => position !== index);
}

export function setRotationLink(steps: readonly RotationStep[], index: number, link: RotationLink): RotationStep[] {
  return steps.map((step, position) => (position === index ? { ...step, link } : step));
}

export function nextRotationLink(link: RotationLink): RotationLink {
  return link === '' ? 'c' : link === 'c' ? 'dc' : '';
}

export type RotationDragItem = { kind: 'step'; index: number } | { kind: 'skill'; skill: RotationSkill } | { kind: 'link'; link: RotationLink };
/** tile = before that skill, gap = the connection after that skill, end = after the last skill. */
export type RotationDropTarget = { zone: 'tile' | 'gap' | 'end'; index: number };

export function applyRotationDrop(steps: readonly RotationStep[], item: RotationDragItem, target: RotationDropTarget): RotationStep[] {
  if (item.kind === 'link') return target.zone === 'gap' && target.index < steps.length ? setRotationLink(steps, target.index, item.link) : [...steps];
  const at = target.zone === 'tile' ? target.index : target.zone === 'gap' ? target.index + 1 : steps.length;
  return item.kind === 'skill' ? insertRotationStep(steps, at, item.skill) : moveRotationStep(steps, item.index, at);
}

export function rotationStats(steps: readonly RotationStep[]) {
  return {
    steps: steps.length,
    cancel: steps.filter((step) => step.link === 'c').length,
    delay: steps.filter((step) => step.link === 'dc').length,
  };
}

/** Marks enhanced steps that differ from the normal rotation at the same position. */
export function changedRotationSteps(steps: readonly RotationStep[], base: readonly RotationStep[]) {
  return steps.map((step, index) => !base[index] || base[index].skill !== step.skill || base[index].link !== step.link);
}

export type RotationNoteSegment = { text: string; skill?: RotationSkill };

/** Splits `5번`, `6번` (= T3), `T4` mentions out of timing notes so they can be drawn as keycaps. */
export function rotationNoteSegments(text: string): RotationNoteSegment[] {
  const segments: RotationNoteSegment[] = [];
  let cursor = 0;
  for (const match of text.matchAll(/(?<![0-9A-Za-z])(?:(T[34])(?![0-9])|([1-7])번)/g)) {
    const index = match.index ?? 0;
    if (index > cursor) segments.push({ text: text.slice(cursor, index) });
    const skill = canonicalSkill(match[1] ?? match[2]);
    segments.push({ text: skill, skill });
    if (match[2] && !skill.startsWith('T')) segments.push({ text: '번' });
    cursor = index + match[0].length;
  }
  if (cursor < text.length) segments.push({ text: text.slice(cursor) });
  return segments;
}
