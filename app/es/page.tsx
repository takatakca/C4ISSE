// C4ISSE — página pública en español (lo esencial: presentación, planes, instalación, privacidad).
// Owner's directive 2026-12-06: FR/EN/ES choice always visible; only the essentials are translated into Spanish.
import Link from 'next/link';
import { EsTop } from '@/components/EsTop';
import { APP } from '@/lib/app';
import { Icon } from '@/components/icons';
import { SUMMARY_ES, tierFeaturesEs } from '@/lib/domain/site';
import { appMarketUrl } from '@/lib/suite-catalog';

export const dynamic = 'force-dynamic';
export const metadata = { title: `${APP.name} — Español`, description: SUMMARY_ES };

const TIERS = ['base', 'premium', 'vip'] as const;
const NAMES = { base: 'Base', premium: 'Premium', vip: 'VIP' } as const;
const money = (n: number) => new Intl.NumberFormat('es-CA', { style: 'currency', currency: 'CAD' }).format(n);

export default function Spanish() {
  return (
    <div lang="es">
      <EsTop back="/es" />
      <main className="public">
        <section className="hero">
          <p className="eyebrow">CLOVER APP MARKET · TAKATAK SUITE</p>
          <h1>{APP.name}</h1>
          <p className="hero-text">{SUMMARY_ES}</p>
          <div className="row">
            <a className="btn" href="/api/clover/connect/start">Iniciar sesión con Clover</a>
            <a className="btn ghost" href={appMarketUrl(APP.cloverAppId)} target="_blank" rel="noopener noreferrer">Instalar desde Clover</a>
          </div>
        </section>
        <div className="plans">
          {TIERS.map((k, i) => (
            <section key={k} className={`plan${k === 'premium' ? ' is-featured' : ''}`}>
              <header><h3>{NAMES[k]}</h3>{k === 'premium' && <span className="badge badge-brand">El más elegido</span>}</header>
              <p className="plan-price">{APP.tiers[i] ? money(APP.tiers[i].priceCadPerMonth) : '—'}<small> / mes</small></p>
              {i > 0 && <p className="muted small">{`Todo lo de ${NAMES[TIERS[i - 1]]}, y además:`}</p>}
              <ul className="checks">{tierFeaturesEs[k].map((f) => <li key={f}><Icon name="check" size={16} />{f}</li>)}</ul>
            </section>
          ))}
        </div>
        <p className="muted small center">Facturado por Clover en el App Market. Funciona sola o con las demás apps de la suite TAKATAK y Food Hub.</p>
        <p className="muted small center"><Link href="/es/privacidad">Política de privacidad</Link> · <Link href="/vie-privee">Privacidad (Ley 25): sus derechos</Link></p>
      </main>
    </div>
  );
}
