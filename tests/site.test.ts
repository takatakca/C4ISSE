// C4ISSE public site: Loi 25 (sign-up consent, rights, retention), FR/EN/ES language choice, offer from the notes.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { GET as langGET } from '@/app/api/site/lang/route';
import { GET as deskGET, PATCH as deskPATCH, POST as privacyPOST } from '@/app/api/site/privacy/route';
import { POST as signupPOST } from '@/app/api/site/signup/route';
import { getStore } from '@/lib/core/store';
import { tierFeatures } from '@/lib/domain';
import { browserLang, languageDestination, newCustomerOffer, preferredLanguage, PRIVACY_REQUESTS, privacyDesk, privacyRequest, purgeSiteData, resetRateLimits, SIGNUPS, SITE, signup, tierFeaturesEs } from '@/lib/domain/site';
import { fakeClover } from './helpers';

const ADMIN = 'admin-token-for-tests-0123456789';
beforeEach(() => { fakeClover(); resetRateLimits(); process.env.ADMIN_TOKEN = ADMIN; });
afterEach(() => { vi.unstubAllGlobals(); delete process.env.ADMIN_TOKEN; });

const jsonReq = (url: string, body: unknown, method = 'POST', headers: Record<string, string> = {}) =>
  new Request(`https://c4isse.example${url}`, { method, headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });

describe('new-customer offer (never an invented amount)', () => {
  it('uses only config/site.json: no discount amount in the notes → the 30-day trial from the notes', () => {
    expect(SITE.newCustomerOffer.discountCad).toBeNull();
    expect(SITE.newCustomerOffer.discountPercent).toBeNull();
    expect(newCustomerOffer('fr')).toMatchObject({ kind: 'trial', title: '30 jours d’essai gratuit' });
    expect(newCustomerOffer('es').title).toBe('30 días de prueba gratis');
  });
  it('shows a discount only when one is configured, and a plain sign-up when nothing is', () => {
    expect(newCustomerOffer('en', { discountCad: 25, discountPercent: null, freeTrialDays: 30 })).toMatchObject({ kind: 'discount' });
    expect(newCustomerOffer('fr', { discountCad: null, discountPercent: null, freeTrialDays: null })).toMatchObject({ kind: 'none', title: 'Restez informé' });
  });
});

describe('sign-up (explicit consent)', () => {
  it('needs a valid email and a ticked consent box; same email = one record', async () => {
    expect(await signup({ email: 'bad', consent: true, lang: 'fr' })).toEqual({ ok: false, error: 'email' });
    expect(await signup({ email: 'a@b.ca', consent: 'on', lang: 'fr' })).toEqual({ ok: false, error: 'consent' });
    expect(await signup({ email: 'Ana@Resto.ca', consent: true, lang: 'es' })).toEqual({ ok: true, already: false });
    expect(await signup({ email: 'ana@resto.ca', consent: true, lang: 'fr' })).toEqual({ ok: true, already: true });
    const all = await getStore().list<any>(SIGNUPS, { merchantId: '_site' });
    expect(all).toHaveLength(1);
    expect(all[0].data).toMatchObject({ email: 'ana@resto.ca', lang: 'es', purpose: expect.stringContaining('C4ISSE') });
  });
  it('the route refuses robots and floods', async () => {
    expect((await signupPOST(jsonReq('/api/site/signup', { email: 'x@y.ca', consent: true, website: 'spam' }))).status).toBe(200);
    expect(await getStore().list(SIGNUPS, { merchantId: '_site' })).toHaveLength(0);
    for (let i = 0; i < 8; i++) await signupPOST(jsonReq('/api/site/signup', { email: `p${i}@y.ca`, consent: true }));
    expect((await signupPOST(jsonReq('/api/site/signup', { email: 'z@y.ca', consent: true }))).status).toBe(429);
  });
});

