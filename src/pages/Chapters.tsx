import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { db, type Chapter, type Scene } from '../db';
import { useChapters, useParts, usePid, useScenes } from '../hooks';
import { addChapter, nextOrder, reorder } from '../lib/data';
import { STATUS } from '../lib/constants';
import { fmtNum, stripHtml, uid } from '../lib/util';
import { trashPart } from '../lib/trash';
import { AdvancedMenu, EditableTitle, Empty, PromptModal, useDragList } from '../components/ui';
import { ConvertModal } from '../components/Convert';

export default function Chapters() {
  const pid = usePid();
  const chapters = useChapters(pid);
  const parts = useParts(pid);
  const scenes = useScenes(pid);
  const nav = useNavigate();
  const [addingPart, setAddingPart] = useState(false);
  const [addingCh, setAddingCh] = useState<string | null | false>(false);
  const [convertPart, setConvertPart] = useState<string | null>(null);
  const groups: { id: string | null; title: string }[] = [{ id: null, title: '' }, ...parts.map((p) => ({ id: p.id, title: p.title }))];
  const partDrag = useDragList(parts.map((p) => p.id), (ids) => reorder('parts', ids));

  return (
    <div className="page scroll-y">
      <div className="page-inner">
        <div className="row wrap">
          <h1 className="grow">Capítulos</h1>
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
              <ChapterList pid={pid} list={list} scenes={scenes} parts={parts} />
            </section>
          );
        })}
      </div>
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
            <span className="small muted nowrap">{sc.length} esc. · {fmtNum(w)} pal.</span>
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
