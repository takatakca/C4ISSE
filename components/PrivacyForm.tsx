'use client';

// Loi 25 request form (/vie-privee): access, rectification, deletion, withdrawal of consent → /api/site/privacy.
import { useState, type FormEvent } from 'react';

type L = 'fr' | 'en' | 'es';
const T = (l: L, fr: string, en: string, es: string) => (l === 'es' ? es : l === 'en' ? en : fr);

export function PrivacyForm({ lang }: { lang: L }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch('/api/site/privacy', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind: fd.get('kind'), email: fd.get('email'), message: fd.get('message'), lang, website: fd.get('website') }) });
      const j = await res.json().catch(() => ({}));
      if (res.ok && j.ok) {
        const due = j.dueBy ? new Date(j.dueBy).toLocaleDateString(lang === 'en' ? 'en-CA' : lang === 'es' ? 'es-CA' : 'fr-CA') : '';
        setMsg({ ok: true, text: j.status === 'done'
          ? T(lang, `Demande ${j.reference} : votre consentement est retiré et votre inscription supprimée.`, `Request ${j.reference}: your consent is withdrawn and your sign-up deleted.`, `Solicitud ${j.reference}: su consentimiento fue retirado y su inscripción eliminada.`)
          : T(lang, `Demande ${j.reference} reçue. Réponse au plus tard le ${due}, après vérification de votre identité.`, `Request ${j.reference} received. Answer by ${due} at the latest, after we check your identity.`, `Solicitud ${j.reference} recibida. Respuesta a más tardar el ${due}, tras verificar su identidad.`) });
        form.reset();
      } else setMsg({ ok: false, text: j.error === 'email' ? T(lang, 'Courriel invalide.', 'Invalid email.', 'Correo no válido.') : T(lang, 'Réessayez dans un instant.', 'Try again in a moment.', 'Inténtelo de nuevo en un momento.') });
    } catch { setMsg({ ok: false, text: T(lang, 'Réessayez dans un instant.', 'Try again in a moment.', 'Inténtelo de nuevo en un momento.') }); }
    finally { setBusy(false); }
  }
  return (
    <form className="form" onSubmit={send}>
      <label>{T(lang, 'Votre demande', 'Your request', 'Su solicitud')}
        <select name="kind" required defaultValue="access">
          <option value="access">{T(lang, 'Accès à mes renseignements', 'Access to my information', 'Acceso a mi información')}</option>
          <option value="rectification">{T(lang, 'Rectification', 'Correction', 'Rectificación')}</option>
          <option value="deletion">{T(lang, 'Suppression', 'Deletion', 'Supresión')}</option>
          <option value="withdrawal">{T(lang, 'Retrait du consentement (désinscription)', 'Withdraw consent (unsubscribe)', 'Retiro del consentimiento (baja)')}</option>
        </select>
      </label>
      <label>{T(lang, 'Courriel', 'Email', 'Correo')}<input name="email" type="email" required autoComplete="email" /></label>
      <label>{T(lang, 'Précisions (facultatif)', 'Details (optional)', 'Detalles (opcional)')}<textarea name="message" rows={4} maxLength={2000} /></label>
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', left: -9999, width: 1, height: 1, opacity: 0 }} />
      <button type="submit" disabled={busy}>{busy ? '…' : T(lang, 'Envoyer la demande', 'Send the request', 'Enviar la solicitud')}</button>
      {msg && <p role="status" style={{ color: msg.ok ? 'var(--ok)' : 'var(--stop)', fontWeight: 700 }}>{msg.text}</p>}
    </form>
  );
}