describe('Loi 25 rights', () => {
  it('withdrawal removes the sign-up at once; other requests get a 30-day deadline', async () => {
    await signup({ email: 'ana@resto.ca', consent: true, lang: 'fr' });
    const w = await privacyRequest({ kind: 'withdrawal', email: 'ana@resto.ca' });
    expect(w).toMatchObject({ ok: true, request: { status: 'done', note: 'Inscription retirée immédiatement.' } });
    expect(await getStore().list(SIGNUPS, { merchantId: '_site' })).toHaveLength(0);
    const now = new Date('2026-12-08T12:00:00Z');
    const a = await privacyRequest({ kind: 'access', email: 'ana@resto.ca' }, now);
    expect(a.ok && a.request.dueBy).toBe('2027-01-07T12:00:00.000Z');
    expect(await privacyRequest({ kind: 'nope', email: 'ana@resto.ca' })).toMatchObject({ ok: false });
  });
  it('the desk is for the privacy officer only (ADMIN_TOKEN); requests can be closed', async () => {
    const res = await privacyPOST(jsonReq('/api/site/privacy', { kind: 'access', email: 'ana@resto.ca' }));
    const { reference } = await res.json();
    expect((await deskGET(new Request('https://c4isse.example/api/site/privacy'))).status).toBe(401);
    const auth = { authorization: `Bearer ${ADMIN}` };
    const desk = await (await deskGET(new Request('https://c4isse.example/api/site/privacy', { headers: auth }))).json();
    expect(desk).toMatchObject({ officer: 'Pierre Lévesque', open: [{ reference, kind: 'access' }] });
    expect((await deskPATCH(jsonReq('/api/site/privacy', { reference, note: 'Envoyé' }, 'PATCH', auth))).status).toBe(200);
    const after = await (await deskGET(new Request('https://c4isse.example/api/site/privacy', { headers: auth }))).json();
    expect(after.open).toHaveLength(0);
  });
  it('retention: old sign-ups and requests are removed by the cron tick', async () => {
    await getStore().put(SIGNUPS, 'old', '_site', { email: 'o@x.ca' }, '2024-01-01T00:00:00.000Z');
    await getStore().put(PRIVACY_REQUESTS, 'L25-OLD', '_site', { reference: 'L25-OLD' }, '2024-01-01T00:00:00.000Z');
    await signup({ email: 'new@x.ca', consent: true, lang: 'fr' });
    expect(await purgeSiteData(Date.parse('2026-12-08T00:00:00Z'))).toEqual({ signups: 1, requests: 1 });
    expect(await getStore().list(SIGNUPS, { merchantId: '_site' })).toHaveLength(1);
  });
});

describe('language choice FR / EN / ES', () => {
  it('browser language is the default; Spanish twins of the public pages', () => {
    expect(browserLang('es-MX,es;q=0.9')).toBe('es');
    expect(browserLang('en-CA')).toBe('en');
    expect(browserLang(undefined)).toBe('fr');
    expect(languageDestination('es', '/')).toBe('/es');
    expect(languageDestination('es', '/legal/confidentialite')).toBe('/es/privacidad');
    expect(languageDestination('fr', '/es')).toBe('/');
    expect(languageDestination('en', '/es/privacidad')).toBe('/legal/privacy');
    expect(languageDestination('es', '/app/register')).toBe('/app/register');
  });
  it('remembers the choice, stays on this site', async () => {
    const res = await langGET(new NextRequest('http://0.0.0.0:3000/api/site/lang?lang=es&back=%2F'));
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('/es');
    expect(res.headers.get('set-cookie')).toContain('site_lang=es');
    const fr = await langGET(new NextRequest('http://0.0.0.0:3000/api/site/lang?lang=fr&back=https%3A%2F%2Fevil.example'));
    expect(fr.headers.get('location')).toBe('/');
    expect(fr.headers.get('set-cookie')).toContain('lang=fr');
  });
  it('Spanish plan features match the French list one for one', () => {
    for (const k of ['base', 'premium', 'vip'] as const) expect(tierFeaturesEs[k]).toHaveLength(tierFeatures[k]?.length ?? 0);
  });
});

describe('legal texts', () => {
  it('privacy policy FR/EN/ES name the privacy officer; terms FR/EN exist', () => {
    for (const f of ['politique-confidentialite.md', 'privacy-policy.md', 'politica-privacidad.md']) {
      const md = fs.readFileSync(path.join(process.cwd(), 'docs', 'legal', f), 'utf8');
      expect(md).toContain('Pierre Lévesque');
      expect(md).toMatch(/30/);
    }
    for (const f of ['conditions-utilisation.md', 'terms.md']) expect(fs.existsSync(path.join(process.cwd(), 'docs', 'legal', f))).toBe(true);
  });
});

