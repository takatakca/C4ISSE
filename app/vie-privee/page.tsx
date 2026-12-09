// Loi 25 — exercise your rights (access, rectification, deletion, withdrawal of consent), FR / EN / ES.
import { cookies, headers } from 'next/headers';
import Link from 'next/link';
import { EsTop } from '@/components/EsTop';
import { PrivacyForm } from '@/components/PrivacyForm';
import { Top } from '@/components/Top';
import { APP } from '@/lib/app';
import { langFrom } from '@/lib/core/i18n';
import { ANSWER_DAYS, SITE, siteLang, tr } from '@/lib/domain/site';

export const dynamic = 'force-dynamic';
export const metadata = { title: `Vie privée (Loi 25) — ${APP.name}` };

export default async function VieePrivee() {
  const c = await cookies();
  const kit = langFrom(c.get('lang')?.value, (await headers()).get('accept-language'));
  const lang = siteLang(c.get('site_lang')?.value) === 'es' ? 'es' : kit;
  const t = (fr: string, en: string, es: string) => tr(lang, fr, en, es);
  const policy = lang === 'es' ? '/es/privacidad' : lang === 'en' ? '/legal/privacy' : '/legal/confidentialite';
  return (
    <div lang={lang}>
      {lang === 'es' ? <EsTop back="/vie-privee" /> : <Top lang={lang} back="/vie-privee" />}
      <main className="legal">
        <h1>{t('Vie privée — vos droits (Loi 25)', 'Privacy — your rights (Law 25)', 'Privacidad — sus derechos (Ley 25)')}</h1>
        <p>{t(
          `Responsable de la protection des renseignements personnels : ${SITE.privacyOfficer.name}, GROUPE TAKATAK INC. Nous répondons dans les ${ANSWER_DAYS} jours, après avoir vérifié votre identité. Un retrait du consentement est appliqué tout de suite.`,
          `Person in charge of the protection of personal information: ${SITE.privacyOfficer.name}, GROUPE TAKATAK INC. We answer within ${ANSWER_DAYS} days, after checking your identity. A withdrawal of consent applies at once.`,
          `Responsable de la protección de la información personal: ${SITE.privacyOfficer.name}, GROUPE TAKATAK INC. Respondemos en un plazo de ${ANSWER_DAYS} días, tras verificar su identidad. El retiro del consentimiento se aplica de inmediato.`)}</p>
        <PrivacyForm lang={lang} />
        <p>{t('Par courriel : ', 'By email: ', 'Por correo: ')}<a href={`mailto:${SITE.privacyOfficer.email}`}>{SITE.privacyOfficer.email}</a>{t(' (objet « Vie privée »). Vous pouvez aussi vous adresser à la Commission d’accès à l’information du Québec.', ' (subject "Privacy"). You may also contact the Commission d’accès à l’information du Québec.', ' (asunto «Privacidad»). También puede dirigirse a la Commission d’accès à l’information du Québec.')}</p>
        <p><Link href={policy}>{t('Politique de confidentialité', 'Privacy policy', 'Política de privacidad')}</Link></p>
      </main>
    </div>
  );
}
