// C4ISSE register, Premium/VIP extras: customer by phone, discount and service charge, manager PIN.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as orderPOST } from '@/app/api/register/orders/route';
import { POST as pinPOST } from '@/app/api/register/manager/route';
import { GET as customersGET } from '@/app/api/register/customers/route';
import { recentAudit } from '@/lib/core/audit';
import { createDeviceKey } from '@/lib/core/devices';
import { checkManagerPin, createCustomer, createRegisterOrder, discountPct, findCustomersByPhone, needsManagerPin, phoneVariants, readAdjustments, setManagerPin, validPin } from '@/lib/domain/checkout';
import { connect, fakeClover, json, MID } from './helpers';

const ITEMS = { elements: [{ id: 'ITEMSODA0001', name: 'Soda', price: 1000, priceType: 'FIXED', categories: { elements: [{ id: 'CATMAIN00001' }] }, taxRates: { elements: [{ rate: 500000 }, { rate: 997500 }] } }] };
let plan = 'VIP';
let calls: ReturnType<typeof fakeClover>;
let customers: any[] = [];

beforeEach(async () => {
  plan = 'VIP';
  customers = [];
  calls = fakeClover([(u, init) => {
    const p = u.pathname;
    if (p.endsWith('/billing_info')) return { status: 'ACTIVE', appSubscription: { name: plan } };
    if (p.endsWith('/items')) return ITEMS;
    if (p.endsWith('/categories')) return { elements: [{ id: 'CATMAIN00001', name: 'Menu', sortOrder: 1 }] };
    if (p.endsWith('/atomic_order/orders')) return { id: 'ORDER0000001', total: 920 };
    if (p.endsWith('/default_service_charge')) return { id: 'SC0000000001', name: 'Service', percentageDecimal: 100000, enabled: true };
    if (p.endsWith('/service_charge')) return { id: 'SC0000000001' };
    if (/\/orders\/ORDER0000001$/.test(p)) return init?.method === 'POST' ? { id: 'ORDER0000001' } : { id: 'ORDER0000001', total: 1012 };
    if (p.endsWith('/customers') && (init?.method ?? 'GET') === 'GET') {
      const f = u.searchParams.get('filter') ?? '';
      return { elements: customers.filter((c) => `phoneNumber=${c.phoneNumbers.elements[0].phoneNumber}` === f) };
    }
    if (p.endsWith('/customers') && init?.method === 'POST') return { id: 'CUSTNEW00001' };
    return undefined;
  }]);
  await connect();
});
afterEach(() => vi.unstubAllGlobals());

const device = async () => `Bearer ${(await createDeviceKey(MID, 'Comptoir', 'register')).key}`;
const post = (url: string, key: string, body: unknown) => new Request(`https://app.example.ca${url}`, { method: 'POST', headers: { authorization: key, 'content-type': 'application/json' }, body: JSON.stringify(body) });

describe('customers (Premium)', () => {
  it('finds a customer whatever the phone format typed in Clover', async () => {
    expect(phoneVariants('(514) 555-1234')).toContain('514-555-1234');
    customers = [{ id: 'CUST00000001', firstName: 'Ana', lastName: 'Roy', phoneNumbers: { elements: [{ phoneNumber: '514-555-1234' }] } }];
    const r = await findCustomersByPhone(MID, '5145551234');
    expect(r).toEqual({ ok: true, customers: [{ id: 'CUST00000001', name: 'Ana Roy', phone: '514-555-1234', email: null }] });
    expect(await findCustomersByPhone(MID, 'abc')).toMatchObject({ ok: false });
  });

  it('adds a customer with marketing off; needs a name and a phone', async () => {
    expect(await createCustomer(MID, { firstName: 'Ana', phone: 'x' })).toMatchObject({ ok: false });
    expect(await createCustomer(MID, { phone: '5145551234' })).toMatchObject({ ok: false });
    const r = await createCustomer(MID, { firstName: 'Ana', lastName: 'Roy', phone: '514 555 1234' });
    expect(r).toMatchObject({ ok: true, customer: { id: 'CUSTNEW00001', phone: '+15145551234' } });
    expect(calls.find((c) => c.method === 'POST' && c.path.endsWith('/customers'))?.body).toMatchObject({ marketingAllowed: false, phoneNumbers: [{ phoneNumber: '+15145551234' }] });
  });

  it('is refused on the Base plan', async () => {
    plan = 'Base';
    await connect();
    const key = await device();
    const res = await customersGET(new Request('https://app.example.ca/api/register/customers?phone=5145551234', { headers: { authorization: key } }));
    expect(res.status).toBe(402);
  });
});

