// Política de privacidad en español (Ley 25), servida desde docs/legal/politica-privacidad.md.
import fs from 'node:fs';
import path from 'node:path';
import { EsTop } from '@/components/EsTop';
import { APP } from '@/lib/app';
import { markdownToHtml } from '@/lib/core/markdown';

export const dynamic = 'force-dynamic';
export const metadata = { title: `Política de privacidad — ${APP.name}` };

export default function Privacidad() {
  const md = fs.readFileSync(path.join(process.cwd(), 'docs', 'legal', 'politica-privacidad.md'), 'utf8');
  return (
    <div lang="es">
      <EsTop back="/es/privacidad" />
      <main className="legal" dangerouslySetInnerHTML={{ __html: markdownToHtml(md) }} />
    </div>
  );
}
