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
