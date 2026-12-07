import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Scene } from '../db';
import { useChapters, useCharacters, useParts, usePid, usePlaces, useProject, useScenes, useStrands, useThings, useGallery } from '../hooks';
import { saveSceneContent, sortManuscript } from '../lib/data';
import { STATUS } from '../lib/constants';
import { escapeRegex, fmtNum, stripHtml, uid } from '../lib/util';

interface Hit { key: string; where: string; title: string; to: string; snippets: string[]; count: number; sceneId?: string }

function buildRegex(q: string, cs: boolean, whole: boolean, rx: boolean) {
  if (!q) return null;
  try {
    const src = rx ? q : escapeRegex(q);
    return new RegExp(whole ? `(?<![\\p{L}\\p{N}])(?:${src})(?![\\p{L}\\p{N}])` : src, 'gu' + (cs ? '' : 'i'));
  } catch { return null; }
}

function snippets(text: string, re: RegExp) {
  const out: string[] = [];
  let count = 0;
  re.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    count++;
    if (out.length < 3) {
      const a = Math.max(0, m.index - 50);
      const b = Math.min(text.length, m.index + m[0].length + 50);
      out.push((a > 0 ? '…' : '') + text.slice(a, m.index) + '\u0001' + m[0] + '\u0002' + text.slice(m.index + m[0].length, b) + (b < text.length ? '…' : ''));
    }
    if (!m[0].length) re.lastIndex++;
  }
  return { out, count };
}

/** Reemplaza solo en los nodos de texto, preservando el formato. */
export function replaceInHtml(html: string, re: RegExp, rep: string) {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  let n: Node | null;
  let changed = 0;
  while ((n = walker.nextNode())) {
    const t = n.textContent || '';
    re.lastIndex = 0;
    const r = t.replace(re, () => { changed++; return rep; });
    if (r !== t) n.textContent = r;
  }
  return { html: doc.body.firstElementChild!.innerHTML, changed };
}

