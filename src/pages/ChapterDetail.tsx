import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Scene } from '../db';
import { useChapters, useCharacters, usePid, useProject, useScenes } from '../hooks';
import { addScene, blankScene, reorder } from '../lib/data';
import { trashChapter, trashScene } from '../lib/trash';
import { STATUS } from '../lib/constants';
import { fmtNum, uid } from '../lib/util';
import RichEditor from '../components/RichEditor';
import { AdvancedMenu, EditableTitle, Empty, useDragList } from '../components/ui';
import { duplicateChapter } from '../lib/duplicate';
import { ConvertModal } from '../components/Convert';

type View = 'corcho' | 'lista' | 'esquema';

export default function ChapterDetail() {
  const pid = usePid();
  const { chid } = useParams();
  const nav = useNavigate();
  const p = useProject(pid);
  const ch = useLiveQuery(() => db.chapters.get(chid!), [chid]);
  const all = useScenes(pid);
  const chapters = useChapters(pid);
  const chars = useCharacters(pid);
  const [view, setView] = useState<View>(() => (localStorage.getItem('tintero.chview') as View) || 'corcho');
  const [tab, setTab] = useState<'escenas' | 'motivo' | 'notas'>('escenas');
  const [convert, setConvert] = useState<{ kind: 'chapter' | 'scene'; id: string } | null>(null);
  const scenes = all.filter((s) => s.chapterId === chid);
  const drag = useDragList(scenes.map((s) => s.id), (ids) => reorder('scenes', ids));
  if (!ch || !p) return null;
  const words = scenes.reduce((a, s) => a + s.words, 0);
  const setV = (v: View) => { setView(v); try { localStorage.setItem('tintero.chview', v); } catch { /* */ } };
  const label = (id: string) => p.labels.find((l) => l.id === id);

  const duplicate = async (s: Scene) => {
    const copy = { ...s, id: uid(), title: s.title + ' (copia)', order: s.order + 0.5, createdAt: Date.now(), updatedAt: Date.now() };
    await db.scenes.add(copy);
    await reorder('scenes', [...scenes, copy].sort((a, b) => a.order - b.order).map((x) => x.id));
  };
  const move = async (s: Scene, target: string) => {
    const n = all.filter((x) => x.chapterId === target).length;
    await db.scenes.update(s.id, { chapterId: target, order: n });
  };
  const SceneMenu = ({ s }: { s: Scene }) => (
    <div className="scene-menu" onClick={(e) => e.preventDefault()}>
      <select value="" title="Más acciones" onChange={async (e) => {
        const v = e.target.value;
        e.target.value = '';
        if (v === 'dup') duplicate(s);
        else if (v === 'del') { if (confirm(`¿Mover la escena «${s.title}» a la papelera?`)) trashScene(s.id); }
        else if (v === 'conv') setConvert({ kind: 'scene', id: s.id });
        else if (v.startsWith('mv:')) move(s, v.slice(3));
      }}>
        <option value="">⋯</option>
        <option value="dup">Duplicar</option>
        <optgroup label="Mover a">{chapters.filter((c) => c.id !== ch.id).map((c) => <option key={c.id} value={'mv:' + c.id}>{c.title}</option>)}</optgroup>
        <option value="del">Eliminar</option>
        <optgroup label="Avanzado"><option value="conv">⇄ Convertir en capítulo o parte…</option></optgroup>
      </select>
    </div>
  );

  return (
    <div className="page scroll-y">
      <div className="page-inner wide">
        <Link to={`/p/${pid}/capitulos`} className="crumb">‹ Capítulos</Link>
        <div className="row wrap">
          <EditableTitle value={ch.title} onSave={(title) => db.chapters.update(ch.id, { title })} className="h1 grow" />
          <span className="muted small">{scenes.length} escenas · {fmtNum(words)} palabras</span>
          <Link className="btn" to={`/p/${pid}/manuscrito?cap=${ch.id}`}>📖 Leer capítulo</Link>
          <AdvancedMenu items={[{ label: '⇄ Convertir en parte o escena…', title: 'Por si lo creaste en el nivel equivocado', onClick: () => setConvert({ kind: 'chapter', id: ch.id }) }]} />
          <button className="btn" title="Crea una copia del capítulo con todas sus escenas, justo después de este" onClick={async () => { const id = await duplicateChapter(ch.id); nav(`/p/${pid}/capitulos/${id}`); }}>⧉ Duplicar</button>
          <button className="btn danger" onClick={async () => { if (confirm(`¿Mover el capítulo «${ch.title}» y todas sus escenas a la papelera?`)) { await trashChapter(ch.id); nav(`/p/${pid}/capitulos`); } }}>Eliminar</button>
        </div>
        <div className="tabs">
          <button className={tab === 'escenas' ? 'on' : ''} onClick={() => setTab('escenas')}>Escenas</button>
          <button className={tab === 'motivo' ? 'on' : ''} onClick={() => setTab('motivo')}>Motivo del capítulo</button>
          <button className={tab === 'notas' ? 'on' : ''} onClick={() => setTab('notas')}>Notas</button>
        </div>
        {tab === 'motivo' && <>
          <div className="ch-reason">
            <div>
              <h3>Motivo del capítulo</h3>
              <p className="hint">¿Por qué existe este capítulo? ¿Qué aporta a la historia?</p>
              <RichEditor key={ch.id + 'r'} value={ch.reason} toolbar="full" className="paper" onSave={(reason) => db.chapters.update(ch.id, { reason })} />
            </div>
            <div>
              <h3>Qué cambia (inicio → fin)</h3>
              <p className="hint">¿Cómo están las cosas al empezar el capítulo y cómo quedan al terminar?</p>
              <RichEditor key={ch.id + 'c'} value={ch.change || ''} toolbar="full" className="paper" onSave={(change) => db.chapters.update(ch.id, { change })} />
            </div>
          </div>
        </>}
        {tab === 'notas' && <RichEditor key={ch.id + 'n'} value={ch.notes} toolbar="full" className="paper" placeholder="Notas del capítulo…" onSave={(notes) => db.chapters.update(ch.id, { notes })} />}
        {tab === 'escenas' && <>
          <div className="row wrap">
            <div className="seg">
              <button className={view === 'corcho' ? 'on' : ''} onClick={() => setV('corcho')}>Tablero de corcho</button>
              <button className={view === 'lista' ? 'on' : ''} onClick={() => setV('lista')}>Lista</button>
              <button className={view === 'esquema' ? 'on' : ''} onClick={() => setV('esquema')}>Esquema</button>
            </div>
            <span className="grow" />
            <button className="btn primary" onClick={async () => { const s = await addScene(pid, ch.id); if (view !== 'corcho') nav(`/p/${pid}/escena/${s.id}`); }}>＋ Nueva escena</button>
          </div>
          {scenes.length === 0 && <Empty>Este capítulo no tiene escenas.</Empty>}

          {view === 'corcho' && (
            <div className="corkboard">
              {scenes.map((s) => {
                const l = label(s.labelId);
                return (
                  <div key={s.id} className="index-card" {...drag(s.id)} style={l ? { borderTopColor: l.color } : undefined}>
                    <div className="ic-head">
                      <i className="dot" title={STATUS[s.status].name} style={{ background: STATUS[s.status].color }} />
                      <CardTitle s={s} />
                      <SceneMenu s={s} />
                    </div>
                    <Synopsis s={s} />
                    <div className="ic-foot">
                      <span>{l?.name}</span>
                      <span>{fmtNum(s.words)} pal.</span>
                      <Link to={`/p/${pid}/escena/${s.id}`} className="link">Escribir ›</Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {view === 'lista' && (
            <div className="list">
              {scenes.map((s) => (
                <div key={s.id} className="list-row" {...drag(s.id)}>
                  <span className="drag-handle">⠿</span>
                  <i className="dot" style={{ background: STATUS[s.status].color }} />
                  <Link to={`/p/${pid}/escena/${s.id}`} className="grow"><strong>{s.title || 'Sin título'}</strong>{s.synopsis && <div className="small muted clamp1">{s.synopsis}</div>}</Link>
                  <span className="small muted">{fmtNum(s.words)} pal.</span>
                  <SceneMenu s={s} />
                </div>
              ))}
            </div>
          )}

          {view === 'esquema' && (
            <div className="table-wrap">
              <table className="outliner">
                <thead><tr><th></th><th>Título</th><th>Sinopsis</th><th>Estado</th><th>Etiqueta</th><th>Punto de vista</th><th>Palabras</th><th>Objetivo</th><th title="Incluir al exportar">Exp.</th><th></th></tr></thead>
                <tbody>
                  {scenes.map((s) => (
                    <tr key={s.id} {...drag(s.id)}>
                      <td className="drag-handle">⠿</td>
                      <td><Link to={`/p/${pid}/escena/${s.id}`}>{s.title || 'Sin título'}</Link></td>
                      <td className="syn"><Synopsis s={s} compact /></td>
                      <td><select value={s.status} onChange={(e) => db.scenes.update(s.id, { status: e.target.value as any })}>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}</select></td>
                      <td><select value={s.labelId} onChange={(e) => db.scenes.update(s.id, { labelId: e.target.value })}><option value="">—</option>{p.labels.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></td>
                      <td><select value={s.povId} onChange={(e) => db.scenes.update(s.id, { povId: e.target.value })}><option value="">—</option>{chars.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></td>
                      <td className="num">{fmtNum(s.words)}</td>
                      <td><input type="number" className="num-in" min={0} step={100} value={s.wordTarget || ''} onChange={(e) => db.scenes.update(s.id, { wordTarget: +e.target.value })} /></td>
                      <td><input type="checkbox" checked={s.include} onChange={(e) => db.scenes.update(s.id, { include: e.target.checked })} /></td>
                      <td><SceneMenu s={s} /></td>
                    </tr>
                  ))}
                </tbody>
                <tfoot><tr><td></td><td colSpan={5}><strong>Total</strong></td><td className="num"><strong>{fmtNum(words)}</strong></td><td className="num">{fmtNum(scenes.reduce((a, s) => a + (s.wordTarget || 0), 0)) || ''}</td><td colSpan={2}></td></tr></tfoot>
              </table>
            </div>
          )}
        </>}
      </div>
      {convert && <ConvertModal pid={pid} kind={convert.kind} id={convert.id} onClose={() => setConvert(null)} />}
    </div>
  );
}

function CardTitle({ s }: { s: Scene }) {
  const [v, setV] = useState(s.title);
  return <input className="ic-title" value={v} onChange={(e) => setV(e.target.value)} onBlur={() => v !== s.title && db.scenes.update(s.id, { title: v })} />;
}

function Synopsis({ s, compact }: { s: Scene; compact?: boolean }) {
  const [v, setV] = useState(s.synopsis);
  return <textarea className={compact ? 'syn-in' : 'ic-syn'} value={v} placeholder="Sinopsis…" rows={compact ? 2 : 5} onChange={(e) => setV(e.target.value)} onBlur={() => v !== s.synopsis && db.scenes.update(s.id, { synopsis: v })} />;
}

export { blankScene };
