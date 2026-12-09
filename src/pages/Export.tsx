import { useEffect, useState } from 'react';
import { db, type BookMatter, type CompileSettings } from '../db';
import { TextField } from '../components/ui';
import { useChapters, useParts, usePid, useProject, useScenes } from '../hooks';
import { sortManuscript } from '../lib/data';
import { DEFAULT_COMPILE } from '../lib/constants';
import { buildBibleHtml, compile, exportManuscript, fullHtml, printHtml } from '../lib/export';
import { exportProjectFile } from '../lib/backup';
import { download, safeName } from '../lib/util';

const FORMATS = [
  { id: 'docx', name: 'Word (.docx)', desc: 'Para editoriales, correctores y concursos.' },
  { id: 'epub', name: 'ePub', desc: 'Libro electrónico para lectores y tiendas.' },
  { id: 'mobi', name: 'Kindle (.mobi)', desc: 'Para pasarlo al Kindle por cable USB (carpeta «documents»). Para «Enviar a Kindle» usa ePub.' },
  { id: 'pdf', name: 'PDF', desc: 'Abre el diálogo de impresión: elige «Guardar como PDF».' },
  { id: 'html', name: 'Página web (.html)', desc: 'Un único archivo HTML con estilo.' },
  { id: 'md', name: 'Markdown (.md)', desc: 'Texto con formato ligero.' },
  { id: 'txt', name: 'Texto plano (.txt)', desc: 'Sin formato.' },
] as const;

export default function ExportPage() {
  const pid = usePid();
  const p = useProject(pid);
  const chapters = useChapters(pid);
  const parts = useParts(pid);
  const scenes = useScenes(pid);
  const [sel, setSel] = useState<string[] | null>(null);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const s: CompileSettings = { ...DEFAULT_COMPILE, ...(p?.compile || {}) };
  const ms = sortManuscript(parts, chapters, scenes);
  const ids = sel ?? ms.map((x) => x.chapter.id);

  useEffect(() => {
    if (!p) return;
    const t = setTimeout(() => compile(pid, s, ids).then((c) => setPreview(fullHtml(c, s))), 300);
    return () => clearTimeout(t);
  }, [JSON.stringify(s), JSON.stringify(ids), scenes, p?.title, p?.author, p?.subtitle, JSON.stringify(p?.matter ?? {})]);

  if (!p) return null;
  const set = (patch: Partial<CompileSettings>) => db.projects.update(pid, { compile: { ...s, ...patch } });
  const go = async (f: (typeof FORMATS)[number]['id']) => {
    setBusy(true);
    try { await exportManuscript(pid, f, s, ids); } catch (e: any) { alert('Error al exportar: ' + e.message); }
    setBusy(false);
  };

  return (
    <div className="page scroll-y">
      <div className="page-inner wide">
        <h1>Exportar</h1>
        <div className="export-grid">
          <section>
            <h3>Compilar el manuscrito</h3>
            <div className="format-grid">
              {FORMATS.map((f) => (
                <button key={f.id} className="format" disabled={busy} onClick={() => go(f.id)}>
                  <strong>{f.name}</strong><span className="small muted">{f.desc}</span>
                </button>
              ))}
            </div>

            <h4>Formato</h4>
            <label className="check"><input type="checkbox" checked={s.titlePage} onChange={(e) => set({ titlePage: e.target.checked })} /> Página de título (título, subtítulo y autor)</label>
            <label className="check"><input type="checkbox" checked={s.includeParts} onChange={(e) => set({ includeParts: e.target.checked })} /> Incluir títulos de las partes</label>
            <label className="check"><input type="checkbox" checked={s.chapterTitles} onChange={(e) => set({ chapterTitles: e.target.checked })} /> Incluir títulos de capítulo</label>
            <div className="grid2 tight">
              <label className="field"><span>Numeración de capítulos</span>
                <select value={s.chapterNumbering} onChange={(e) => set({ chapterNumbering: e.target.value as any })}>
                  <option value="none">Sin numeración</option><option value="arabic">1, 2, 3…</option><option value="roman">I, II, III…</option><option value="words">uno, dos, tres…</option>
                </select>
              </label>
              <label className="field"><span>Prefijo</span><input value={s.chapterPrefix} onChange={(e) => set({ chapterPrefix: e.target.value })} placeholder="Capítulo" /></label>
            </div>
            <label className="check"><input type="checkbox" checked={s.sceneTitles} onChange={(e) => set({ sceneTitles: e.target.checked })} /> Incluir títulos de escena</label>
            <label className="field"><span>Separador entre escenas</span><input value={s.sceneSeparator} onChange={(e) => set({ sceneSeparator: e.target.value })} placeholder="* * *" /></label>
            <label className="check"><input type="checkbox" checked={s.onlyIncluded} onChange={(e) => set({ onlyIncluded: e.target.checked })} /> Omitir escenas marcadas como «no incluir»</label>
            <div className="grid3 tight">
              <label className="field"><span>Tipografía</span>
                <select value={s.font} onChange={(e) => set({ font: e.target.value })}>{['Literata', 'EB Garamond', 'Times New Roman', 'Georgia', 'Courier Prime', 'Arial', 'Atkinson Hyperlegible'].map((f) => <option key={f}>{f}</option>)}</select>
              </label>
              <label className="field"><span>Tamaño (pt)</span><input type="number" min={8} max={20} value={s.fontSize} onChange={(e) => set({ fontSize: +e.target.value })} /></label>
              <label className="field"><span>Interlineado</span><input type="number" min={1} max={3} step={0.1} value={s.lineHeight} onChange={(e) => set({ lineHeight: +e.target.value })} /></label>
            </div>
            <div className="row tight wrap">
              <button className="link small" onClick={() => set({ font: 'Courier Prime', fontSize: 12, lineHeight: 2, chapterNumbering: 'arabic', titlePage: true })}>Manuscrito estándar (Courier 12, doble espacio)</button>
              <button className="link small" title="Lo que suelen pedir editoriales, agencias y concursos en español" onClick={() => set({ font: 'Times New Roman', fontSize: 12, lineHeight: 1.5, chapterNumbering: 'arabic', titlePage: true, sceneSeparator: '* * *' })}>Envío a editorial o concurso (Times 12, interlineado 1,5)</button>
            </div>

            <MatterEditor pid={pid} m={p.matter || {}} />

            <h4>Capítulos a incluir</h4>
            <div className="row tight"><button className="link small" onClick={() => setSel(null)}>Todos</button><button className="link small" onClick={() => setSel([])}>Ninguno</button></div>
            <div className="ch-select">
              {ms.map(({ chapter }) => (
                <label key={chapter.id} className="check">
                  <input type="checkbox" checked={ids.includes(chapter.id)} onChange={(e) => setSel(e.target.checked ? [...ids, chapter.id] : ids.filter((x) => x !== chapter.id))} /> {chapter.title}
                </label>
              ))}
            </div>

            <h3>Otros</h3>
            <div className="format-grid">
              <button className="format" onClick={async () => download(`${safeName(p.title)}_biblia.html`, await buildBibleHtml(pid), 'text/html;charset=utf-8')}><strong>Biblia del proyecto (HTML)</strong><span className="small muted">Arquitectura, fichas de personajes, lugares, objetos y escaleta.</span></button>
              <button className="format" onClick={async () => printHtml(await buildBibleHtml(pid))}><strong>Biblia del proyecto (PDF)</strong><span className="small muted">Lo mismo, para imprimir o guardar como PDF.</span></button>
              <button className="format" onClick={() => exportProjectFile(pid)}><strong>Copia del proyecto (.json)</strong><span className="small muted">Archivo completo para restaurarlo o abrirlo en otro navegador.</span></button>
            </div>
          </section>
          <section>
            <h3>Vista previa</h3>
            <iframe className="preview" title="Vista previa" srcDoc={preview} />
          </section>
        </div>
      </div>
    </div>
  );
}

