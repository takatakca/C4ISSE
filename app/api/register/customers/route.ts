import { isCtx, requireMerchantOrDevice } from '@/lib/core/guard';
import { fail, ok, readJson } from '@/lib/core/http';
import { createCustomer, findCustomersByPhone } from '@/lib/domain/checkout';

export const dynamic = 'force-dynamic';

// Premium. GET ?phone=514… → the merchant's Clover customers with that phone (any format typed in Clover).
// POST { firstName, lastName, phone, email? } → adds the customer in Clover (marketing off). Nothing is kept here.
export async function GET(req: Request) {
  const c = await requireMerchantOrDevice(req, 'premium', { action: 'register.customers' });
  if (!isCtx(c)) return c;
  const phone = new URL(req.url).searchParams.get('phone') ?? '';
  const r = await findCustomersByPhone(c.merchantId, phone);
  return r.ok ? ok({ customers: r.customers }) : fail(r.error, r.error === 'Invalid phone number' ? 422 : 502);
}

export async function POST(req: Request) {
  const c = await requireMerchantOrDevice(req, 'premium', { action: 'register.customers', audit: 'always' });
  if (!isCtx(c)) return c;
  const b = await readJson(req);
  if (!b) return fail('JSON body required');
  const r = await createCustomer(c.merchantId, b);
  return r.ok ? ok({ customer: r.customer }) : fail(r.error, /required|Invalid/.test(r.error) ? 422 : 502);
}
