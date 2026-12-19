'use client';

// C4ISSE's own site layer (mounted by app/template.tsx on every page), per the owner's directive of 2026-12-06:
//  - language choice FR / EN / ES, always visible (bottom left); browser language as the default; choice remembered;
//  - Loi 25 cookie notice: essential cookies only, nothing else loads; the choice can be changed at any time;
//  - sign-up pop-up with the new-customer offer from the notes (config/site.json), public pages only, never shown
//    again after a sign-up, and never to a signed-in merchant;
//  - discreet help bubble, bottom right, never over the page's buttons (a spacer keeps the end of every page clear).
import { usePathname, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import s from './SiteChrome.module.css';

type L = 'fr' | 'en' | 'es';
type Offer = { title: string; body: string; kind: string };
const T = (l: L, fr: string, en: string, es: string) => (l === 'es' ? es : l === 'en' ? en : fr);
const cookie = (name: string) => (typeof document === 'undefined' ? null : document.cookie.split('; ').find((c) => c.startsWith(`${name}=`))?.split('=')[1] ?? null);
const store = {
  get(k: string) { try { return window.localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string) { try { window.localStorage.setItem(k, v); } catch { /* private mode */ } },
};
const DISMISS_DAYS = 30;

// Keep the server and initial client links identical. Enrich both the header and
// floating selector after hydration. The fragment stays outside the HTTP request.
function useLanguageLinks(path: string) {
  const search = useSearchParams();
  useEffect(() => {
    function syncLinks() {
      const links = document.querySelectorAll<HTMLAnchorElement>(
        'a[hreflang][href^="/api/site/lang?"], a[hreflang][href^="/api/session/lang?"]',
      );
      for (const link of links) {
        const url = new URL(link.href);
        if (url.searchParams.get('back')?.split(/[?#]/)[0] !== path) continue;
        url.searchParams.set('back', path + window.location.search);
        link.setAttribute('href', url.pathname + url.search + window.location.hash);
      }
    }
    syncLinks();
    window.addEventListener('hashchange', syncLinks);
    window.addEventListener('popstate', syncLinks);
    return () => {
      window.removeEventListener('hashchange', syncLinks);
      window.removeEventListener('popstate', syncLinks);
    };
  }, [path, search]);
}

export function SiteChrome({ kitLang, chosen, signedIn, offers, support, installUrl }: {
  kitLang: 'fr' | 'en'; chosen: L | null; signedIn: boolean;
  offers: Record<L, Offer>; support: { email: string; phone: string; web: string }; installUrl: string;
}) {
  const path = usePathname() || '/';
  useLanguageLinks(path);
  const lang: L = path === '/es' || path.startsWith('/es/') ? 'es' : chosen === 'es' && path === '/vie-privee' ? 'es' : kitLang;
  const isPublicHome = path === '/' || path === '/es';
  const inDashboard = path.startsWith('/app');
  const [consent, setConsent] = useState<string | null>('pending');
  const [popup, setPopup] = useState(false);
  const [help, setHelp] = useState(false);

  useEffect(() => { setConsent(cookie('c4_consent')); }, []);

  useEffect(() => {
    if (!isPublicHome || signedIn || !consent || consent === 'pending') return;
    if (store.get('c4_signup') === 'done') return;
    const dismissed = Number(store.get('c4_signup_dismissed') || 0);
    if (dismissed && Date.now() - dismissed < DISMISS_DAYS * 86400_000) return;
    const t = window.setTimeout(() => setPopup(true), 5000);
    return () => window.clearTimeout(t);
  }, [isPublicHome, signedIn, consent]);

  const closeSignup = useCallback((done: boolean) => {
    if (!done) store.set('c4_signup_dismissed', String(Date.now()));
    setPopup(false);
  }, []);
  const choose = (v: 'all' | 'essential') => {
    document.cookie = `c4_consent=${v}; Path=/; SameSite=Lax; Max-Age=${365 * 86400}`;
    setConsent(v);
    window.dispatchEvent(new CustomEvent('c4-consent', { detail: v }));
  };
  const policy = lang === 'es' ? '/es/privacidad' : lang === 'en' ? '/legal/privacy' : '/legal/confidentialite';

  return (
    <>
      <div className={s.spacer} aria-hidden="true" />

      <nav className={s.langs} aria-label={T(lang, 'Langue', 'Language', 'Idioma')}>
        {(['fr', 'en', 'es'] as const).map((l) => (
          <a key={l} href={`/api/site/lang?lang=${l}&back=${encodeURIComponent(path)}`} hrefLang={l} lang={l}
            className={l === lang ? s.langOn : s.lang} aria-current={l === lang ? 'true' : undefined}
            title={l === 'fr' ? 'Français' : l === 'en' ? 'English' : 'Español'}>{l.toUpperCase()}</a>
        ))}
      </nav>

      {consent === null && (
        <section className={s.consent} role="region" aria-label={T(lang, 'Témoins', 'Cookies', 'Cookies')}>
          <p>
            {T(lang,
              'C4ISSE n’utilise que des témoins essentiels : connexion du commerçant et langue choisie. Aucun outil de suivi ni de publicité ne se charge.',
              'C4ISSE uses essential cookies only: the merchant’s sign-in and the chosen language. No tracking or advertising tool loads.',
              'C4ISSE solo usa cookies esenciales: la sesión del comercio y el idioma elegido. No se carga ninguna herramienta de seguimiento ni de publicidad.')}{' '}
            <a href={policy}>{T(lang, 'Politique de confidentialité', 'Privacy policy', 'Política de privacidad')}</a>
          </p>
          <div className={s.row}>
            <button type="button" className="ghost" onClick={() => choose('essential')}>{T(lang, 'Essentiels seulement', 'Essential only', 'Solo esenciales')}</button>
            <button type="button" onClick={() => choose('all')}>{T(lang, 'J’accepte', 'I accept', 'Acepto')}</button>
          </div>
        </section>
      )}

      {popup && <SignupPopup lang={lang} offer={offers[lang]} installUrl={installUrl} policy={policy} onClose={closeSignup} />}

      <div className={s.help}>
        {help && (
          <div className={s.helpPanel} role="dialog" aria-label={T(lang, 'Aide', 'Help', 'Ayuda')}>
            <strong>{T(lang, 'Besoin d’aide ?', 'Need help?', '¿Necesita ayuda?')}</strong>
            <a href={`mailto:${support.email}`}>{support.email}</a>
            <a href={`tel:${support.phone.replace(/[^+\d]/g, '')}`}>{support.phone}</a>
            {inDashboard && <a href="/app/help">{T(lang, 'Centre d’aide', 'Help center', 'Centro de ayuda')}</a>}
            <a href="/vie-privee">{T(lang, 'Vie privée (Loi 25)', 'Privacy (Law 25)', 'Privacidad (Ley 25)')}</a>
            <a href={policy}>{T(lang, 'Politique de confidentialité', 'Privacy policy', 'Política de privacidad')}</a>
            <button type="button" className="ghost" onClick={() => { document.cookie = 'c4_consent=; Path=/; Max-Age=0'; setConsent(null); setHelp(false); }}>
              {T(lang, 'Mes choix de témoins', 'My cookie choices', 'Mis cookies')}
            </button>
          </div>
        )}
        <button type="button" className={s.bubble} aria-expanded={help} aria-label={T(lang, 'Aide', 'Help', 'Ayuda')} onClick={() => setHelp((v) => !v)}>?</button>
      </div>
    </>
  );
}

function SignupPopup({ lang, offer, installUrl, policy, onClose }: { lang: L; offer: Offer; installUrl: string; policy: string; onClose: (done: boolean) => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  // A ref also guards two submit events dispatched before React renders.
  const submitting = useRef(false);
  const email = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const consentText = T(lang,
    'J’accepte que GROUPE TAKATAK INC. m’écrive au sujet de C4ISSE et de l’offre de nouveau client. Je peux retirer mon consentement en tout temps.',
    'I agree that GROUPE TAKATAK INC. may write to me about C4ISSE and the new-customer offer. I can withdraw my consent at any time.',
    'Acepto que GROUPE TAKATAK INC. me escriba sobre C4ISSE y la oferta para nuevos clientes. Puedo retirar mi consentimiento en cualquier momento.');
  useEffect(() => {
    const previous = document.activeElement;
    email.current?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') { onClose(false); return; }
      if (e.key !== 'Tab' || !dialog.current) return;
      const controls = dialog.current.querySelectorAll<HTMLElement>(
        'button:enabled, input:enabled:not([tabindex="-1"]), a[href]',
      );
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (!first || !last) return;
      const active = document.activeElement;
      if (!dialog.current.contains(active) || active === (e.shiftKey ? first : last)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, [onClose]);
  useEffect(() => {
    if (!msg?.ok) return;
    const timer = window.setTimeout(() => onClose(true), 1800);
    return () => window.clearTimeout(timer);
  }, [msg, onClose]);

  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch('/api/site/signup', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: fd.get('email'), consent: fd.get('consent') === 'on', lang, consentText, website: fd.get('website'), source: 'popup' }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok && json.ok) {
        // Persist the receipt before a reload, navigation or early dismissal.
        store.set('c4_signup', 'done');
        setMsg({ ok: true, text: T(lang, 'Merci ! Vous êtes inscrit.', 'Thank you! You are signed up.', '¡Gracias! Está inscrito.') });
        return;
      } else {
        setMsg({ ok: false, text: json.error === 'consent' ? T(lang, 'Cochez la case de consentement.', 'Tick the consent box.', 'Marque la casilla de consentimiento.') : json.error === 'email' ? T(lang, 'Courriel invalide.', 'Invalid email.', 'Correo no válido.') : T(lang, 'Réessayez dans un instant.', 'Try again in a moment.', 'Inténtelo de nuevo en un momento.') });
      }
    } catch {
      setMsg({ ok: false, text: T(lang, 'Réessayez dans un instant.', 'Try again in a moment.', 'Inténtelo de nuevo en un momento.') });
    } finally { setBusy(false); }
    submitting.current = false;
  }
  return (
    <div className={s.scrim} onClick={(e) => { if (e.target === e.currentTarget) onClose(false); }}>
      <div ref={dialog} lang={lang} className={s.popup} role="dialog" aria-modal="true" aria-labelledby="c4-signup-title">
        <button type="button" className={s.close} aria-label={T(lang, 'Fermer', 'Close', 'Cerrar')} onClick={() => onClose(false)}>×</button>
        <p className={s.kicker}>C4ISSE by TAKATAK</p>
        <h2 id="c4-signup-title">{offer.title}</h2>
        <p className="muted">{offer.body}</p>
        <form onSubmit={send}>
          <label htmlFor="c4-signup-email">{T(lang, 'Courriel', 'Email', 'Correo')}</label>
          <input ref={email} id="c4-signup-email" name="email" type="email" required autoComplete="email" placeholder={T(lang, 'vous@commerce.ca', 'you@business.ca', 'usted@negocio.ca')} />
          <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className={s.trap} />
          <label className={s.check}><input type="checkbox" name="consent" required /> <span>{consentText}</span></label>
          <p className={s.small}>
            {T(lang, 'Responsable : Pierre Lévesque. ', 'Privacy officer: Pierre Lévesque. ', 'Responsable: Pierre Lévesque. ')}
            <a href={policy}>{T(lang, 'Politique de confidentialité', 'Privacy policy', 'Política de privacidad')}</a>
          </p>
          <div className={s.row}>
            <button type="submit" disabled={busy || msg?.ok}>{busy ? '…' : T(lang, 'Je m’inscris', 'Sign me up', 'Inscribirme')}</button>
            <a className="btn ghost" href={installUrl} target="_blank" rel="noopener noreferrer">{T(lang, 'Installer depuis Clover', 'Install from Clover', 'Instalar desde Clover')}</a>
          </div>
          {msg && <p className={msg.ok ? s.ok : s.err} role="status">{msg.text}</p>}
        </form>
      </div>
    </div>
  );
}
