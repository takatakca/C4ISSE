// C4ISSE public site — Loi 25 (Québec) and the owner's site directives (2026-12-06):
//  - choice of language FR / EN / ES, always visible; the browser language is the default; the choice is remembered;
//    only the essentials are in Spanish (home, plans, sign-up pop-up, privacy policy, privacy requests);
//  - sign-up pop-up with the new-customer offer FROM THE NOTES ONLY (config/site.json; never an invented amount),
//    never shown again to someone who signed up;
//  - discreet help bubble, bottom right;
//  - Loi 25: privacy officer Pierre Lévesque, essential cookies only (no tracking), explicit consent with a stated
//    purpose, working rights (access, rectification, deletion, withdrawal) and a 30-day answer deadline.
// Storage: the kit's PostgreSQL store (memory in tests), under the pseudo-merchant "_site".
import crypto from 'node:crypto';
import site from '@/config/site.json';
import { getStore } from '../core/store';

export type SiteLang = 'fr' | 'en' | 'es';
export const SITE_LANGS: SiteLang[] = ['fr', 'en', 'es'];
export const siteLang = (v: unknown): SiteLang | null => (v === 'fr' || v === 'en' || v === 'es' ? v : null);
/** Browser language → fr / en / es (French when nothing matches: Québec first). */
export function browserLang(acceptLanguage: string | null | undefined): SiteLang {
  const first = String(acceptLanguage ?? '').trim().toLowerCase();
  if (/^es\b/.test(first)) return 'es';
  if (/^en\b/.test(first)) return 'en';
  return 'fr';
}

export function preferredLanguage(chosen: string | undefined, legacy: string | undefined, accept: string | null): SiteLang {
  return siteLang(chosen) ?? siteLang(legacy) ?? browserLang(accept);
}

export const SITE = site;
export const SITE_SCOPE = '_site';
export const SIGNUPS = 'site_signups';
export const PRIVACY_REQUESTS = 'privacy_requests';
export const PRIVACY_KINDS = ['access', 'rectification', 'deletion', 'withdrawal'] as const;
export type PrivacyKind = (typeof PRIVACY_KINDS)[number];
export const ANSWER_DAYS = 30;

export const tr = (lang: SiteLang, fr: string, en: string, es: string) => (lang === 'es' ? es : lang === 'en' ? en : fr);

export interface Offer { title: string; body: string; kind: 'discount' | 'trial' | 'none' }

/** The new-customer offer from config/site.json. No amount in the notes → a sign-up without an amount (never invented). */
export function newCustomerOffer(lang: SiteLang, o: { discountCad: number | null; discountPercent: number | null; freeTrialDays: number | null } = SITE.newCustomerOffer): Offer {
  const money = (n: number) => new Intl.NumberFormat(lang === 'en' ? 'en-CA' : lang === 'es' ? 'es-CA' : 'fr-CA', { style: 'currency', currency: 'CAD' }).format(n);
  if (typeof o.discountCad === 'number' && o.discountCad > 0) {
    const a = money(o.discountCad);
    return { kind: 'discount', title: tr(lang, `${a} de rabais nouveau client`, `${a} off for new customers`, `${a} de descuento para nuevos clientes`), body: tr(lang, 'Inscrivez-vous : on vous écrit avec votre rabais et le lien d’installation Clover.', 'Sign up: we will write to you with your discount and the Clover install link.', 'Inscríbase: le escribiremos con su descuento y el enlace de instalación de Clover.') };
  }
  if (typeof o.discountPercent === 'number' && o.discountPercent > 0 && o.discountPercent < 100) {
    const p = `${o.discountPercent} %`;
    return { kind: 'discount', title: tr(lang, `${p} de rabais nouveau client`, `${p} off for new customers`, `${p} de descuento para nuevos clientes`), body: tr(lang, 'Inscrivez-vous : on vous écrit avec votre rabais et le lien d’installation Clover.', 'Sign up: we will write to you with your discount and the Clover install link.', 'Inscríbase: le escribiremos con su descuento y el enlace de instalación de Clover.') };
  }
  if (typeof o.freeTrialDays === 'number' && o.freeTrialDays > 0) {
    const d = o.freeTrialDays;
    return { kind: 'trial', title: tr(lang, `${d} jours d’essai gratuit`, `${d}-day free trial`, `${d} días de prueba gratis`), body: tr(lang, `Nouveau client : ${d} jours gratuits sur chaque forfait, facturé ensuite par Clover. Inscrivez-vous pour recevoir le lien d’installation.`, `New customer: ${d} free days on every plan, then billed by Clover. Sign up to get the install link.`, `Cliente nuevo: ${d} días gratis en cada plan, luego facturado por Clover. Inscríbase para recibir el enlace de instalación.`) };
  }
  return { kind: 'none', title: tr(lang, 'Restez informé', 'Stay informed', 'Manténgase informado'), body: tr(lang, 'Inscrivez-vous : on vous écrit dès l’ouverture de C4ISSE sur le Clover App Market.', 'Sign up: we will write to you as soon as C4ISSE opens on the Clover App Market.', 'Inscríbase: le escribiremos en cuanto C4ISSE abra en el Clover App Market.') };
}

