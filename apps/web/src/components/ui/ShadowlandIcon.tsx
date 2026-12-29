import type { SVGProps } from 'react';

/** Shadowland's pagoda gate, drawn like the lucide icons around it. */
export function ShadowlandIcon({ strokeWidth = 2, ...props }: SVGProps<SVGSVGElement>) {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" {...props}>
    <path d="M12 2v2M4 10c3.500 0 6.500-2 8-6 1.500 4 4.500 6 8 6zM7 10v3.500M17 10v3.500M2 17.500c2.500 0 4.500-1.500 5-4h10c.5 2.500 2.500 4 5 4zM5 17.500V22M19 17.500V22M3 22h18M10 22v-2.500h4V22" />
  </svg>;
}
