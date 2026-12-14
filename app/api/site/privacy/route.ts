import { readOnlyMerchants } from '@/lib/app';
import { adminAuthorized } from '@/lib/core/admin';
import { fail, ok, readJson } from '@/lib/core/http';
import { getStore } from '@/lib/core/store';
import { closePrivacyRequest, privacyDesk, privacyRequest, rateLimited } from '@/lib/domain/site';

export const dynamic = 'force-dynamic';

// Loi 25 rights. Public: POST { kind: access|rectification|deletion|withdrawal, email, message?, lang? } → a reference
// and the answer deadline (30 days). Withdrawal/deletion remove the newsletter sign-up at once.
// Privacy officer (Authorization: Bearer ADMIN_TOKEN): GET = the desk; PATCH { reference, note } = request answered;
// PATCH { purgeMerchant: "<Clover merchant id>" } = every record of that merchant deleted (verified deletion request).
export async function POST(req: Request) {
  if (rateLimited(req, 'privacy')) return fail('Too many attempts. Try again in a few minutes.', 429);
  const b = await readJson(req);
  if (!b) return fail('JSON body required');
  if (typeof b.website === 'string' && b.website.trim()) return ok({ reference: null });
  const r = await privacyRequest({ kind: b.kind, email: b.email, message: b.message, lang: b.lang });
  return r.ok ? ok({ reference: r.request.reference, dueBy: r.request.dueBy, status: r.request.status }) : fail(r.error, 422);
}

export async function GET(req: Request) {
  if (!adminAuthorized(req)) return fail('Unauthorized', 401);
  const withSignups = new URL(req.url).searchParams.get('signups') === '1';
  return ok(await privacyDesk({ withSignups }));
}

export async function PATCH(req: Request) {
  if (!adminAuthorized(req)) return fail('Unauthorized', 401);
  const b = await readJson(req);
  if (!b) return fail('JSON body required');
  if (typeof b.purgeMerchant === 'string') {
    const mid = b.purgeMerchant.trim();
    if (!/^[A-Z0-9]{8,20}$/.test(mid)) return fail('Unknown merchant id');
    if (readOnlyMerchants().has(mid)) return fail('Read-only merchant', 403);
    await getStore().purgeMerchant(mid);
    return ok({ purged: mid });
  }
  if (typeof b.reference !== 'string') return fail('reference required');
  return (await closePrivacyRequest(b.reference, String(b.note ?? ''))) ? ok() : fail('Not found', 404);
}