describe('discount and service charge (Premium)', () => {
  it('checks the discount against the subtotal', () => {
    expect(readAdjustments({ discount: { percent: 10 } }, 2000)).toMatchObject({ ok: true, adj: { discount: { amountCents: 200, percent: 10 } } });
    expect(readAdjustments({ discount: { amountCents: 2500 } }, 2000)).toMatchObject({ ok: false });
    expect(readAdjustments({ discount: { percent: 150 } }, 2000)).toMatchObject({ ok: false });
    expect(readAdjustments({ customerId: 'x;drop' }, 2000)).toMatchObject({ ok: false });
    const a = readAdjustments({ discount: { amountCents: 500 } }, 2000);
    expect(a.ok && discountPct(a.adj, 2000)).toBe(25);
  });

  it('puts the discount in the atomic order, then the customer and the Clover service charge', async () => {
    const r = await createRegisterOrder(MID, [{ itemId: 'ITEMSODA0001', quantity: 1 }], { discount: { name: 'Fidèle', amountCents: 100, percent: null }, serviceCharge: true, customerId: 'CUST00000001' });
    expect(r).toMatchObject({ ok: true, orderId: 'ORDER0000001', totalCents: 1012, warnings: [] });
    expect(calls.find((c) => c.path.endsWith('/atomic_order/orders'))?.body.orderCart.discounts).toEqual([{ name: 'Fidèle', amount: -100 }]);
    expect(calls.find((c) => c.method === 'POST' && /\/orders\/ORDER0000001$/.test(c.path))?.body).toEqual({ customers: [{ id: 'CUST00000001' }] });
    expect(calls.find((c) => c.path.endsWith('/service_charge'))?.body).toMatchObject({ id: 'SC0000000001', percentageDecimal: 100000 });
  });

  it('a plain sale is unchanged; extras are refused on Base', async () => {
    plan = 'Base';
    await connect();
    const key = await device();
    expect((await orderPOST(post('/api/register/orders', key, { lines: [{ itemId: 'ITEMSODA0001', quantity: 1 }] }))).status).toBe(200);
    expect((await orderPOST(post('/api/register/orders', key, { lines: [{ itemId: 'ITEMSODA0001', quantity: 1 }], discount: { percent: 5 } }))).status).toBe(402);
  });
});

describe('manager PIN (VIP)', () => {
  it('refuses weak PINs; never stores the PIN; locks after 5 wrong tries', async () => {
    expect(validPin('1111')).toBe(false);
    expect(validPin('1234')).toBe(false);
    expect(await setManagerPin(MID, '12', 10, 'Owner')).toMatchObject({ ok: false });
    expect(await setManagerPin(MID, '4826', 10, 'Owner')).toEqual({ ok: true });
    expect(await checkManagerPin(MID, '4826')).toBe('ok');
    for (let i = 0; i < 4; i++) expect(await checkManagerPin(MID, '0000')).toBe('wrong');
    expect(await checkManagerPin(MID, '0000')).toBe('locked');
    expect(await checkManagerPin(MID, '4826')).toBe('locked');
    expect(await checkManagerPin(MID, '4826', Date.now() + 16 * 60_000)).toBe('ok');
  });

  it('asks the PIN above the limit, from a device; every check is logged', async () => {
    await setManagerPin(MID, '4826', 10, 'Owner');
    expect(await needsManagerPin(MID, 10)).toBe(false);
    expect(await needsManagerPin(MID, 20)).toBe(true);
    const key = await device();
    const sale = { lines: [{ itemId: 'ITEMSODA0001', quantity: 1 }], discount: { percent: 20 } };
    const refused = await orderPOST(post('/api/register/orders', key, sale));
    expect(refused.status).toBe(403);
    expect(await refused.json()).toMatchObject({ needManagerPin: true });
    const okRes = await orderPOST(post('/api/register/orders', key, { ...sale, managerPin: '4826' }));
    expect(okRes.status).toBe(200);
    expect(await okRes.json()).toMatchObject({ orderId: 'ORDER0000001', discountCents: 200 });
    expect((await pinPOST(post('/api/register/manager', key, { pin: '9999', reason: 'refund' }))).status).toBe(403);
    const log = await recentAudit(MID);
    expect(log.filter((e) => e.action.startsWith('register.manager_pin.check')).map((e) => e.outcome).sort()).toEqual(['allowed', 'refused', 'refused']);
    expect(JSON.stringify(log)).not.toContain('4826');
  });
});

// keep the helper import used
void json;
