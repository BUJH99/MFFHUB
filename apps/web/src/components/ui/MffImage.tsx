import NextImage, { type ImageProps } from 'next/image';
import { resolveMffImageUrl } from '@mff-data-hub/data/images';

type MffImageProps = ImageProps & { 'data-fallback'?: string };

/** Trait and CTP glyphs are transparent, so they skip the grey backing every other image gets while loading. */
const isGlyph = (src: string) => /\/attributes\/|\/ctp[-_/]/.test(src);

/** Serve verified, full-resolution assets from this app and share their browser cache. */
export default function MffImage({ src, 'data-fallback': fallback, ...props }: MffImageProps) {
  return <NextImage {...props} src={typeof src === 'string' ? resolveMffImageUrl(src) : src} data-glyph={(typeof src === 'string' && isGlyph(src)) || undefined}
    {...(fallback ? { 'data-fallback': resolveMffImageUrl(fallback) } : {})} />;
}
