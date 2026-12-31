// C4ISSE register — what the Premium and VIP plans add to a counter sale (README « Ce qui reste », 2026-12-08):
//  - Premium: find the customer by phone in Clover (or add them), a discount (amount or %) and the merchant's own
//    Clover service charge on the order;
//  - VIP: manager PIN ("NIP gérant") — above the merchant's discount limit, the sale needs the manager PIN; every
//    check is in the activity log; 5 wrong PINs lock it for 15 minutes.
// Everything is written in the merchant's own Clover account (orders, customers); C4ISSE keeps only the PIN hash.
import crypto from 'node:crypto';
import { cloverGet, cloverPost, mpath } from '../clover/api';
import type { CartLine } from '../clover/menu';
import { normalizePhone } from '../core/phone';
import { getStore } from '../core/store';

// ---------- customers (Clover Customers API, permission Customers R/W) ----------
export interface RegisterCustomer { id: string; name: string; phone: string | null; email: string | null }

const toCustomer = (c: any): RegisterCustomer => ({
  id: String(c.id),
  name: [c.firstName, c.lastName].filter(Boolean).join(' ').trim() || '—',
  phone: c.phoneNumbers?.elements?.[0]?.phoneNumber ?? null,
  email: c.emailAddresses?.elements?.[0]?.emailAddress ?? null,
});

/** The ways a 10-digit North American number is commonly typed in Clover. */
export function phoneVariants(raw: string): string[] {
  const e164 = normalizePhone(raw);
  if (!e164) return [];
  const d = e164.replace(/^\+1/, '');
  if (!/^\d{10}$/.test(d)) return [e164];
  return [...new Set([d, `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`, `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`, `${d.slice(0, 3)} ${d.slice(3, 6)}-${d.slice(6)}`, e164, `1${d}`])];
}

/** Customers whose Clover phone matches (same digits, whatever the format typed in Clover). */
export async function findCustomersByPhone(merchantId: string, raw: string): Promise<{ ok: true; customers: RegisterCustomer[] } | { ok: false; error: string }> {
  const variants = phoneVariants(raw);
  if (!variants.length) return { ok: false, error: 'Invalid phone number' };
  const want = (normalizePhone(raw) ?? '').replace(/\D/g, '').slice(-10);
  const found = new Map<string, RegisterCustomer>();
  for (const v of variants) {
    const r = await cloverGet<any>(merchantId, mpath(merchantId, '/customers'), { filter: `phoneNumber=${v}`, expand: 'phoneNumbers,emailAddresses', limit: 10 });
    if (!r.ok) return { ok: false, error: r.error ?? 'Clover did not answer' };
    for (const c of r.json?.elements ?? []) {
      const cust = toCustomer(c);
      const digits = String(cust.phone ?? '').replace(/\D/g, '').slice(-10);
      if (digits === want) found.set(cust.id, cust);
    }
    if (found.size) break;
  }
  return { ok: true, customers: [...found.values()] };
}

/** Add a customer in Clover from the counter (name + phone; email optional). Marketing is off unless asked. */
export async function createCustomer(merchantId: string, input: { firstName?: unknown; lastName?: unknown; phone?: unknown; email?: unknown }): Promise<{ ok: true; customer: RegisterCustomer } | { ok: false; error: string }> {
  const phone = normalizePhone(String(input.phone ?? ''));
  const firstName = String(input.firstName ?? '').trim().slice(0, 60);
  const lastName = String(input.lastName ?? '').trim().slice(0, 60);
  const email = String(input.email ?? '').trim().toLowerCase().slice(0, 200);
  if (!phone) return { ok: false, error: 'A valid phone number is required' };
  if (!firstName && !lastName) return { ok: false, error: 'A name is required' };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'Invalid email' };
  const r = await cloverPost<any>(merchantId, mpath(merchantId, '/customers'), {
    firstName, lastName, marketingAllowed: false,
    phoneNumbers: [{ phoneNumber: phone }],
    ...(email ? { emailAddresses: [{ emailAddress: email }] } : {}),
  });
  if (!r.ok || !r.json?.id) return { ok: false, error: r.error ?? 'Clover did not create the customer' };
  return { ok: true, customer: { id: String(r.json.id), name: `${firstName} ${lastName}`.trim(), phone, email: email || null } };
}

// ---------- discount and service charge ----------
export interface Adjustments {
  discount: { name: string; amountCents: number; percent: number | null } | null;
  serviceCharge: boolean;
  customerId: string | null;
}

/**
 * Checks the Premium extras of a sale against the cart subtotal. A discount is { amountCents } or { percent }
 * (0–100), never more than the subtotal. Clover computes the taxes after the discount.
 */