/** Páginas alrededor de la novela: se incluyen en todas las exportaciones si tienen texto. */
function MatterEditor({ pid, m }: { pid: string; m: BookMatter }) {
  const set = (patch: Partial<BookMatter>) => db.projects.update(pid, { matter: { ...m, ...patch }, updatedAt: Date.now() });
  const filled = [m.otherBooks, m.dedication, m.epigraph, m.authorNote, m.acknowledgments, m.aboutAuthor].filter((x) => x?.trim()).length;
  const where = (k: 'otherBooksAtEnd' | 'authorNoteAtEnd' | 'acknowledgmentsAtEnd', def: boolean) => (
    <select className="small" value={(m[k] ?? def) ? 'fin' : 'inicio'} onChange={(e) => set({ [k]: e.target.value === 'fin' })}>
      <option value="inicio">al principio</option><option value="fin">al final</option>
    </select>
  );
  return (
    <details className="matter-box">
      <summary><h4 style={{ display: 'inline' }}>Páginas de cortesía</h4> <span className="small muted">{filled ? `${filled} con texto` : 'dedicatoria, epígrafe, agradecimientos…'}</span></summary>
      <p className="small muted">Se añaden a todas las exportaciones. Las que dejes vacías no aparecen. Separa los párrafos con una línea en blanco.</p>
      <TextField label="Dedicatoria" multiline value={m.dedication ?? ''} placeholder="A quien…" onSave={(dedication) => set({ dedication })} />
      <TextField label="Epígrafe (cita y autor)" multiline value={m.epigraph ?? ''} placeholder="«Cita» — Autor, Obra" onSave={(epigraph) => set({ epigraph })} />
      <div className="row tight"><span className="small grow">Otros libros del autor/a</span>{where('otherBooksAtEnd', false)}</div>
      <TextField label="" multiline value={m.otherBooks ?? ''} placeholder="Un título por línea" onSave={(otherBooks) => set({ otherBooks })} />
      <div className="row tight"><span className="small grow">Nota del autor/a</span>{where('authorNoteAtEnd', false)}</div>
      <div className="grid2 tight">
        <TextField label="Título de la nota" value={m.authorNoteTitle ?? ''} placeholder="Nota del autor" onSave={(authorNoteTitle) => set({ authorNoteTitle })} />
      </div>
      <TextField label="" multiline value={m.authorNote ?? ''} onSave={(authorNote) => set({ authorNote })} />
      <div className="row tight"><span className="small grow">Agradecimientos</span>{where('acknowledgmentsAtEnd', true)}</div>
      <TextField label="" multiline value={m.acknowledgments ?? ''} onSave={(acknowledgments) => set({ acknowledgments })} />
      <div className="grid2 tight">
        <TextField label="Título de la biografía (al final)" value={m.aboutAuthorTitle ?? ''} placeholder="Sobre el autor" onSave={(aboutAuthorTitle) => set({ aboutAuthorTitle })} />
      </div>
      <TextField label="Sobre el autor/a" multiline value={m.aboutAuthor ?? ''} onSave={(aboutAuthor) => set({ aboutAuthor })} />
    </details>
  );
}
