import { slugify } from './identity';
import { normalizeMffSourceImageUrl } from './imageUrls';

export function comicCardSourceKey(imageUrl?: string) {
  if (!imageUrl) return undefined;
  return /^https?:\/\/(?:www\.)?thanosvibs\.money(\/images\/cards\/[^/?#]+)(?:[?#]|$)/i
    .exec(normalizeMffSourceImageUrl(imageUrl))?.[1];
}

export function comicCardLocalStem(imageUrl: string) {
  const filename = new URL(imageUrl).pathname.split('/').at(-1) ?? '';
  return slugify(filename.replace(/\.[^.]+$/, ''));
}

export function comicCardAssetKeys(card: { imageUrl?: string; localImageUrl?: string }) {
  const source = comicCardSourceKey(card.imageUrl);
  const stem = source && comicCardLocalStem(normalizeMffSourceImageUrl(source));
  return [card.localImageUrl, source, stem ? `/mff-assets/cards/${stem}.webp` : undefined]
    .filter((key): key is string => !!key);
}
