import type { SyntheticEvent } from 'react';

/** Try the supplied catalog image once; hide a failed fallback without an error loop. */
export function portraitFallback(event: SyntheticEvent<HTMLImageElement>) {
  const image = event.currentTarget;
  const fallback = image.dataset.fallback;
  if (fallback && image.getAttribute('src') !== fallback) {
    image.srcset = '';
    image.src = fallback;
    return;
  }
  image.style.visibility = 'hidden';
}

export type AvatarTone = Readonly<{ background: string; color: string }>;

export const avatarTones = {
  violet: { background: '#ede9fe', color: '#6d28d9' },
  slate: { background: '#f8fafc', color: '#334155' },
  green: { background: '#e8f2ed', color: '#08694c' },
} as const satisfies Record<string, AvatarTone>;

const escapeXml = (value: string) => value.replace(/[<>&"']/g, (character) => `&#${character.charCodeAt(0)};`);

/** Up to two initials, one per word, so Korean and Latin names both read at small sizes. */
export function avatarInitials(label: string) {
  const words = label.trim().split(/\s+/).filter(Boolean);
  return words.slice(0, 2).map((word) => Array.from(word)[0]).join('').toLocaleUpperCase() || '?';
}

/** A self-contained initials avatar, so a missing portrait never depends on a third-party image service. */
export function initialsAvatarUrl(label: string, tone: AvatarTone = avatarTones.violet) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${tone.background}"/>`
    + `<text x="32" y="32" dy="0.35em" text-anchor="middle" font-family="system-ui,sans-serif" font-size="26" font-weight="700" fill="${tone.color}">${escapeXml(avatarInitials(label))}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** Replace a failed image with the initials avatar once; the avatar itself cannot fail to load. */
export function initialsAvatarFallback(event: SyntheticEvent<HTMLImageElement>, label: string, tone?: AvatarTone) {
  const image = event.currentTarget;
  image.onerror = null;
  image.srcset = '';
  image.src = initialsAvatarUrl(label, tone);
}
