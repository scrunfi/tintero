import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { db, type Chapter, type Scene } from '../db';
import { useChapters, useCharacters, useParts, usePid, useProject, useScenes, useStrands } from '../hooks';
import { duplicateChapter } from '../lib/duplicate';
import { addChapter, nextOrder, reorder, sortManuscript } from '../lib/data';
import { STATUS } from '../lib/constants';
import { fmtNum, stripHtml, uid } from '../lib/util';
import { trashPart } from '../lib/trash';
import { AdvancedMenu, EditableTitle, Empty, PromptModal, useDragList } from '../components/ui';
import { ConvertModal } from '../components/Convert';
import ImportDraftModal from '../components/ImportDraft';

export default function Chapters() {
  const pid = usePid();
  const chapters = useChapters(pid);
  const parts = useParts(pid);
  const scenes = useScenes(pid);
  const nav = useNavigate();
  const [addingPart, setAddingPart] = useState(false);
  const [addingCh, setAddingCh] = useState<string | null | false>(false);
  const [convertPart, setConvertPart] = useState<string | null>(null);
  const [drafting, setDrafting] = useState(false);
  const groups: { id: string | null; title: string }[] = [{ id: null, title: '' }, ...parts.map((p) => ({ id: p.id, title: p.title }))];
  const partDrag = useDragList(parts.map((p) => p.id), (ids) => reorder('parts', ids));
  const project = useProject(pid);
  const [view, setView] = useState<'cards' | 'list'>(() => (localStorage.getItem('tintero.chView') as 'cards' | 'list') || 'cards');
  const setV = (v: 'cards' | 'list') => { setView(v); localStorage.setItem('tintero.chView', v); };
  const num = new Map(sortManuscript(parts, chapters, scenes).map((x, i) => [x.chapter.id, i + 1]));
  const totalW = scenes.reduce((a, s) => a + s.words, 0);
  const totalC = scenes.reduce((a, s) => a + stripHtml(s.content).length, 0);
  const goal = project?.wordGoal || 0;

  return (
    <div className="page scroll-y">
      <div className="page-inner">
        <div className="row wrap">
          <h1>Capítulos</h1>
          <span className="grow" />
          {chapters.length > 0 && <span className="small muted nowrap ch-totals" title="Palabras (caracteres) de todo el manuscrito">🗎 {fmtNum(totalW)} ({fmtNum(totalC)}){goal > 0 && <> · ◎ {fmtNum(goal)} <span style={{ color: totalW >= goal ? STATUS.done.color : STATUS.todo.color }}>({Math.round((totalW / goal) * 100)} %)</span></>}</span>}
          <div className="seg">
            <button className={view === 'cards' ? 'on' : ''} onClick={() => setV('cards')}>▦ Tarjetas</button>
            <button className={view === 'list' ? 'on' : ''} onClick={() => setV('list')}>☰ Lista</button>
          </div>
          <button className="btn" title="Añadir capítulos desde un borrador de Word (.docx) o LibreOffice (.odt)" onClick={() => setDrafting(true)}>⇪ Importar borrador</button>
          <button className="btn" onClick={() => setAddingPart(true)}>＋ Nueva parte</button>
          <button className="btn primary" onClick={() => setAddingCh(null)}>＋ Nuevo capítulo</button>
        </div>
        <p className="hint">Arrastra los capítulos para reordenarlos. Puedes agruparlos en partes (Parte I, Parte II…).</p>
        {chapters.length === 0 && <Empty>No hay capítulos todavía.</Empty>}
        {groups.map((g) => {
          const list = chapters.filter((c) => (c.partId ?? null) === g.id);
          if (g.id === null && !list.length && parts.length) return null;
          return (
            <section key={g.id ?? 'none'} className={g.id ? 'part-box' : ''} {...(g.id ? partDrag(g.id) : {})}>
              {g.id && (
                <div className="row">
                  <span className="drag-handle" title="Arrastra para reordenar partes">⠿</span>
                  <EditableTitle value={g.title} onSave={(title) => db.parts.update(g.id!, { title })} className="h2 grow" />
                  <button className="btn small" onClick={() => setAddingCh(g.id)}>＋ Capítulo</button>
                  <AdvancedMenu small items={[{ label: '⇄ Convertir en capítulo o escena…', title: 'Por si la creaste en el nivel equivocado', onClick: () => setConvertPart(g.id) }]} />
                  <button className="btn small danger" onClick={async () => {
                    if (!confirm(`¿Mover la parte «${g.title}» a la papelera? Sus capítulos no se borrarán.`)) return;
                    await trashPart(g.id!);
                  }}>Eliminar parte</button>
                </div>
              )}
              {view === 'cards' ? <ChapterCards pid={pid} list={list} scenes={scenes} parts={parts} num={num} /> : <ChapterList pid={pid} list={list} scenes={scenes} parts={parts} />}
            </section>
          );
        })}
      </div>
      {drafting && <ImportDraftModal pid={pid} onClose={() => setDrafting(false)} onDone={() => {}} />}
      {convertPart && <ConvertModal pid={pid} kind="part" id={convertPart} onClose={() => setConvertPart(null)} />}
      {addingPart && <PromptModal title="Nueva parte" label="Título" initial={`Parte ${parts.length + 1}`} onClose={() => setAddingPart(false)} onSubmit={async (title) => {
        const order = await nextOrder('parts', (x) => x.projectId === pid);
        await db.parts.add({ id: uid(), projectId: pid, title, order });
      }} />}
      {addingCh !== false && <PromptModal title="Nuevo capítulo" label="Título" initial={`Capítulo ${chapters.length + 1}`} onClose={() => setAddingCh(false)} onSubmit={async (title) => {
        const c = await addChapter(pid, title, addingCh);
        nav(c.id);
      }} />}
    </div>
  );
}

