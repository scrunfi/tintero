import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Scene, type Version } from '../db';
import { usePid, useScenes } from '../hooks';
import { fmtDate, fmtNum, stripHtml } from '../lib/util';
import { sortManuscript } from '../lib/data';
import { createVersion, currentState, diffStates, restoreSceneFromVersion, restoreVersion, VERSION_TABLE_NAMES, VERSIONED_TABLES, type ProjectState } from '../lib/versions';
import { Empty, Modal } from '../components/ui';
import Diff from '../components/Diff';

const signed = (n: number) => (n > 0 ? `+${fmtNum(n)}` : n < 0 ? `−${fmtNum(-n)}` : '±0');

export function NewVersionModal({ pid, onClose, initial = '' }: { pid: string; onClose: () => void; initial?: string }) {
  const [title, setTitle] = useState(initial);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const ok = async () => {
    if (!title.trim() || busy) return;
    setBusy(true);
    try { await createVersion(pid, title, note.trim()); onClose(); } catch (e: any) { alert(e.message); setBusy(false); }
  };
  return (
    <Modal title="Guardar versión del proyecto" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" disabled={busy} onClick={ok}>Guardar versión</button></>}>
      <label className="field"><span>Nombre</span><input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ok()} placeholder="Por ejemplo: Primer borrador" /></label>
      <label className="field"><span>Nota (opcional)</span><textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Qué cambia en esta versión, qué querías probar…" /></label>
      <p className="small muted">Se guarda una copia de todo el manuscrito y la planificación (personajes, lugares, objetos, relaciones, hilos, partes y línea temporal). La investigación no se incluye.</p>
    </Modal>
  );
}

export default function Versions() {
  const pid = usePid();
  const nav = useNavigate();
  const versions = useLiveQuery(() => db.versions.where('projectId').equals(pid).reverse().sortBy('createdAt'), [pid]);
  const scenes = useScenes(pid);
  const [creating, setCreating] = useState(false);
  const total = scenes.reduce((a, s) => a + (s.words || 0), 0);

  const restore = async (v: Version) => {
    if (!confirm(`¿Restaurar el proyecto entero a «${v.title}»?\n\nEl manuscrito y la planificación volverán a como estaban el ${fmtDate(v.createdAt)}. Antes se guardará automáticamente una versión del estado actual, así que podrás deshacerlo.`)) return;
    try { await restoreVersion(v); alert('Versión restaurada.'); } catch (e: any) { alert(e.message); }
  };

  return (
    <div className="page scroll-y">
      <div className="page-inner">
        <div className="row">
          <h1 className="grow">Versiones</h1>
          <button className="btn primary" onClick={() => setCreating(true)}>＋ Guardar versión</button>
        </div>
        <p className="hint">Una versión guarda una foto del proyecto entero en un momento importante: «Primer borrador», «Antes de reescribir el final», «Enviado a la editorial». Después puedes ver qué ha cambiado desde entonces, recuperar escenas sueltas o volver atrás del todo. Para versiones de una sola escena, usa las instantáneas del editor.</p>
        {versions === undefined ? null : versions.length === 0 ? <Empty>Aún no has guardado ninguna versión.</Empty> : (
          <div className="list">
            {versions.map((v) => (
              <div key={v.id} className="list-row version-row" onClick={() => nav(v.id)}>
                <div className="grow">
                  <strong>{v.title}</strong>{v.auto && <span className="badge muted-badge">automática</span>}
                  <div className="small muted">{fmtDate(v.createdAt)} · {fmtNum(v.words)} palabras ({signed(total - v.words)} desde entonces) · {v.tables.scenes?.length ?? 0} escenas</div>
                  {v.note && <div className="small version-note">{v.note}</div>}
                </div>
                <button className="btn small" onClick={(e) => { e.stopPropagation(); nav(v.id); }}>Ver cambios</button>
                <button className="btn small primary" onClick={(e) => { e.stopPropagation(); restore(v); }}>Restaurar</button>
                <button className="icon-btn danger" title="Eliminar versión" onClick={(e) => { e.stopPropagation(); confirm(`¿Eliminar la versión «${v.title}»? No se podrá recuperar.`) && db.versions.delete(v.id); }}>🗑</button>
              </div>
            ))}
          </div>
        )}
      </div>
      {creating && <NewVersionModal pid={pid} onClose={() => setCreating(false)} />}
    </div>
  );
}

type Row = { id: string; status: 'modificada' | 'nueva' | 'eliminada'; chapter: string; a?: Scene; b?: Scene };