export function readAdjustments(b: Record<string, any>, subtotalCents: number): { ok: true; adj: Adjustments } | { ok: false; error: string } {
  let discount: Adjustments['discount'] = null;
  if (b.discount != null) {
    const d = b.discount;
    if (typeof d !== 'object') return { ok: false, error: 'discount must be { amountCents } or { percent }' };
    const name = String(d.name ?? '').trim().slice(0, 60) || 'Rabais C4ISSE';
    if (d.percent != null) {
      const p = Number(d.percent);
      if (!Number.isFinite(p) || p <= 0 || p > 100) return { ok: false, error: 'percent must be between 0 and 100' };
      // Integer basis points keep half-cent ties exact. Preserve finer input rates for the calculation.
      const basisPoints = Math.round(p * 100);
      const percent = basisPoints / 100;
      const amountCents = p === percent
        ? Math.round((subtotalCents * basisPoints) / 10_000)
        : Math.round((subtotalCents * p) / 100);
      discount = { name, percent, amountCents };
    } else {
      const a = Number(d.amountCents);
      if (!Number.isInteger(a) || a <= 0) return { ok: false, error: 'amountCents must be a positive whole number of cents' };
      if (a > subtotalCents) return { ok: false, error: 'The discount is larger than the sale' };
      discount = { name, percent: null, amountCents: a };
    }
  }
  const customerId = b.customerId == null ? null : String(b.customerId).trim();
  if (customerId != null && !/^[A-Z0-9]{6,20}$/.test(customerId)) return { ok: false, error: 'Unknown customer id' };
  return { ok: true, adj: { discount, serviceCharge: b.serviceCharge === true, customerId } };
}

export const hasPremiumExtras = (a: Adjustments) => !!a.discount || a.serviceCharge || !!a.customerId;

/** Discount as a share of the subtotal, in % (for the manager-PIN rule). */
export const discountPct = (a: Adjustments, subtotalCents: number) => (!a.discount || subtotalCents <= 0 ? 0 : (a.discount.amountCents / subtotalCents) * 100);

function orderTotalCents(value: unknown): number | null {
  const cents = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
  return typeof cents === 'number' && Number.isSafeInteger(cents) && cents >= 0 ? cents : null;
}

/**
 * The Clover order of a sale with its extras: the atomic order carries the discount (negative amount); then the
 * customer is attached and the merchant's default service charge is applied. If a follow-up step fails, the order
 * stays (it is real) and the answer says which step failed — never a silent half-sale.
 */
export async function createRegisterOrder(merchantId: string, lines: CartLine[], adj: Adjustments, opts: { note?: string } = {}): Promise<{ ok: true; orderId: string; totalCents: number | null; warnings: string[] } | { ok: false; error: string }> {
  const lineItems = lines.flatMap((l) => Array.from({ length: Number(l.quantity) }, () => ({
    item: { id: l.itemId },
    ...(l.modifierIds?.length ? { modifications: [...new Set(l.modifierIds)].map((id) => ({ modifier: { id } })) } : {}),
    ...(l.note ? { note: String(l.note).slice(0, 120) } : {}),
  })));
  const orderCart: Record<string, unknown> = { lineItems, title: 'C4ISSE', ...(opts.note ? { note: opts.note.slice(0, 255) } : {}) };
  if (adj.discount) orderCart.discounts = [{ name: adj.discount.name, amount: -adj.discount.amountCents }];
  const r = await cloverPost<any>(merchantId, mpath(merchantId, '/atomic_order/orders'), { orderCart });
  if (!r.ok || typeof r.json?.id !== 'string' || !r.json.id.trim()) return { ok: false, error: r.error ?? 'Clover did not return an order id.' };
  const orderId = String(r.json.id);
  // Once the order ID is known, even a broken response body must preserve it.
  // Never infer failure of a write from an interrupted acknowledgement.
  const warnings: string[] = [];
  if (adj.customerId) {
    const c = await cloverPost(merchantId, mpath(merchantId, `/orders/${encodeURIComponent(orderId)}`), {
      customers: [{ id: adj.customerId }],
    }).catch(() => null);
    if (!c?.ok) warnings.push('Customer attachment unconfirmed. Check the existing order in Clover.');
  }
  if (adj.serviceCharge) {
    const sc = await cloverGet(merchantId, mpath(merchantId, '/default_service_charge')).catch(() => null);
    if (!sc?.ok) warnings.push('Could not read the default service charge. No charge requested.');
    else if (!sc.json?.id || sc.json.enabled === false) warnings.push('no service charge is set up in Clover (Setup → Service charge)');
    else {
      const a = await cloverPost(merchantId, mpath(merchantId, `/orders/${encodeURIComponent(orderId)}/service_charge`), {
        id: sc.json.id, name: sc.json.name, percentageDecimal: sc.json.percentageDecimal,
      }).catch(() => null);
      if (!a?.ok) warnings.push('Service charge unconfirmed. Check the existing order in Clover.');
    }
  }
  let totalCents = orderTotalCents(r.json.total);
  if (adj.customerId || adj.serviceCharge) {
    // The order already exists, even if the response body is interrupted during the final read.
    const fresh = await cloverGet(merchantId, mpath(merchantId, `/orders/${encodeURIComponent(orderId)}`)).catch(() => null);
    const confirmed = fresh?.ok ? orderTotalCents(fresh.json?.total) : null;
    // A pre-charge amount is never a reliable fallback after requesting a service charge.
    if (confirmed !== null || adj.serviceCharge) totalCents = confirmed;
  }
  if (totalCents === null) warnings.push('Order total unconfirmed. Verify the existing order in Clover before taking payment.');
  return { ok: true, orderId, totalCents, warnings };
}

