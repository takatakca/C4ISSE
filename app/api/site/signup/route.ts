import { fail, ok, readJson } from '@/lib/core/http';
import { rateLimited, signup } from '@/lib/domain/site';

export const dynamic = 'force-dynamic';

// Sign-up pop-up (public). { email, consent: true, lang, consentText } — consent is an unticked box the visitor ticks;
// the purpose is stated next to it. A hidden "website" field catches robots.
export async function POST(req: Request) {
  if (rateLimited(req, 'signup')) return fail('Too many attempts. Try again in a few minutes.', 429);
  const b = await readJson(req);
  if (!b) return fail('JSON body required');
  if (typeof b.website === 'string' && b.website.trim()) return ok({ already: false });
  const r = await signup({ email: b.email, consent: b.consent, lang: b.lang, consentText: b.consentText, source: b.source });
  return r.ok ? ok({ already: r.already }) : fail(r.error, 422);
}
