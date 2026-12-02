export type RotationStep = { skill: string; suffix: string };

/** Preview only recognized notation; never rewrite the user's stored sequence. */
export function rotationPreview(value: string): RotationStep[] | null {
  if (!value.trim()) return [];
  const tokens = /(?:T[34]|[1-6])(?:dc|c)?/gi;
  const remainder = value.replace(tokens, '').replace(/[\s→>\/,\-]+/g, '');
  if (remainder) return null;
  const matches = [...value.matchAll(/(T[34]|[1-6])(dc|c)?/gi)];
  if (!matches.length || matches.length > 24) return null;
  return matches.map((match) => ({ skill: match[1], suffix: match[2] ?? '' }));
}
