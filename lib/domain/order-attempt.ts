// One attempt per merchant and ticket. Only a digest and a minimal order receipt are durable.
import { createHash } from 'node:crypto';
import { getStore } from '../core/store';
import { fail, ok } from '../core/http';

interface Receipt {
  orderId: string;
  totalCents: number | null;
  estimate: { subtotalCents: number; taxCents: number };
  discountCents: number;
  warnings: string[];
}
interface RecordValue { digest: string; receipt?: Receipt }

export function orderAttempt(merchantId: string, body: Record<string, unknown>) {
  if (typeof body.attemptId !== 'string' ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(body.attemptId)) {
    return fail('A stable UUIDv4 attemptId is required for each ticket.', 400);
  }
  const attemptId = body.attemptId.toLowerCase();
  const store = getStore();
  const key = `m:${merchantId}:order-attempt:${attemptId}`;
  const unavailable = () => fail('Order journal unavailable. Check the order and payment in Clover.', 503,
    { attemptId, reconciliationRequired: true });
  if (process.env.NODE_ENV === 'production' && store.mode !== 'postgres') return unavailable();

  // Keep the order of cart lines and modifiers. Never fingerprint the manager PIN.
  const { lines, note, customerId, serviceCharge, discount } = body;
  const digest = createHash('sha256').update(JSON.stringify({ lines, note, customerId, serviceCharge, discount },
    (_, value) => value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.keys(value).sort().map(k => [k, value[k]])) : value)).digest('hex');
  const uncertain = () => fail('Order not confirmed. Check the order and payment in Clover before continuing.', 409,
    { attemptId, reconciliationRequired: true });

  async function previous() {
    try {
      const saved = await store.getKv<RecordValue>(key);
      if (!saved) return null;
      if (saved.digest !== digest) return fail('This attemptId is already linked to another cart.', 409,
        { attemptId, reconciliationRequired: true });
      if (!saved.receipt) return uncertain();
      return ok({ ...saved.receipt, attemptId, replayed: true, reconciliationRequired: true });
    } catch { return unavailable(); }
  }

  async function submit(create: () => Promise<Receipt | null>) {
    try {
      // A competing worker can win between previous() and claim(). Never release an ambiguous claim.
      if (!await store.claim(key, { digest })) return (await previous()) ?? unavailable();
    } catch { return unavailable(); }
    const receipt = await create().catch(() => null);
    if (!receipt) return uncertain();
    try {
      await store.setKv(key, { digest, receipt });
    } catch {
      return fail('Order created but receipt not confirmed. Reconcile in Clover.', 503,
        { attemptId, orderId: receipt.orderId, reconciliationRequired: true });
    }
    return ok({ ...receipt, attemptId, replayed: false,
      reconciliationRequired: receipt.totalCents === null || receipt.warnings.length > 0 });
  }
  return { previous, submit };
}
