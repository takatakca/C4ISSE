import { audit } from '@/lib/core/audit';
import { isCtx, requireMerchant, requireMerchantOrDevice } from '@/lib/core/guard';
import { fail, ok, readJson } from '@/lib/core/http';
import { checkManagerPin, managerPinStatus, removeManagerPin, setManagerPin } from '@/lib/domain/checkout';

export const dynamic = 'force-dynamic';

// VIP — manager PIN ("NIP gérant"). GET: is a PIN set, the discount limit, a lock. PUT { pin, discountLimitPct }:
// set or change it (owner/admin). DELETE: remove it. POST { pin, reason }: a device checks a PIN for an override;
// every check is written in the activity log; 5 wrong PINs lock it for 15 minutes. The PIN itself is never stored.
export async function GET(req: Request) {
  const c = await requireMerchant(req, 'vip', { action: 'register.manager_pin' });
  if (!isCtx(c)) return c;
  return ok(await managerPinStatus(c.merchantId));
}

export async function PUT(req: Request) {
  const c = await requireMerchant(req, 'vip', { action: 'register.manager_pin', audit: 'always' });
  if (!isCtx(c)) return c;
  const b = await readJson(req);
  if (!b) return fail('JSON body required');
  const r = await setManagerPin(c.merchantId, typeof b.pin === 'number' ? String(b.pin) : b.pin, b.discountLimitPct, c.actor);
  return r.ok ? ok(await managerPinStatus(c.merchantId)) : fail(r.error, 422);
}

export async function DELETE(req: Request) {
  const c = await requireMerchant(req, 'vip', { action: 'register.manager_pin', audit: 'always' });
  if (!isCtx(c)) return c;
  await removeManagerPin(c.merchantId);
  return ok({ set: false });
}

export async function POST(req: Request) {
  const c = await requireMerchantOrDevice(req, 'vip', { action: 'register.sell' });
  if (!isCtx(c)) return c;
  const b = await readJson(req);
  if (!b) return fail('JSON body required');
  const reason = String(b.reason ?? 'override').replace(/[^\w .:-]/g, '').slice(0, 40) || 'override';
  const r = await checkManagerPin(c.merchantId, typeof b.pin === 'number' ? String(b.pin) : b.pin);
  await audit(c.merchantId, { action: `register.manager_pin.check:${reason}`, outcome: r === 'ok' ? 'allowed' : 'refused', actor: c.actor, role: c.role, verified: c.verified, method: 'POST', path: '/api/register/manager' }).catch(() => undefined);
  if (r === 'ok') return ok({ approved: true });
  if (r === 'not_set') return fail('No manager PIN is set (Register → Manager PIN).', 409);
  return fail(r === 'locked' ? 'Too many wrong PINs: locked for 15 minutes.' : 'Wrong PIN.', r === 'locked' ? 423 : 403);
}