function ChapterList({ pid, list, scenes, parts }: { pid: string; list: Chapter[]; scenes: Scene[]; parts: { id: string; title: string }[] }) {
  const chars = useCharacters(pid);
  const strands = useStrands(pid);
  const drag = useDragList(list.map((c) => c.id), (ids) => reorder('chapters', ids));
  return (
    <div className="list" onDragStart={(e) => e.stopPropagation()}>
      {list.map((c) => {
        const sc = scenes.filter((s) => s.chapterId === c.id);
        const w = sc.reduce((a, s) => a + s.words, 0);
        return (
          <div key={c.id} className="list-row chapter-row" {...drag(c.id)}>
            <span className="drag-handle">⠿</span>
            <Link to={c.id} className="grow">
              <strong>{c.title || 'Sin título'}</strong>
              {stripHtml(c.reason) && <div className="small muted clamp1">{stripHtml(c.reason)}</div>}
            </Link>
            <div className="mini-status">{sc.map((s) => <i key={s.id} className="dot" title={`${s.title} — ${STATUS[s.status].name}`} style={{ background: STATUS[s.status].color }} />)}</div>
            <ChapterBadges sc={sc} chars={chars} strands={strands} />
            <span className="small muted nowrap">{sc.length} esc. · {fmtNum(w)} pal.</span>
            <button className="icon-btn" title="Duplicar el capítulo con sus escenas" onClick={() => duplicateChapter(c.id)}>⧉</button>
            {parts.length > 0 && (
              <select className="small" value={c.partId ?? ''} onChange={(e) => db.chapters.update(c.id, { partId: e.target.value || null })} title="Mover a parte">
                <option value="">Sin parte</option>{parts.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
              </select>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Personajes principales e hilos del capítulo (los nombres aparecen al pasar el ratón). */
function ChapterBadges({ sc, chars, strands }: { sc: Scene[]; chars: { id: string; name: string; kind: string }[]; strands: { id: string; name: string }[] }) {
  const cIds = new Set(sc.flatMap((s) => [...s.characterIds, ...(s.povId ? [s.povId] : [])]));
  const main = chars.filter((c) => c.kind === 'main' && cIds.has(c.id));
  const sIds = new Set(sc.flatMap((s) => s.strandIds));
  const hs = strands.filter((x) => sIds.has(x.id));
  if (!main.length && !hs.length) return null;
  return (
    <span className="small muted nowrap ch-badges">
      {main.length > 0 && <span title={'Personajes principales: ' + main.map((c) => c.name).join(', ')}>👤 {main.length}</span>}
      {hs.length > 0 && <span title={'Hilos narrativos: ' + hs.map((x) => x.name).join(', ')}>🧵 {hs.length}</span>}
    </span>
  );
}

const chapterStatus = (sc: Scene[]) => !sc.length ? 'var(--border)' : STATUS[sc.every((s) => s.status === 'done') ? 'done' : sc.some((s) => s.status !== 'todo') ? 'progress' : 'todo'].color;

/** Tarjetas de capítulo (estilo bibisco 6): al pasar el ratón por cada recuento aparecen los nombres. */
function ChapterCards({ pid, list, scenes, parts, num }: { pid: string; list: Chapter[]; scenes: Scene[]; parts: { id: string; title: string }[]; num: Map<string, number> }) {
  const chars = useCharacters(pid);
  const strands = useStrands(pid);
  const drag = useDragList(list.map((c) => c.id), (ids) => reorder('chapters', ids));
  return (
    <div className="ch-cards" onDragStart={(e) => e.stopPropagation()}>
      {list.map((c) => {
        const sc = scenes.filter((s) => s.chapterId === c.id).sort((a, b) => a.order - b.order);
        const w = sc.reduce((a, s) => a + s.words, 0);
        const chs = sc.reduce((a, s) => a + stripHtml(s.content).length, 0);
        const cIds = new Set(sc.flatMap((s) => [...s.characterIds, ...(s.povId ? [s.povId] : [])]));
        const main = chars.filter((x) => x.kind === 'main' && cIds.has(x.id));
        const sIds = new Set(sc.flatMap((s) => s.strandIds));
        const hs = strands.filter((x) => sIds.has(x.id));
        const groups = [...new Map(chars.filter((x) => cIds.has(x.id) && x.group?.trim()).map((x) => [x.group.trim(), x.color])).entries()];
        const n = num.get(c.id);
        return (
          <div key={c.id} className="ch-card" {...drag(c.id)}>
            <Link to={c.id} className="ch-card-link">
              <div className="ch-card-top">
                <span className="ch-card-ico">🔖</span>
                <div className="grow">
                  <div className="ch-card-num">Capítulo {n}</div>
                  <div className="ch-card-stats" onClick={(e) => e.preventDefault()}>
                    <Stat icon="🗋" n={sc.length} title="Escenas" items={sc.map((s, i) => `#${i + 1} ${s.title || 'Sin título'}`)} />
                    <Stat icon="👤" n={main.length} title="Personajes principales" items={main.map((x) => x.name)} />
                    <Stat icon="🧵" n={hs.length} title="Hilos narrativos" items={hs.map((x) => x.name)} />
                    <span className="ch-stat" title="Palabras (caracteres)">🗎 {fmtNum(w)} ({fmtNum(chs)})</span>
                  </div>
                </div>
                <i className="dot" title={sc.length ? 'Estado de sus escenas' : 'Sin escenas'} style={{ background: chapterStatus(sc) }} />
              </div>
              <div className="ch-card-title">{c.title || 'Sin título'}</div>
              {stripHtml(c.reason) && <div className="small muted clamp1">{stripHtml(c.reason)}</div>}
              {groups.length > 0 && (
                <div className="ch-card-groups">
                  {groups.slice(0, 2).map(([g, col]) => <span key={g} className="ch-group" title={g}><i className="dot" style={{ background: col || 'var(--accent)' }} />{g}</span>)}
                  {groups.length > 2 && <span className="ch-group more" title={groups.slice(2).map(([g]) => g).join(', ')}>+{groups.length - 2}</span>}
                </div>
              )}
            </Link>
            <div className="ch-card-actions">
              <button className="icon-btn" title="Duplicar el capítulo con sus escenas" onClick={() => duplicateChapter(c.id)}>⧉</button>
              {parts.length > 0 && (
                <select className="small" value={c.partId ?? ''} onChange={(e) => db.chapters.update(c.id, { partId: e.target.value || null })} title="Mover a parte">
                  <option value="">Sin parte</option>{parts.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                </select>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Stat({ icon, n, title, items }: { icon: string; n: number; title: string; items: string[] }) {
  return (
    <span className="ch-stat">
      {icon} {n}
      {items.length > 0 && <span className="ch-pop"><span className="ch-pop-title">{title}</span>{items.slice(0, 12).map((x, i) => <span key={i}>{x}</span>)}{items.length > 12 && <span className="muted">y {items.length - 12} más…</span>}</span>}
    </span>
  );
}
