import NextImage, { type ImageProps } from 'next/image';
import { resolveMffImageUrl } from '@mff-data-hub/data/images';

type MffImageProps = ImageProps & { 'data-fallback'?: string };

/** Serve verified, full-resolution assets from this app and share their browser cache. */
export default function MffImage({ src, 'data-fallback': fallback, ...props }: MffImageProps) {
  return <NextImage {...props} src={typeof src === 'string' ? resolveMffImageUrl(src) : src}
    {...(fallback ? { 'data-fallback': resolveMffImageUrl(fallback) } : {})} />;
}
