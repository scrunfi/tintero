import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type TimelineEvent } from '../db';
import { useChapters, useCharacters, useParts, usePid, usePlaces, useScenes, useStrands, useThings } from '../hooks';
import { sortManuscript } from '../lib/data';
import { PALETTE, STATUS } from '../lib/constants';
import { uid } from '../lib/util';
import { trashEvent } from '../lib/trash';
import { ColorPicker, Modal } from '../components/ui';

const fmt = (t: string) => {
  if (!t) return '';
  const d = new Date(t);
  if (isNaN(+d)) return t;
  return d.toLocaleString('es-ES', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

const dayKey = (t: string) => t.slice(0, 10);
const fmtDayHead = (k: string) => {
  const d = new Date(k + 'T00:00');
  if (isNaN(+d)) return k;
  const s = d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return s[0].toUpperCase() + s.slice(1);
};
const fmtHour = (t: string) => (/T\d{2}:\d{2}/.test(t) ? t.slice(11, 16) : '');
const plural = (n: number, a: string, b: string) => `${n} ${n === 1 ? a : b}`;

/** Tiempo entre dos días, en palabras: «8 días», «3 meses y 4 días», «6 años y 2 meses». */
export function gapText(a: string, b: string) {
  const d1 = new Date(a + 'T00:00'), d2 = new Date(b + 'T00:00');
  if (isNaN(+d1) || isNaN(+d2)) return '';
  let y = d2.getFullYear() - d1.getFullYear();
  let m = d2.getMonth() - d1.getMonth();
  let d = d2.getDate() - d1.getDate();
  if (d < 0) { m--; d += new Date(d2.getFullYear(), d2.getMonth(), 0).getDate(); }
  if (m < 0) { y--; m += 12; }
  const parts = y > 0 ? [y && plural(y, 'año', 'años'), m && plural(m, 'mes', 'meses')] : [m && plural(m, 'mes', 'meses'), d && plural(d, 'día', 'días')];
  const list = parts.filter(Boolean) as string[];
  return list.join(' y ');
}

export default function Timeline() {
  const pid = usePid();
  const scenes = useScenes(pid);
  const chapters = useChapters(pid);
  const parts = useParts(pid);
  const chars = useCharacters(pid);
  const places = usePlaces(pid);
  const strands = useStrands(pid);
  const events = useLiveQuery(() => db.events.where('projectId').equals(pid).toArray(), [pid]) ?? [];
  const [fc, setFc] = useState('');
  const [fs, setFs] = useState('');
  const [fl, setFl] = useState('');
  const [povOnly, setPovOnly] = useState(false);
  const [what, setWhat] = useState<'todo' | 'escenas' | 'acontecimientos'>('todo');
  const [edit, setEdit] = useState<TimelineEvent | null>(null);

  const flat = sortManuscript(parts, chapters, scenes).flatMap((x) => x.scenes);
  const pos = new Map(flat.map((s, i) => [s.id, i + 1]));
  const chName = new Map(chapters.map((c) => [c.id, c.title]));
  const filtered = what === 'acontecimientos' ? [] : flat.filter((s) => (!fc || (povOnly ? s.povId === fc : s.characterIds.includes(fc) || s.povId === fc)) && (!fs || s.strandIds.includes(fs)) && (!fl || s.locationIds.includes(fl)));
  const dated = filtered.filter((s) => s.time);
  const undated = filtered.filter((s) => !s.time);
  const items = [
    ...dated.map((s) => ({ kind: 'scene' as const, time: s.time, s })),
    ...(fs || what === 'escenas' ? [] : events.filter((e) => (!fc || e.characterIds?.includes(fc)) && (!fl || e.elementIds?.includes(fl))).map((e) => ({ kind: 'event' as const, time: e.time, e }))),
  ].sort((a, b) => a.time.localeCompare(b.time));

  return (
    <div className="page scroll-y">
      <div className="page-inner">
        <div className="row wrap">
          <h1 className="grow">Línea temporal</h1>
          <button className="btn primary" onClick={() => setEdit({ id: '', projectId: pid, title: '', description: '', time: '', color: PALETTE[6] })}>＋ Acontecimiento</button>
        </div>
        <p className="hint">Las escenas ordenadas cronológicamente según la fecha que les asignes. El número indica su posición en el orden narrativo, para ver saltos temporales y analepsis. Añade acontecimientos externos (históricos, del pasado de los personajes…) como referencia.</p>
        <div className="row wrap">
          <select value={fc} onChange={(e) => setFc(e.target.value)}><option value="">Todos los personajes</option>{chars.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <select value={fs} onChange={(e) => setFs(e.target.value)}><option value="">Todos los hilos</option>{strands.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <select value={fl} onChange={(e) => setFl(e.target.value)}><option value="">Todos los lugares</option>{places.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          {fc && <label className="check small" title="Solo las escenas contadas desde su punto de vista"><input type="checkbox" checked={povOnly} onChange={(e) => setPovOnly(e.target.checked)} /> Solo su punto de vista</label>}
          <div className="seg">
            <button className={what === 'todo' ? 'on' : ''} onClick={() => setWhat('todo')}>Todo</button>
            <button className={what === 'escenas' ? 'on' : ''} onClick={() => setWhat('escenas')}>Escenas</button>
            <button className={what === 'acontecimientos' ? 'on' : ''} onClick={() => setWhat('acontecimientos')}>Acontecimientos</button>
          </div>
          <span className="small muted">{items.length} {items.length === 1 ? 'elemento' : 'elementos'} con fecha</span>
        </div>
        {items.length === 0 && <p className="muted">Ninguna escena tiene fecha todavía. Asígnala abajo o desde el panel de detalles de cada escena.</p>}
        <div className="timeline">
          {items.map((it, i) => {
            const k = dayKey(it.time);
            const prevK = i > 0 ? dayKey(items[i - 1].time) : '';
            const head = k !== prevK ? (
              <div key={'d' + k + i} className="tl-day">
                {prevK && (() => { const g = gapText(prevK, k); const big = g && g !== '1 día'; return big ? <div className="tl-gap">⋮ {g} después</div> : null; })()}
                <div className="tl-day-head">{fmtDayHead(k)}</div>
              </div>
            ) : null;
            return [head, it.kind === 'scene' ? (
            <div key={it.s.id} className="tl-item">
              <div className="tl-date">{fmtHour(it.s.time) || fmt(it.s.time)}{it.s.timeEnd && <div className="small muted">hasta {dayKey(it.s.timeEnd) === k ? fmtHour(it.s.timeEnd) : fmt(it.s.timeEnd)}</div>}</div>
              <div className="tl-dot" style={{ background: STATUS[it.s.status].color }} />
              <Link to={`/p/${pid}/escena/${it.s.id}`} className="tl-card">
                <div className="row tight"><span className="badge">#{pos.get(it.s.id)}</span><strong className="grow">{it.s.title}</strong></div>
                <div className="small muted">{chName.get(it.s.chapterId)}{it.s.povId && ` · PDV: ${chars.find((c) => c.id === it.s.povId)?.name ?? ''}`}</div>
                {it.s.synopsis && <div className="small">{it.s.synopsis}</div>}
                <div className="row tight wrap">
                  {it.s.locationIds.map((id) => { const pl = places.find((x) => x.id === id); return pl ? <span key={id} className="chip mini">⌂ {pl.name}</span> : null; })}
                  {it.s.strandIds.map((id) => { const st = strands.find((x) => x.id === id); return st ? <span key={id} className="chip mini" style={{ borderColor: st.color }}><i className="dot" style={{ background: st.color }} />{st.name}</span> : null; })}
                  {it.s.characterIds.map((id) => { const c = chars.find((x) => x.id === id); return c ? <span key={id} className="chip mini">{c.name}</span> : null; })}
                </div>
              </Link>
            </div>
          ) : (
            <div key={it.e.id} className="tl-item event">
              <div className="tl-date">{fmtHour(it.e.time) || fmt(it.e.time)}</div>
              <div className="tl-dot diamond" style={{ background: it.e.color }} />
              <div className="tl-card ev" style={{ borderLeftColor: it.e.color }} onClick={() => setEdit(it.e)}>
                <strong>{it.e.title}</strong>
                {it.e.description && <div className="small">{it.e.description}</div>}
                {!!it.e.characterIds?.length && <div className="row tight wrap">{it.e.characterIds.map((id) => { const c = chars.find((x) => x.id === id); return c ? <span key={id} className="chip mini">{c.name}</span> : null; })}</div>}
              </div>
            </div>
          )];
          })}
        </div>
        {undated.length > 0 && (
          <>
            <h2>Escenas sin fecha</h2>
            <div className="list">
              {undated.map((s) => (
                <div key={s.id} className="list-row">
                  <span className="badge">#{pos.get(s.id)}</span>
                  <Link to={`/p/${pid}/escena/${s.id}`} className="grow">{s.title} <span className="small muted">— {chName.get(s.chapterId)}</span></Link>
                  <input type="datetime-local" onChange={(e) => e.target.value && db.scenes.update(s.id, { time: e.target.value })} />
                </div>
              ))}
            </div>
          </>
        )}
      </div>
      {edit && <EventModal ev={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function EventModal({ ev, onClose }: { ev: TimelineEvent; onClose: () => void }) {
  const [v, setV] = useState(ev);
  const chars = useCharacters(ev.projectId);
  const places = usePlaces(ev.projectId);
  const things = useThings(ev.projectId);
  const sel = v.characterIds ?? [];
  const selE = v.elementIds ?? [];
  const onStyle = { background: 'var(--accent)', color: 'var(--on-accent)', borderColor: 'var(--accent)' };
  const save = async () => {
    if (!v.title.trim() || !v.time) return alert('Indica un título y una fecha.');
    await db.events.put({ ...v, id: v.id || uid() });
    onClose();
  };
  return (
    <Modal title={ev.id ? 'Editar acontecimiento' : 'Nuevo acontecimiento'} onClose={onClose}
      footer={<>{ev.id && <button className="btn danger" onClick={async () => { await trashEvent(ev.id); onClose(); }}>Eliminar</button>}<span className="grow" /><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={save}>Guardar</button></>}>
      <label className="field"><span>Título</span><input autoFocus value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} /></label>
      <label className="field"><span>Fecha y hora</span><input type="datetime-local" value={v.time} onChange={(e) => setV({ ...v, time: e.target.value })} /></label>
      <label className="field"><span>Descripción</span><textarea rows={3} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} /></label>
      <div className="field"><span>Personajes implicados (aparece en su ficha)</span>
        <div className="chips">{chars.map((c) => <button key={c.id} type="button" className={'chip mini' + (sel.includes(c.id) ? ' on' : '')} style={sel.includes(c.id) ? { background: 'var(--accent)', color: 'var(--on-accent)', borderColor: 'var(--accent)' } : undefined} onClick={() => setV({ ...v, characterIds: sel.includes(c.id) ? sel.filter((x) => x !== c.id) : [...sel, c.id] })}>{c.name}</button>)}</div>
      </div>
      {places.length + things.length > 0 && (
        <div className="field"><span>Lugares y objetos implicados</span>
          <div className="chips">{[...places.map((x) => ({ ...x, ico: '⌂' })), ...things.map((x) => ({ ...x, ico: '◆' }))].map((x) => <button key={x.id} type="button" className="chip mini" style={selE.includes(x.id) ? onStyle : undefined} onClick={() => setV({ ...v, elementIds: selE.includes(x.id) ? selE.filter((y) => y !== x.id) : [...selE, x.id] })}>{x.ico} {x.name}</button>)}</div>
        </div>
      )}
      <div className="field"><span>Color</span><ColorPicker value={v.color} palette={PALETTE} onChange={(color) => setV({ ...v, color })} /></div>
    </Modal>
  );
}
