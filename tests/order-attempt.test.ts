import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/register/orders/route';
import { createDeviceKey } from '@/lib/core/devices';
import { getStore } from '@/lib/core/store';
import { connect, fakeClover, json, MID } from './helpers';

const attemptId = 'a1000000-0000-4000-a000-000000000001';
const sale = { attemptId, lines: [{ itemId: 'ITEMSODA0001', quantity: 1 }] };
let key: string;
let calls: ReturnType<typeof fakeClover>;
let atomic: () => Response;
const orders = () => calls.filter(c => c.path.endsWith('/atomic_order/orders'));
const send = (body: object = sale, bearer = key) => POST(new Request('https://app.example.ca/api/register/orders', {
  method: 'POST', headers: { authorization: 'Bearer ' + bearer, 'content-type': 'application/json' },
  body: JSON.stringify(body),
}));

beforeEach(async () => {
  atomic = () => json({ id: 'ORDER0000001', total: 500 });
  calls = fakeClover([url => {
    if (url.pathname.endsWith('/items')) return { elements: [{ id: 'ITEMSODA0001', name: 'Soda', price: 500, priceType: 'FIXED' }] };
    if (url.pathname.endsWith('/atomic_order/orders')) return atomic();
  }]);
  await connect();
  key = (await createDeviceKey(MID, 'Counter', 'register')).key;
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('register order attempts', () => {
  it.each([undefined, '', 'wrong', attemptId.replace('-4', '-1'), [attemptId]])('rejects invalid attempt %j', async id => {
    expect((await send({ ...sale, attemptId: id })).status).toBe(400);
    expect(orders()).toHaveLength(0);
  });

  it('returns the saved order after a retry, independently of key ordering, UUID case and PIN', async () => {
    const write = vi.spyOn(getStore(), 'setKv');
    const first = await send({ ...sale, managerPin: 'sensitive-test', note: 'private-note' });
    expect(await first.json()).toMatchObject({ ok: true, attemptId, orderId: 'ORDER0000001', replayed: false, totalCents: 500 });
    const retry = await send({ note: 'private-note', attemptId: attemptId.toUpperCase(), lines: [{ quantity: 1, itemId: 'ITEMSODA0001' }] });
    expect(await retry.json()).toMatchObject({ attemptId, replayed: true, orderId: 'ORDER0000001', reconciliationRequired: true });
    expect(orders()).toHaveLength(1);
    expect(JSON.stringify(write.mock.calls)).not.toMatch(/sensitive-test|private-note/);
  });

  it('requires authorization on replay', async () => {
    expect((await send()).status).toBe(200);
    expect((await send(sale, 'not-a-device')).status).toBe(401);
    expect(orders()).toHaveLength(1);
  });

  it.each([{ note: 'new' }, { discount: { percent: 2 } }, { serviceCharge: true }, { customerId: 'CUST00000001' },
    { lines: [{ ...sale.lines[0], quantity: 2 }] }])('rejects changed sale %j', async changes => {
    expect((await send()).status).toBe(200);
    expect((await send({ ...sale, ...changes })).status).toBe(409);
    expect(orders()).toHaveLength(1);
  });

  it('has only one fresh response under concurrency', async () => {
    const results = await Promise.all(Array.from({ length: 6 }, async () => (await send()).json()));
    expect(orders()).toHaveLength(1);
    expect(results.filter(r => r.ok && r.replayed === false)).toHaveLength(1);
    expect(results.filter(r => r.reconciliationRequired)).toHaveLength(5);
  });

  it.each([null, '', ' ', -1, 1.5, false, 0])('keeps a real zero distinct from an unknown Base total %j', async total => {
    atomic = () => json({ id: 'ORDER0000001', total });
    expect(await (await send()).json()).toMatchObject({ totalCents: total === 0 ? 0 : null, reconciliationRequired: total !== 0 });
  });

  it.each(['interrupted', 'missing', 'offline', 'invalid-id'])('blocks a second creation after %s', async reason => {
    atomic = () => {
      if (reason === 'offline') throw new Error('offline');
      if (reason === 'missing') return json({});
      if (reason === 'invalid-id') return json({ id: '  ', total: 42 });
      return new Response(new ReadableStream({ start(c) { c.error(new Error('lost')); } }));
    };
    expect(await (await send()).json()).toMatchObject({ ok: false, attemptId, reconciliationRequired: true });
    expect((await send()).status).toBe(409);
    expect(orders()).toHaveLength(1);
  });

  it('does not send when the store cannot reserve the attempt', async () => {
    vi.spyOn(getStore(), 'claim').mockRejectedValue(new Error('down'));
    expect((await send()).status).toBe(503);
    expect(orders()).toHaveLength(0);
  });

  it('keeps the known order ID on a failed receipt write and blocks a retry', async () => {
    const store = getStore();
    const set = store.setKv.bind(store);
    vi.spyOn(store, 'setKv').mockImplementation(async (k, v) => {
      if (k.includes(':order-attempt:')) throw new Error('down');
      await set(k, v);
    });
    expect(await (await send()).json()).toMatchObject({ orderId: 'ORDER0000001', reconciliationRequired: true });
    expect((await send()).status).toBe(409);
    expect(orders()).toHaveLength(1);
  });

  it('does not create orders in production using transient storage', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect((await send()).status).toBe(503);
    expect(orders()).toHaveLength(0);
  });
});

describe('order journal boundaries', () => {
  it('isolates the same ticket ID across merchants', async () => {
    const other = 'MERCHANT0002';
    await connect(other);
    const otherKey = (await createDeviceKey(other, 'Other counter', 'register')).key;
    expect(await (await send()).json()).toMatchObject({ replayed: false });
    expect(await (await send(sale, otherKey)).json()).toMatchObject({ replayed: false });
    expect(orders()).toHaveLength(2);
  });

  it.each([401, 429])('reports shared kit retry after HTTP %i and never repeats it on replay', async status => {
    atomic = () => orders().length === 1
      ? new Response('', { status, headers: { 'retry-after': '0' } })
      : json({ id: 'ORDER0000001', total: 500 });
    expect(await (await send()).json()).toMatchObject({ orderId: 'ORDER0000001', replayed: false });
    expect(await (await send()).json()).toMatchObject({ replayed: true, reconciliationRequired: true });
    expect(orders()).toHaveLength(2);
  });

  it('keeps a confirmed receipt after a service charge and never adds the fee twice', async () => {
    const ticket = { ...sale, serviceCharge: true };
    const first = await (await send(ticket)).json();
    expect(first).toMatchObject({ orderId: 'ORDER0000001', replayed: false, reconciliationRequired: true });
    const count = calls.length;
    expect(await (await send(ticket)).json()).toEqual({ ...first, replayed: true });
    expect(calls).toHaveLength(count);
    expect(orders()).toHaveLength(1);
  });

  it('never reserves an invalid cart', async () => {
    expect((await send({ ...sale, lines: [{ ...sale.lines[0], modifierIds: 'bad' }] })).status).toBe(422);
    expect((await send()).status).toBe(200);
    expect(orders()).toHaveLength(1);
  });
});