const EMAIL = /^[^\s@<>"']{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i;
export const cleanEmail = (v: unknown): string | null => {
  const e = String(v ?? '').trim().toLowerCase();
  return e.length <= 200 && EMAIL.test(e) ? e : null;
};
const emailId = (email: string) => crypto.createHash('sha256').update(`c4isse-site:${email}`).digest('hex').slice(0, 40);

export interface Signup { email: string; lang: SiteLang; purpose: string; consentText: string; consentAt: string; source: string }

export const SIGNUP_PURPOSE = 'Vous écrire au sujet de C4ISSE by TAKATAK et de l’offre de nouveau client (aucune vente ni location de votre courriel).';

/** Sign-up with explicit consent (unticked box, purpose stated). Same email twice = one record. */
export async function signup(input: { email: unknown; consent: unknown; lang: unknown; consentText?: unknown; source?: unknown }): Promise<{ ok: true; already: boolean } | { ok: false; error: string }> {
  const email = cleanEmail(input.email);
  if (!email) return { ok: false, error: 'email' };
  if (input.consent !== true) return { ok: false, error: 'consent' };
  const store = getStore();
  const id = emailId(email);
  if (await store.get(SIGNUPS, id)) return { ok: true, already: true };
  const rec: Signup = {
    email, lang: siteLang(input.lang) ?? 'fr', purpose: SIGNUP_PURPOSE,
    consentText: String(input.consentText ?? SIGNUP_PURPOSE).slice(0, 400), consentAt: new Date().toISOString(),
    source: String(input.source ?? 'popup').replace(/[^\w/-]/g, '').slice(0, 40) || 'popup',
  };
  await store.put(SIGNUPS, id, SITE_SCOPE, rec);
  return { ok: true, already: false };
}

/** Withdrawal of consent / deletion: the sign-up is removed at once. */
export async function removeSignup(email: string): Promise<boolean> {
  const store = getStore();
  const id = emailId(email);
  if (!(await store.get(SIGNUPS, id))) return false;
  await store.remove(SIGNUPS, id);
  return true;
}

export interface PrivacyRequest { reference: string; kind: PrivacyKind; email: string; message: string; lang: SiteLang; status: 'received' | 'done'; receivedAt: string; dueBy: string; note: string | null }

/**
 * A Loi 25 request. Withdrawal and deletion remove the newsletter sign-up at once (no identity risk: it only
 * removes). Access, rectification and the rest of a deletion are answered by the privacy officer within 30 days,
 * after checking the person's identity (the request never returns data by itself).
 */
export async function privacyRequest(input: { kind: unknown; email: unknown; message?: unknown; lang?: unknown }, now = new Date()): Promise<{ ok: true; request: PrivacyRequest } | { ok: false; error: string }> {
  const kind = PRIVACY_KINDS.find((k) => k === input.kind);
  if (!kind) return { ok: false, error: 'kind' };
  const email = cleanEmail(input.email);
  if (!email) return { ok: false, error: 'email' };
  const removed = kind === 'withdrawal' || kind === 'deletion' ? await removeSignup(email) : false;
  const reference = `L25-${now.toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const request: PrivacyRequest = {
    reference, kind, email, message: String(input.message ?? '').trim().slice(0, 2000), lang: siteLang(input.lang) ?? 'fr',
    status: kind === 'withdrawal' ? 'done' : 'received', receivedAt: now.toISOString(),
    dueBy: new Date(now.getTime() + ANSWER_DAYS * 86400_000).toISOString(),
    note: removed ? 'Inscription retirée immédiatement.' : null,
  };
  await getStore().put(PRIVACY_REQUESTS, reference, SITE_SCOPE, request, request.receivedAt);
  return { ok: true, request };
}

/** Operator view (ADMIN_TOKEN): open requests first, and how many sign-ups (never the list unless asked). */
export async function privacyDesk(opts: { withSignups?: boolean } = {}) {
  const store = getStore();
  const counts = await store.merchantCounts(SITE_SCOPE);
  const signupCount = counts[SIGNUPS] ?? 0;
  const requestCount = counts[PRIVACY_REQUESTS] ?? 0;
  const limit = 10_000; // Maximum page supported by the shared PostgreSQL store.
  const open: PrivacyRequest[] = [];
  const done: PrivacyRequest[] = [];
  let seen = 0, openCount = 0;
  let until: string | undefined;

  // A recent block of completed requests must not hide an earlier deadline.
  // Read newest first, keeping only the 50 latest closures and 500 earliest deadlines.
  while (seen < requestCount) {
    const page = await store.list<PrivacyRequest>(PRIVACY_REQUESTS, { merchantId: SITE_SCOPE, until, limit });
    if (!page.length) break;
    const last = page[page.length - 1].at;
    const more = page.length === limit && seen + page.length < requestCount;
    // 'until' is exclusive. Keep a timestamp group together on the next page
    // unless it already fills a whole page. Flag any unobservable rows below.
    const deferTies = more && page[0].at !== last;
    for (const row of page) {
      if (deferTies && row.at === last) break;
      seen++;
      if (row.data.status === 'done') {
        if (done.length < 50) done.push(row.data);
      } else {
        openCount++;
        open.push(row.data);
      }
    }
    open.sort((a, b) => a.dueBy.localeCompare(b.dueBy) || a.reference.localeCompare(b.reference));
    if (open.length > 500) open.length = 500;
    if (!more) break;
    until = deferTies ? new Date(Date.parse(last) + 1).toISOString() : last;
  }
  // Detect changes even when the first count was zero or exactly one full page.
  const finalRequestCount = (await store.merchantCounts(SITE_SCOPE))[PRIVACY_REQUESTS] ?? 0;
  const signups = opts.withSignups
    ? (await store.list<Signup>(SIGNUPS, { merchantId: SITE_SCOPE, limit })).map(d => d.data)
    : undefined;
  return {
    officer: SITE.privacyOfficer.name,
    open, done, signupCount,
    ...(seen !== requestCount || finalRequestCount !== requestCount ? { requestsIncomplete: true } : {}),
    ...(openCount > open.length ? { openCount, openTruncated: true } : {}),
    ...(signups ? { signups, ...(signupCount > signups.length ? { signupsTruncated: true } : {}) } : {}),
  };
}

export async function closePrivacyRequest(reference: string, note: string): Promise<boolean> {
  const store = getStore();
  const d = await store.get<PrivacyRequest>(PRIVACY_REQUESTS, reference);
  if (!d) return false;
  await store.put(PRIVACY_REQUESTS, reference, SITE_SCOPE, { ...d.data, status: 'done', note: note.slice(0, 500) || d.data.note }, d.at);
  return true;
}

/** Retention (config/site.json → retention): sign-ups and requests older than the limit are removed by /api/cron. */
export async function purgeSiteData(now = Date.now()): Promise<{ signups: number; requests: number }> {
  const store = getStore();
  const month = 30.44 * 86400_000;
  const out = { signups: 0, requests: 0 };
  for (const [col, months, key] of [[SIGNUPS, SITE.retention.signupMonths, 'signups'], [PRIVACY_REQUESTS, SITE.retention.privacyRequestMonths, 'requests']] as const) {
    const old = await store.list(col, { merchantId: SITE_SCOPE, until: new Date(now - months * month).toISOString(), limit: 2000 });
    for (const d of old) await store.remove(col, d.id);
    out[key] = old.length;
  }
  return out;
}

// ---- small in-memory rate limit for the public forms (per IP, per route) ----
const hits = new Map<string, number[]>();
export function rateLimited(req: Request, route: string, max = 8, windowMs = 10 * 60_000): boolean {
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || req.headers.get('x-real-ip') || 'local';
  const key = `${route}:${ip}`;
  const now = Date.now();
  const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  list.push(now);
  hits.set(key, list);
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k);
  return list.length > max;
}
export const resetRateLimits = () => hits.clear();

// ---- language choice (/api/site/lang) ----
// Same safe return path as the kit's /api/session/lang: only a path on this site, never another host.
export function safeReturnPath(value: string): string {
  if (value.length > 2048 || !value.startsWith('/') || /[\\\u0000-\u0020\u007f]/.test(value)) return '/';
  try {
    const parsed = new URL(value, 'https://suite.invalid');
    if (parsed.origin !== 'https://suite.invalid' || parsed.pathname.startsWith('//')
      || /%(?:2f|5c|0[0-9a-f]|1[0-9a-f]|7f)/i.test(parsed.pathname)) return '/';
    return parsed.pathname + parsed.search + parsed.hash;
  } catch { return '/'; }
}

const translations: Partial<Record<SiteLang, string>>[] = [
  { fr: '/', en: '/', es: '/es' },
  { fr: '/legal/confidentialite', en: '/legal/privacy', es: '/es/privacidad' },
  { fr: '/legal/conditions', en: '/legal/terms' },
];

/** Where the chosen language sends the visitor: the Spanish twin of a public page, or back where they were. */
export function languageDestination(lang: SiteLang, back: string): string {
  const path = back.split(/[?#]/)[0];
  const pages = translations.find(group => Object.values(group).includes(path));
  if (pages?.[lang]) return pages[lang] + back.slice(path.length);
  if (lang === 'es' && path !== '/vie-privee' && !path.startsWith('/es/') && !path.startsWith('/app')) return '/es';
  return back;
}


// ---- Spanish essentials (/es): what each plan adds, same order as tierFeatures in ./index.ts ----
export const SUMMARY_ES = 'Capa de caja TAKATAK junto al Register de Clover: venta rápida en el mostrador con el menú real, cajón de efectivo y cierre del día, fotos de artículos (módulo Picture Register).';
export const tierFeaturesEs: Record<'base' | 'premium' | 'vip', string[]> = {
  base: ['Venta en el mostrador con el menú real de Clover', 'Informe del día: ventas, impuestos, propinas, formas de pago', 'Dispositivos de caja, roles y registro de actividad'],
  premium: ['Caja con fotos: una foto por artículo en la pantalla de venta', 'Menú con fotos para los dispositivos de caja', 'Cliente encontrado por teléfono, descuentos y cargo por servicio en la venta'],
  vip: ['Cajón de efectivo: fondo, conteo, diferencia al cierre', 'Historial de cierres del cajón', 'PIN del gerente para descuentos por encima de su límite, registrado'],
};