export function VersionCompare() {
  const pid = usePid();
  const { vid } = useParams();
  const [other, setOther] = useState('actual');
  const [open, setOpen] = useState<Row | null>(null);
  const versions = useLiveQuery(() => db.versions.where('projectId').equals(pid).reverse().sortBy('createdAt'), [pid]);
  const v = versions?.find((x) => x.id === vid);
  const current = useLiveQuery(() => (other === 'actual' ? currentState(pid) : undefined), [pid, other]);

  if (versions === undefined) return null;
  if (!v) return <div className="page"><div className="page-inner"><p>Versión no encontrada. <Link to={`/p/${pid}/versiones`}>Volver</Link></p></div></div>;
  const ov = versions.find((x) => x.id === other);
  const B: ProjectState | undefined = other === 'actual' ? current : ov;
  const bName = other === 'actual' ? 'el texto actual' : `«${ov?.title}»`;
  const vsCurrent = other === 'actual';

  let rows: Row[] = [];
  let d: ReturnType<typeof diffStates> | null = null;
  if (B) {
    d = diffStates(v, B);
    const changed = new Map<string, Row>();
    for (const m of d.scenes.modified) changed.set(m.b.id, { id: m.b.id, status: 'modificada', chapter: '', a: m.a, b: m.b });
    for (const s of d.scenes.added) changed.set(s.id, { id: s.id, status: 'nueva', chapter: '', b: s });
    for (const { chapter, scenes } of sortManuscript(B.tables.parts ?? [], B.tables.chapters ?? [], B.tables.scenes ?? [])) {
      for (const s of scenes) { const r = changed.get(s.id); if (r) { r.chapter = chapter.title; rows.push(r); } }
    }
    const aChapters = new Map<string, string>((v.tables.chapters ?? []).map((c) => [c.id, c.title]));
    rows = rows.concat(d.scenes.removed.map((s) => ({ id: s.id, status: 'eliminada' as const, chapter: aChapters.get(s.chapterId) ?? '', a: s })));
  }
  const wordsB = B ? (B.tables.scenes ?? []).reduce((a: number, s: Scene) => a + (s.words || 0), 0) : 0;

  const recover = async (r: Row) => {
    const msg = r.status === 'eliminada'
      ? `¿Recuperar la escena «${r.a!.title}» tal como estaba en «${v.title}»?`
      : `¿Sustituir el texto actual de «${r.b!.title}» por el de «${v.title}»? Antes se guardará una instantánea del texto actual.`;
    if (!confirm(msg)) return;
    await restoreSceneFromVersion(v, r.id);
    setOpen(null);
  };

  return (
    <div className="page scroll-y">
      <div className="page-inner">
        <p className="small"><Link to={`/p/${pid}/versiones`}>‹ Versiones</Link></p>
        <h1>{v.title}</h1>
        <p className="muted small">Guardada el {fmtDate(v.createdAt)} · {fmtNum(v.words)} palabras{v.note ? ` · ${v.note}` : ''}</p>
        <div className="row">
          <label className="field inline"><span>Comparar con</span>
            <select value={other} onChange={(e) => setOther(e.target.value)}>
              <option value="actual">El texto actual</option>
              {versions.filter((x) => x.id !== v.id).map((x) => <option key={x.id} value={x.id}>{x.title} ({fmtDate(x.createdAt)})</option>)}
            </select>
          </label>
        </div>
        {!B || !d ? <p className="muted">Cargando…</p> : (
          <>
            <div className="version-summary">
              <div><strong>{signed(wordsB - v.words)}</strong> palabras</div>
              {VERSIONED_TABLES.map((t) => {
                const x = d![t];
                const n = x.added.length + x.removed.length + x.modified.length;
                if (!n) return null;
                const [, pl] = VERSION_TABLE_NAMES[t];
                return (
                  <div key={t}>
                    <strong>{pl[0].toUpperCase() + pl.slice(1)}</strong>:{' '}
                    {[x.added.length && `${x.added.length} añadid${t === 'scenes' || t === 'relations' || t === 'parts' ? 'as' : 'os'}`,
                      x.modified.length && `${x.modified.length} con cambios`,
                      x.removed.length && `${x.removed.length} eliminad${t === 'scenes' || t === 'relations' || t === 'parts' ? 'as' : 'os'}`].filter(Boolean).join(', ')}
                  </div>
                );
              })}
            </div>
            <h3>Escenas con cambios</h3>
            {rows.length === 0 ? <Empty>El texto de las escenas no ha cambiado.</Empty> : (
              <div className="list">
                {rows.map((r) => {
                  const delta = (r.b?.words ?? 0) - (r.a?.words ?? 0);
                  return (
                    <div key={r.id} className="list-row" onClick={() => setOpen(r)}>
                      <span className={'version-status ' + r.status}>{r.status}</span>
                      <div className="grow">
                        <strong>{(r.b ?? r.a)!.title || 'Sin título'}</strong>
                        <div className="small muted">{r.chapter || 'Sin capítulo'}</div>
                      </div>
                      <span className="small muted">{signed(delta)} pal.</span>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
      {open && (
        <Modal wide title={(open.b ?? open.a)!.title || 'Sin título'} onClose={() => setOpen(null)}
          footer={<><span className="grow" />
            {vsCurrent && open.status === 'nueva' && <span className="small muted">Esta escena no existía en «{v.title}».</span>}
            <button className="btn" onClick={() => setOpen(null)}>Cerrar</button>
            {vsCurrent && open.status !== 'nueva' && <button className="btn primary" onClick={() => recover(open)}>{open.status === 'eliminada' ? 'Recuperar esta escena' : `Volver al texto de «${v.title}»`}</button>}
          </>}>
          <Diff a={stripHtml(open.a?.content ?? '')} b={stripHtml(open.b?.content ?? '')} oldLabel={`«${v.title}»`} newLabel={bName} />
        </Modal>
      )}
    </div>
  );
}
