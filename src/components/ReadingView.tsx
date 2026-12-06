import { useNavigate } from 'react-router-dom';
import { useProject } from '../hooks';
import { CHARACTER_SECTIONS } from '../lib/constants';
import { escapeHtml, stripHtml } from '../lib/util';
import { useSettings } from '../settings';
import type { Character, Place, Thing } from '../db';

export interface ReadingItem { id: string; title: string; subtitle?: string; image?: string; blocks: { title: string; html: string }[] }

const textToHtml = (t: string) => t.split(/\n{2,}/).map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`).join('');

/** Ficha de personaje convertida en texto: solo lo que está escrito, sección a sección. */
export function characterItem(c: Character, sections: { key: string; title: string; questions: string[] }[], custom: Record<string, string[]> | undefined): ReadingItem {
  const blocks: { title: string; html: string }[] = [];
  if (c.summary?.trim()) blocks.push({ title: '', html: `<p><em>${escapeHtml(c.summary)}</em></p>` });
  if (c.kind === 'main') {
    for (const s of sections) {
      const d = c.sections[s.key];
      if (!d) continue;
      if (d.mode === 'free') { if (stripHtml(d.free)) blocks.push({ title: s.title, html: d.free }); continue; }
      const qs = custom?.[s.key] ?? s.questions;
      const html = qs.map((q, i) => (d.answers[i]?.trim() ? `<p class="rv-q">${escapeHtml(q)}</p>${textToHtml(d.answers[i].trim())}` : '')).join('');
      if (html) blocks.push({ title: s.title, html });
    }
  }
  if (stripHtml(c.description)) blocks.push({ title: c.kind === 'main' ? 'Descripción' : '', html: c.description });
  const imgs = c.images.filter((im) => im.caption?.trim());
  if (imgs.length) blocks.push({ title: 'Imágenes', html: imgs.map((im) => `<p><img src="${im.data}" alt="" class="rv-img"/><br/><em>${escapeHtml(im.caption)}</em></p>`).join('') });
  for (const st of c.stages || []) {
    let html = (st.when ? `<p class="rv-q">${escapeHtml(st.when)}</p>` : '') + (st.summary?.trim() ? `<p><em>${escapeHtml(st.summary)}</em></p>` : '');
    if (st.images[0]) html += `<p><img src="${st.images[0].data}" alt="" class="rv-img"/></p>`;
    if (c.kind === 'main') {
      for (const s of sections) {
        const d = st.sections[s.key];
        if (!d) continue;
        if (d.mode === 'free') { if (stripHtml(d.free)) html += `<h4>${escapeHtml(s.title)}</h4>${d.free}`; continue; }
        const qs = custom?.[s.key] ?? s.questions;
        const qa = qs.map((q, i) => (d.answers[i]?.trim() ? `<p class="rv-q">${escapeHtml(q)}</p>${textToHtml(d.answers[i].trim())}` : '')).join('');
        if (qa) html += `<h4>${escapeHtml(s.title)}</h4>${qa}`;
      }
    }
    if (stripHtml(st.description)) html += st.description;
    blocks.push({ title: 'Etapa: ' + st.name, html: html || '<p><em>Sin cambios escritos.</em></p>' });
  }
  return {
    id: c.id, title: c.name, image: c.images[0]?.data,
    subtitle: [c.kind === 'main' ? 'Principal' : 'Secundario', c.role, c.aka && `alias ${c.aka}`, c.group].filter(Boolean).join(' · '),
    blocks,
  };
}

export function elementItem(x: Place | Thing, allImages = false): ReadingItem {
  const where = 'nation' in x ? [x.city, x.region, x.nation].filter(Boolean).join(', ') : '';
  const blocks = stripHtml(x.description) ? [{ title: '', html: x.description }] : [];
  if (allImages && x.images.length > 1) blocks.push({ title: 'Imágenes', html: x.images.slice(1).map((im) => `<p><img src="${im.data}" alt="" class="rv-img"/>${im.caption?.trim() ? `<br/><em>${escapeHtml(im.caption)}</em>` : ''}</p>`).join('') });
  return {
    id: x.id, title: x.name || 'Sin título', image: x.images[0]?.data,
    subtitle: [where, x.group].filter(Boolean).join(' · '),
    blocks,
  };
}

export function useCharacterSections(pid: string) {
  const p = useProject(pid);
  return { sections: [...CHARACTER_SECTIONS, ...(p?.extraSections || [])], custom: p?.customQuestions };
}

/**
 * Vista de lectura: todas las fichas en un único documento con un índice al lado.
 * Solo se muestra lo escrito; las secciones se pliegan y un doble clic abre la ficha para editarla.
 */
export default function ReadingView({ items, base, empty = 'No hay nada escrito todavía.' }: { items: ReadingItem[]; base: string; empty?: string }) {
  const nav = useNavigate();
  const { s } = useSettings();
  const style = { '--rv-size': ((s.fontSize * (s.editorZoom || 100)) / 100) * 0.9 + 'px', '--ed-font': `'${s.editorFont}', Georgia, serif` } as React.CSSProperties;
  if (!items.length) return <p className="muted">{empty}</p>;
  return (
    <div className="reading-view" style={style}>
      <nav className="rv-index">
        <div className="small muted">Índice</div>
        {items.map((it) => <a key={it.id} href={`#rv-${it.id}`} onClick={(e) => { e.preventDefault(); document.getElementById(`rv-${it.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>{it.title || 'Sin nombre'}</a>)}
      </nav>
      <div className="rv-doc">
        {items.map((it) => (
          <article key={it.id} id={`rv-${it.id}`} className="rv-item" onDoubleClick={() => nav(`${base}/${it.id}`)} title="Doble clic para editar la ficha">
            <header className="rv-head">
              {it.image && <img src={it.image} alt="" />}
              <div>
                <h2>{it.title || 'Sin nombre'}</h2>
                {it.subtitle && <div className="small muted">{it.subtitle}</div>}
              </div>
            </header>
            {it.blocks.length === 0 && <p className="muted small">Ficha vacía. Haz doble clic para completarla.</p>}
            {it.blocks.map((b, i) => b.title ? (
              <details key={i} open className="rv-sec">
                <summary>{b.title}</summary>
                <div className="prose" dangerouslySetInnerHTML={{ __html: b.html }} />
              </details>
            ) : <div key={i} className="prose" dangerouslySetInnerHTML={{ __html: b.html }} />)}
          </article>
        ))}
      </div>
    </div>
  );
}