describe('public site regressions', () => {
  it('uses a stored preference before the browser language, including legacy choices', () => {
    expect(preferredLanguage('es', 'fr', 'en-CA')).toBe('es');
    expect(preferredLanguage(undefined, 'en', 'es-MX')).toBe('en');
    expect(preferredLanguage(undefined, undefined, 'es-MX')).toBe('es');
  });

  it('returns a uniform public acknowledgement while recording consent and withdrawal', async () => {
    const enroll = () => signupPOST(jsonReq('/api/site/signup', { email: 'test@example.org', consent: true }));
    expect(await (await enroll()).json()).toEqual({ ok: true });
    expect(await (await enroll()).json()).toEqual({ ok: true });
    const withdrawal = await privacyPOST(jsonReq('/api/site/privacy', { kind: 'withdrawal', email: 'test@example.org' }));
    expect(Object.keys(await withdrawal.json()).sort()).toEqual(['dueBy', 'ok', 'reference', 'status']);
    expect(await getStore().list(SIGNUPS)).toHaveLength(0);
  });

  it('preserves read-only merchant data during administrative privacy requests', async () => {
    vi.stubEnv('NEVER_WRITE_MERCHANTS', 'READONLY123');
    try {
      await getStore().put('register', 'doc', 'READONLY123', { count: 1 });
      const res = await deskPATCH(jsonReq('/api/site/privacy', { purgeMerchant: 'READONLY123' }, 'PATCH', { authorization: `Bearer ${ADMIN}` }));
      expect(res.status).toBe(403);
      expect(await getStore().get('register', 'doc')).not.toBeNull();
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe('privacy desk completeness', () => {
  const at = (n: number) => new Date(Date.UTC(2026, 0, 1) + n).toISOString();
  const putRequest = (id: string, time: string, status: 'received' | 'done', dueBy = time) =>
    getStore().put(PRIVACY_REQUESTS, id, '_site', { reference: id, status, dueBy }, time);

  it('counts signups without fetching addresses unless explicitly requested', async () => {
    const store = getStore();
    await store.put(SIGNUPS, 'a', '_site', { email: 'a@example.invalid' });
    await store.put(SIGNUPS, 'other', 'other', { email: 'other@example.invalid' });
    const list = vi.spyOn(store, 'list');
    try {
      const desk = await privacyDesk();
      expect(desk.signupCount).toBe(1);
      expect(desk).not.toHaveProperty('signups');
      expect(list.mock.calls.some(([name]) => name === SIGNUPS)).toBe(false);
    } finally { list.mockRestore(); }
  });

  it('distinguishes a bounded export from the total number of signups', async () => {
    for (let i = 0; i < 10_001; i++) await getStore().put(SIGNUPS, String(i), '_site', {}, at(i));
    const desk = await privacyDesk({ withSignups: true });
    expect(desk).toMatchObject({ signupCount: 10_001, signupsTruncated: true });
    expect(desk.signups).toHaveLength(10_000);
  });

  it('keeps an older open request visible behind 500 completed requests', async () => {
    await putRequest('pending', at(0), 'received');
    for (let i = 1; i <= 500; i++) await putRequest(String(i), at(i), 'done');
    const desk = await privacyDesk();
    expect(desk.open.map(r => r.reference)).toEqual(['pending']);
    expect(desk.done).toHaveLength(50);
    expect(desk.done[0].reference).toBe('500');
  });

  it('scans older pages without skipping equal timestamps or repeating records', async () => {
    await putRequest('older', at(0), 'received', at(5));
    await putRequest('tie one', at(1), 'received', at(4));
    await putRequest('tie two', at(1), 'received', at(3));
    for (let i = 2; i <= 10_000; i++) await putRequest(String(i), at(i), 'done');
    const desk = await privacyDesk();
    expect(desk.open.map(r => r.reference)).toEqual(['tie two', 'tie one', 'older']);
    expect(desk).not.toHaveProperty('requestsIncomplete');
  });

  it('prioritizes the earliest deadlines before limiting the open list', async () => {
    for (let i = 0; i < 501; i++) await putRequest(String(i), at(i), 'received');
    const desk = await privacyDesk();
    expect(desk.open).toHaveLength(500);
    expect(desk.open[0].reference).toBe('0');
    expect(desk).toMatchObject({ openCount: 501, openTruncated: true });
  });

  it.each([0, 10_000])('flags an insertion after counting %i requests', async (count) => {
    const store = getStore();
    for (let i = 0; i < count; i++) await putRequest(String(i), at(i), i ? 'done' : 'received');
    const counts = store.merchantCounts.bind(store);
    const spy = vi.spyOn(store, 'merchantCounts').mockImplementationOnce(async scope => {
      const initial = await counts(scope);
      await putRequest('arrived-during-read', at(count), 'done');
      return initial;
    });
    try {
      expect(await privacyDesk()).toMatchObject({ requestsIncomplete: true });
      const refreshed = await privacyDesk();
      expect(refreshed).not.toHaveProperty('requestsIncomplete');
      expect(refreshed.open.map(r => r.reference)).toEqual(count ? ['0'] : []);
    } finally { spy.mockRestore(); }
  });

  it('reports incompleteness if a single timestamp exceeds the store limit', async () => {
    for (let i = 0; i < 10_001; i++) await putRequest(String(i), at(1), 'done');
    await putRequest('older', at(0), 'received');
    const desk = await privacyDesk();
    expect(desk).toMatchObject({ requestsIncomplete: true });
    expect(desk.open.map(r => r.reference)).toEqual(['older']);
  });
});