export default function Search() {
  const pid = usePid();
  const p = useProject(pid);
  const scenes = useScenes(pid);
  const chapters = useChapters(pid);
  const parts = useParts(pid);
  const chars = useCharacters(pid);
  const places = usePlaces(pid);
  const things = useThings(pid);
  const gallery = useGallery(pid);
  const strands = useStrands(pid);
  const research = useLiveQuery(() => db.research.where('projectId').equals(pid).toArray(), [pid]) ?? [];
  const [params] = useSearchParams();
  const [q, setQ] = useState(() => params.get('q') ?? '');
  const [rep, setRep] = useState('');
  const [cs, setCs] = useState(false);
  const [whole, setWhole] = useState(false);
  const [rx, setRx] = useState(false);
  const [onlyScenes, setOnlyScenes] = useState(false);
  const [fStatus, setFStatus] = useState('');
  const [fLabel, setFLabel] = useState('');
  const [fKw, setFKw] = useState('');
  const [fChar, setFChar] = useState('');
  const [fStrand, setFStrand] = useState('');

  const ordered = sortManuscript(parts, chapters, scenes).flatMap((x) => x.scenes);
  const sceneFilter = (s: Scene) => (!fStatus || s.status === fStatus) && (!fLabel || s.labelId === fLabel) && (!fKw || s.keywords?.includes(fKw)) && (!fChar || s.characterIds.includes(fChar) || s.povId === fChar) && (!fStrand || s.strandIds.includes(fStrand));
  const filtersOn = !!(fStatus || fLabel || fKw || fChar || fStrand);
  const re = buildRegex(q, cs, whole, rx);
  const allKw = [...new Set(scenes.flatMap((s) => s.keywords || []))].sort();

  const hits = useMemo<Hit[]>(() => {
    const h: Hit[] = [];
    if (!re) return h;
    const add = (key: string, where: string, title: string, to: string, texts: string[], sceneId?: string) => {
      const text = texts.filter(Boolean).join(' · ');
      const r = snippets(text, re);
      if (r.count) h.push({ key, where, title, to, snippets: r.out, count: r.count, sceneId });
    };
    const chName = new Map(chapters.map((c) => [c.id, c.title]));
    for (const s of ordered.filter(sceneFilter)) add('s' + s.id, `Escena · ${chName.get(s.chapterId)}`, s.title, `/p/${pid}/escena/${s.id}`, [s.title, s.synopsis, stripHtml(s.content), stripHtml(s.notes)], s.id);
    if (onlyScenes || filtersOn) return h;
    for (const c of chapters) add('c' + c.id, 'Capítulo', c.title, `/p/${pid}/capitulos/${c.id}`, [c.title, stripHtml(c.reason), stripHtml(c.change || ''), stripHtml(c.notes)]);
    for (const c of chars) add('p' + c.id, 'Personaje', c.name, `/p/${pid}/personajes/${c.id}`, [c.name, c.aka, c.role, c.summary, stripHtml(c.description), ...Object.values(c.sections).flatMap((d) => [stripHtml(d.free), ...Object.values(d.answers)])]);
    for (const c of places) add('l' + c.id, 'Lugar', c.name, `/p/${pid}/lugares/${c.id}`, [c.name, c.city, c.region, c.nation, stripHtml(c.description)]);
    for (const c of things) add('o' + c.id, 'Objeto', c.name, `/p/${pid}/objetos/${c.id}`, [c.name, stripHtml(c.description)]);
    for (const c of gallery) add('g' + c.id, 'Galería', c.name, `/p/${pid}/galeria/${c.id}`, [c.name, c.group, stripHtml(c.description), ...c.images.map((im) => im.caption)]);
    for (const c of strands) add('h' + c.id, 'Hilo narrativo', c.name, `/p/${pid}/arquitectura`, [c.name, stripHtml(c.description)]);
    for (const c of research) add('r' + c.id, 'Investigación', c.title, `/p/${pid}/investigacion`, [c.title, c.url, stripHtml(c.content)]);
    if (p) add('arch', 'Arquitectura', 'Premisa, fábula, ambientación, reglas del mundo y notas', `/p/${pid}/arquitectura`, [stripHtml(p.premise), stripHtml(p.fabula), stripHtml(p.setting), stripHtml(p.worldRules || ''), stripHtml(p.notes)]);
    return h;
  }, [q, cs, whole, rx, onlyScenes, scenes, chapters, chars, places, things, gallery, strands, research, p, fStatus, fLabel, fKw, fChar, fStrand]);

  const total = hits.reduce((a, x) => a + x.count, 0);
  const sceneHits = hits.filter((x) => x.sceneId);

  const replaceScenes = async (ids: string[]) => {
    if (!re) return;
    const n = ids.length;
    if (!confirm(`Se reemplazará «${q}» por «${rep}» en el texto de ${n} escena${n === 1 ? '' : 's'}. Antes se guardará una instantánea de cada escena afectada. ¿Continuar?`)) return;
    let changed = 0;
    for (const id of ids) {
      const s = await db.scenes.get(id);
      if (!s) continue;
      const r = replaceInHtml(s.content, re, rep);
      const t = s.title.replace(re, () => { r.changed++; return rep; });
      const syn = s.synopsis.replace(re, () => { r.changed++; return rep; });
      if (!r.changed) continue;
      changed += r.changed;
      await db.snapshots.add({ id: uid(), projectId: pid, sceneId: s.id, title: `Antes de reemplazar «${q}»`, content: s.content, words: s.words, createdAt: Date.now() });
      await db.scenes.update(s.id, { title: t, synopsis: syn });
      await saveSceneContent(s, r.html);
    }
    alert(`${changed} sustitucion${changed === 1 ? '' : 'es'} realizada${changed === 1 ? '' : 's'}.`);
  };

  const mark = (s: string) => s.split(/(\u0001[^\u0002]*\u0002)/).map((part, i) => part.startsWith('\u0001') ? <mark key={i}>{part.slice(1, -1)}</mark> : <span key={i}>{part}</span>);

  return (
    <div className="page scroll-y">
      <div className="page-inner">
        <h1>Buscar y reemplazar</h1>
        <div className="search-box">
          <input autoFocus className="big-input" placeholder="Buscar en todo el proyecto…" value={q} onChange={(e) => setQ(e.target.value)} />
          <input className="big-input" placeholder="Reemplazar por…" value={rep} onChange={(e) => setRep(e.target.value)} />
          <div className="row wrap">
            <label className="check"><input type="checkbox" checked={cs} onChange={(e) => setCs(e.target.checked)} /> Distinguir mayúsculas</label>
            <label className="check"><input type="checkbox" checked={whole} onChange={(e) => setWhole(e.target.checked)} /> Palabra completa</label>
            <label className="check"><input type="checkbox" checked={rx} onChange={(e) => setRx(e.target.checked)} /> Expresión regular</label>
            <label className="check"><input type="checkbox" checked={onlyScenes} onChange={(e) => setOnlyScenes(e.target.checked)} /> Solo en escenas</label>
            <span className="grow" />
            <button className="btn primary" disabled={!re || !sceneHits.length} onClick={() => replaceScenes(sceneHits.map((h) => h.sceneId!))}>Reemplazar en {sceneHits.length} escena{sceneHits.length === 1 ? '' : 's'}</button>
          </div>
        </div>

        <details className="filters" open={filtersOn}>
          <summary>Filtrar escenas (colecciones)</summary>
          <div className="row wrap">
            <select value={fStatus} onChange={(e) => setFStatus(e.target.value)}><option value="">Cualquier estado</option>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}</select>
            <select value={fLabel} onChange={(e) => setFLabel(e.target.value)}><option value="">Cualquier etiqueta</option>{p?.labels.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
            <select value={fKw} onChange={(e) => setFKw(e.target.value)}><option value="">Cualquier palabra clave</option>{allKw.map((k) => <option key={k}>{k}</option>)}</select>
            <select value={fChar} onChange={(e) => setFChar(e.target.value)}><option value="">Cualquier personaje</option>{chars.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            <select value={fStrand} onChange={(e) => setFStrand(e.target.value)}><option value="">Cualquier hilo</option>{strands.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          </div>
          {filtersOn && !q && (
            <div className="list">
              {ordered.filter(sceneFilter).map((s) => (
                <Link key={s.id} className="list-row" to={`/p/${pid}/escena/${s.id}`}>
                  <i className="dot" style={{ background: STATUS[s.status].color }} />
                  <span className="grow">{s.title} <span className="small muted">— {chapters.find((c) => c.id === s.chapterId)?.title}</span></span>
                  <span className="small muted">{fmtNum(s.words)} pal.</span>
                </Link>
              ))}
              <p className="small muted">{ordered.filter(sceneFilter).length} escenas · {fmtNum(ordered.filter(sceneFilter).reduce((a, s) => a + s.words, 0))} palabras</p>
            </div>
          )}
        </details>

        {q && !re && <p className="danger">Expresión regular no válida.</p>}
        {re && <p className="muted">{total} coincidencia{total === 1 ? '' : 's'} en {hits.length} documento{hits.length === 1 ? '' : 's'}.</p>}
        <div className="results">
          {hits.map((h) => (
            <div key={h.key} className="result">
              <div className="row">
                <Link to={h.to} className="grow"><span className="badge">{h.where}</span> <strong>{h.title}</strong></Link>
                <span className="small muted">{h.count}×</span>
                {h.sceneId && <button className="btn small" onClick={() => replaceScenes([h.sceneId!])}>Reemplazar aquí</button>}
              </div>
              {h.snippets.map((s, i) => <div key={i} className="snippet">{mark(s)}</div>)}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
