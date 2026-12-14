import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('Cloudflare Pages security headers', () => {
  it('applies anti-framing, nosniff, HTTPS and referrer rules to every page', () => {
    const headers = readFileSync(new URL('../../public/_headers', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    const global = headers.slice(headers.indexOf('/*\n'), headers.indexOf('\n\n', headers.indexOf('/*\n')));
    for (const rule of ['X-Frame-Options: DENY', "frame-ancestors 'none'", 'X-Content-Type-Options: nosniff', 'Strict-Transport-Security: max-age=31536000', 'Referrer-Policy: strict-origin-when-cross-origin']) {
      expect(global).toContain(rule);
    }
  });
});
