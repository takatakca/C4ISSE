// C4ISSE's own template (not part of the shared kit): wraps every page of this app with its site layer —
// FR/EN/ES language choice, Loi 25 cookie notice, sign-up pop-up (offer from the notes only) and help bubble.
// See components/SiteChrome.tsx and lib/domain/site.ts.
import { cookies, headers } from 'next/headers';
import { SiteChrome } from '@/components/SiteChrome';
import { APP } from '@/lib/app';
import { langFrom } from '@/lib/core/i18n';
import { sessionCookieName } from '@/lib/core/session';
import { newCustomerOffer, preferredLanguage, SITE } from '@/lib/domain/site';
import { appMarketUrl } from '@/lib/suite-catalog';

export default async function Template({ children }: { children: React.ReactNode }) {
  const c = await cookies();
  const h = await headers();
  const kitLang = langFrom(c.get('lang')?.value, h.get('accept-language'));
  const offers = { fr: newCustomerOffer('fr'), en: newCustomerOffer('en'), es: newCustomerOffer('es') };
  return (
    <>
      {children}
      <SiteChrome kitLang={kitLang} chosen={preferredLanguage(c.get('site_lang')?.value, c.get('lang')?.value, h.get('accept-language'))} signedIn={!!c.get(sessionCookieName())?.value}
        offers={offers} support={{ email: SITE.support.email, phone: SITE.support.phone, web: SITE.support.web }}
        installUrl={appMarketUrl(APP.cloverAppId)} />
    </>
  );
}
