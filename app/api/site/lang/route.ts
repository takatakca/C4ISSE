import { NextResponse, type NextRequest } from 'next/server';
import { languageDestination, safeReturnPath } from '@/lib/domain/site';

export const dynamic = 'force-dynamic';

// C4ISSE site language choice, FR / EN / ES (owner's directive 2026-12-06: always visible, remembered).
// fr|en also set the kit's `lang` cookie (dashboard and legal pages); es is the Spanish public page (/es).
export async function GET(req: NextRequest) {
  const raw = req.nextUrl.searchParams.get('lang');
  const lang = raw === 'en' || raw === 'es' ? raw : 'fr';
  const back = safeReturnPath(req.nextUrl.searchParams.get('back') ?? '/');
  const res = new NextResponse(null, { status: 307, headers: { Location: languageDestination(lang, back), 'Cache-Control': 'no-store' } });
  res.headers.append('Set-Cookie', `site_lang=${lang}; Path=/; SameSite=Lax; Max-Age=31536000`);
  if (lang !== 'es') res.headers.append('Set-Cookie', `lang=${lang}; Path=/; SameSite=Lax; Max-Age=31536000`);
  return res;
}
