import { readMenu, validateCart, createCloverOrder, type CartLine } from '@/lib/clover/menu';
import { tierAtLeast } from '@/lib/app';
import { roleAtLeast } from '@/lib/core/roles';
import { audit } from '@/lib/core/audit';
import { isCtx, requireMerchantOrDevice } from '@/lib/core/guard';
import { fail, ok, readJson } from '@/lib/core/http';
import { checkManagerPin, createRegisterOrder, discountPct, hasPremiumExtras, needsManagerPin, readAdjustments } from '@/lib/domain/checkout';

export const dynamic = 'force-dynamic';

// { lines: [{ itemId, quantity, modifierIds?, note? }], note? } → checked against the live Clover menu → Clover order.
// The device then takes the payment on that order with Clover's Payments API.
// Premium extras: { discount: { amountCents } | { percent, name? }, serviceCharge: true, customerId }.
// VIP: above the merchant's discount limit, { managerPin } is required (checked and logged).
export async function POST(req: Request) {
  const c = await requireMerchantOrDevice(req, 'base', { action: 'register.sell' });
  if (!isCtx(c)) return c;
  const b = await readJson(req);
  if (!b || !Array.isArray(b.lines)) return fail('{ lines: [...] } required');
  const m = await readMenu(c.merchantId);
  if (!m.ok) return fail(m.error, 502);
  const v = validateCart(m.menu, b.lines as CartLine[]);
  if (!v.ok) return fail(v.error, 422);
  const note = typeof b.note === 'string' ? b.note : undefined;

  const a = readAdjustments(b, v.subtotalCents);
  if (!a.ok) return fail(a.error, 422);
  if (!hasPremiumExtras(a.adj)) {
    const r = await createCloverOrder(c.merchantId, b.lines as CartLine[], { title: 'C4ISSE', note });
    return r.ok ? ok({ orderId: r.orderId, totalCents: r.totalCents, estimate: v }) : fail(r.error, 502);
  }
  if (!tierAtLeast(c.tier, 'premium')) return fail('Discounts, service charge and customers are part of the Premium plan.', 402, { need: 'premium' });
  // Managers and up signed in on the dashboard are the approvers themselves; devices and employees need the PIN.
  if (tierAtLeast(c.tier, 'vip') && (c.device || !roleAtLeast(c.role, 'manager'))) {
    const pct = discountPct(a.adj, v.subtotalCents);
    if (await needsManagerPin(c.merchantId, pct)) {
      const pin = await checkManagerPin(c.merchantId, typeof b.managerPin === 'number' ? String(b.managerPin) : b.managerPin);
      await audit(c.merchantId, { action: 'register.manager_pin.check:discount', outcome: pin === 'ok' ? 'allowed' : 'refused', actor: c.actor, role: c.role, verified: c.verified, method: 'POST', path: '/api/register/orders' }).catch(() => undefined);
      if (pin !== 'ok') return fail(pin === 'locked' ? 'Manager PIN locked for 15 minutes.' : 'This discount needs the manager PIN.', pin === 'locked' ? 423 : 403, { needManagerPin: true });
    }
  }
  const r = await createRegisterOrder(c.merchantId, b.lines as CartLine[], a.adj, { note });
  if (!r.ok) return fail(r.error, 502);
  return ok({ orderId: r.orderId, totalCents: r.totalCents, estimate: v, discountCents: a.adj.discount?.amountCents ?? 0, warnings: r.warnings });
}
