import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { GET } from '@/app/api/site/lang/route';

describe('C4ISSE public language selector', () => {
  it.each([
    ['/', 'es', '/es'],
    ['/es', 'fr', '/'],
    ['/es', 'en', '/'],
    ['/legal/confidentialite', 'es', '/es/privacidad'],
    ['/legal/privacy', 'es', '/es/privacidad'],
    ['/es/privacidad', 'fr', '/legal/confidentialite'],
    ['/es/privacidad', 'en', '/legal/privacy'],
    ['/legal/privacy', 'fr', '/legal/confidentialite'],
    ['/legal/confidentialite', 'en', '/legal/privacy'],
    ['/legal/conditions', 'en', '/legal/terms'],
    ['/legal/terms', 'fr', '/legal/conditions'],
    ['/vie-privee', 'es', '/vie-privee'],
    ['/app/account', 'fr', '/app/account'],
  ])('preserves the query and fragment from %s to %s', async (path, lang, translated) => {
    const suffix = '?from=help&tag=a%20b&tag=c#rights';
    const query = new URLSearchParams({ lang, back: path + suffix });
    const response = await GET(new NextRequest(`http://localhost:3000/api/site/lang?${query}`));
    expect(response.status).toBe(307);
    expect(response.headers.get('location')).toBe(translated + suffix);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('set-cookie')).toContain(`site_lang=${lang}`);
  });

  it('keeps the Spanish home fallback separate from pages with no translation', async () => {
    const query = new URLSearchParams({ lang: 'es', back: '/legal/terms?from=help#terms' });
    const response = await GET(new NextRequest(`http://localhost:3000/api/site/lang?${query}`));
    expect(response.headers.get('location')).toBe('/es');
  });
});