// ---------- manager PIN (VIP) ----------
export const MANAGER = 'manager_pin';
export const PIN_MAX_TRIES = 5;
export const PIN_LOCK_MINUTES = 15;
export interface ManagerPin { salt: string; hash: string; discountLimitPct: number; failures: number; lockedUntil: string | null; updatedAt: string; updatedBy: string }

const pinHash = (pin: string, salt: string) => crypto.scryptSync(pin, salt, 32).toString('hex');
export const validPin = (pin: unknown): pin is string => typeof pin === 'string' && /^\d{4,8}$/.test(pin) && !/^(\d)\1+$/.test(pin) && !['1234', '12345', '123456', '1234567', '12345678'].includes(pin);

/** Set (or change) the manager PIN and the discount limit above which it is asked (0 = every discount). */
export async function setManagerPin(merchantId: string, pin: unknown, discountLimitPct: unknown, by: string): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!validPin(pin)) return { ok: false, error: 'The PIN must be 4 to 8 digits, not all the same digit nor 1234…' };
  const limit = Number(discountLimitPct ?? 0);
  if (!Number.isFinite(limit) || limit < 0 || limit > 100) return { ok: false, error: 'discountLimitPct must be between 0 and 100' };
  const salt = crypto.randomBytes(16).toString('hex');
  const rec: ManagerPin = { salt, hash: pinHash(pin, salt), discountLimitPct: limit, failures: 0, lockedUntil: null, updatedAt: new Date().toISOString(), updatedBy: by.slice(0, 80) };
  await getStore().put(MANAGER, merchantId, merchantId, rec);
  return { ok: true };
}

export async function managerPinStatus(merchantId: string): Promise<{ set: boolean; discountLimitPct: number | null; lockedUntil: string | null; updatedAt: string | null }> {
  const d = await getStore().get<ManagerPin>(MANAGER, merchantId);
  return d ? { set: true, discountLimitPct: d.data.discountLimitPct, lockedUntil: d.data.lockedUntil, updatedAt: d.data.updatedAt } : { set: false, discountLimitPct: null, lockedUntil: null, updatedAt: null };
}

export async function removeManagerPin(merchantId: string): Promise<void> {
  await getStore().remove(MANAGER, merchantId);
}

/** Checks a PIN; counts failures and locks after PIN_MAX_TRIES. */
export async function checkManagerPin(merchantId: string, pin: unknown, now = Date.now()): Promise<'ok' | 'not_set' | 'wrong' | 'locked'> {
  const store = getStore();
  const d = await store.get<ManagerPin>(MANAGER, merchantId);
  if (!d) return 'not_set';
  const rec = d.data;
  if (rec.lockedUntil && Date.parse(rec.lockedUntil) > now) return 'locked';
  const good = typeof pin === 'string' && /^\d{4,8}$/.test(pin) && crypto.timingSafeEqual(Buffer.from(pinHash(pin, rec.salt), 'hex'), Buffer.from(rec.hash, 'hex'));
  if (good) {
    if (rec.failures || rec.lockedUntil) await store.put(MANAGER, merchantId, merchantId, { ...rec, failures: 0, lockedUntil: null });
    return 'ok';
  }
  const failures = rec.failures + 1;
  const lockedUntil = failures >= PIN_MAX_TRIES ? new Date(now + PIN_LOCK_MINUTES * 60_000).toISOString() : null;
  await store.put(MANAGER, merchantId, merchantId, { ...rec, failures: lockedUntil ? 0 : failures, lockedUntil });
  return lockedUntil ? 'locked' : 'wrong';
}

/** VIP rule: does this sale need the manager PIN? (PIN set, and the discount is above the merchant's limit.) */
export async function needsManagerPin(merchantId: string, pct: number): Promise<boolean> {
  if (pct <= 0) return false;
  const d = await getStore().get<ManagerPin>(MANAGER, merchantId);
  return !!d && pct > d.data.discountLimitPct;
}
