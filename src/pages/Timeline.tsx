import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type TimelineEvent } from '../db';
import { useChapters, useCharacters, useParts, usePid, usePlaces, useScenes, useStrands } from '../hooks';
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
  const [edit, setEdit] = useState<TimelineEvent | null>(null);

  const flat = sortManuscript(parts, chapters, scenes).flatMap((x) => x.scenes);
  const pos = new Map(flat.map((s, i) => [s.id, i + 1]));
  const chName = new Map(chapters.map((c) => [c.id, c.title]));
  const filtered = flat.filter((s) => (!fc || s.characterIds.includes(fc) || s.povId === fc) && (!fs || s.strandIds.includes(fs)) && (!fl || s.locationIds.includes(fl)));
  const dated = filtered.filter((s) => s.time);
  const undated = filtered.filter((s) => !s.time);
  const items = [
    ...dated.map((s) => ({ kind: 'scene' as const, time: s.time, s })),
    ...(fc || fs || fl ? [] : events.map((e) => ({ kind: 'event' as const, time: e.time, e }))),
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
        </div>
        {items.length === 0 && <p className="muted">Ninguna escena tiene fecha todavía. Asígnala abajo o desde el panel de detalles de cada escena.</p>}
        <div className="timeline">
          {items.map((it) => it.kind === 'scene' ? (
            <div key={it.s.id} className="tl-item">
              <div className="tl-date">{fmt(it.s.time)}{it.s.timeEnd && <div className="small muted">hasta {fmt(it.s.timeEnd)}</div>}</div>
              <div className="tl-dot" style={{ background: STATUS[it.s.status].color }} />
              <Link to={`/p/${pid}/escena/${it.s.id}`} className="tl-card">
                <div className="row tight"><span className="badge">#{pos.get(it.s.id)}</span><strong className="grow">{it.s.title}</strong></div>
                <div className="small muted">{chName.get(it.s.chapterId)}{it.s.povId && ` · PDV: ${chars.find((c) => c.id === it.s.povId)?.name ?? ''}`}</div>
                {it.s.synopsis && <div className="small">{it.s.synopsis}</div>}
                <div className="row tight wrap">
                  {it.s.strandIds.map((id) => { const st = strands.find((x) => x.id === id); return st ? <span key={id} className="chip mini" style={{ borderColor: st.color }}><i className="dot" style={{ background: st.color }} />{st.name}</span> : null; })}
                  {it.s.characterIds.map((id) => { const c = chars.find((x) => x.id === id); return c ? <span key={id} className="chip mini">{c.name}</span> : null; })}
                </div>
              </Link>
            </div>
          ) : (
            <div key={it.e.id} className="tl-item event">
              <div className="tl-date">{fmt(it.e.time)}</div>
              <div className="tl-dot diamond" style={{ background: it.e.color }} />
              <div className="tl-card ev" style={{ borderLeftColor: it.e.color }} onClick={() => setEdit(it.e)}>
                <strong>{it.e.title}</strong>
                {it.e.description && <div className="small">{it.e.description}</div>}
              </div>
            </div>
          ))}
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
      <div className="field"><span>Color</span><ColorPicker value={v.color} palette={PALETTE} onChange={(color) => setV({ ...v, color })} /></div>
    </Modal>
  );
}
