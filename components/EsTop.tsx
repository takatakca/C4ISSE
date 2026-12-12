import Link from 'next/link';
import { APP } from '@/lib/app';
import { selfMono } from '@/lib/suite-catalog';

// C4ISSE's header for its Spanish pages (/es, /es/privacidad): same look as the kit's Top, link back to French.
export function EsTop({ back }: { back: string }) {
  return (
    <header className="top">
      <Link href="/es" className="side-brand"><span className="mono">{selfMono(APP.key, APP.name)}</span><span><strong>{APP.short}</strong><small>GROUPE TAKATAK</small></span></Link>
      <a href={`/api/site/lang?lang=fr&back=${encodeURIComponent(back)}`} className="btn ghost" hrefLang="fr">Français</a>
    </header>
  );
}
