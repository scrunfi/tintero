import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { db, type Idea } from '../db';
import { createProject } from '../lib/data';
import { TRASH_DAYS, daysLeft, purgeProject, restoreProject, trashProject } from '../lib/trash';
import { TEMPLATES } from '../lib/templates';
import { exportAllFile, exportProjectFile, importFile } from '../lib/backup';
import { fmtDate, fmtNum } from '../lib/util';
import { Modal } from '../components/ui';
import AppSettingsModal from '../components/AppSettingsModal';
import AccountModal, { SyncBadge } from '../components/Account';
import ImportDraftModal from '../components/ImportDraft';
import Ideas from '../components/Ideas';

export default function Home() {
  const nav = useNavigate();
  const all = useLiveQuery(() => db.projects.orderBy('updatedAt').reverse().toArray()) ?? [];
  const projects = all.filter((p) => !p.deletedAt);
  const trashed = all.filter((p) => p.deletedAt);
  const [showTrash, setShowTrash] = useState(false);
  const words = useLiveQuery(async () => {
    const m: Record<string, number> = {};
    await db.scenes.each((s) => { m[s.projectId] = (m[s.projectId] || 0) + (s.words || 0); });
    return m;
  }) ?? {};
  const [creating, setCreating] = useState(false);
  const [fromIdea, setFromIdea] = useState<Idea | null>(null);
  const nIdeas = useLiveQuery(() => db.ideas.count()) ?? 0;
  const [drafting, setDrafting] = useState(false);
  // Última escena en la que se trabajó (de cualquier proyecto que no esté en la papelera).
  const lastScene = useLiveQuery(async () => {
    const live = new Set((await db.projects.toArray()).filter((p) => !p.deletedAt).map((p) => p.id));
    let best: { id: string; projectId: string; title: string; updatedAt: number; chapterId: string } | null = null;
    await db.scenes.each((s) => { if (live.has(s.projectId) && (!best || s.updatedAt > best.updatedAt)) best = s; });
    if (!best) return null;
    const b = best as { id: string; projectId: string; title: string; updatedAt: number; chapterId: string };
    const ch = await db.chapters.get(b.chapterId);
    return { ...b, chapter: ch?.title ?? '' };
  });
  const [prefs, setPrefs] = useState(false);
  const [account, setAccount] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const doImport = async (f: File | undefined) => {
    if (!f) return;
    try {
      const ids = await importFile(f);
      alert(ids.length === 1 ? 'Proyecto importado.' : `${ids.length} proyectos importados.`);
    } catch (e: any) {
      alert('No se pudo importar: ' + e.message);
    }
  };

  return (
    <div className="home">
      <header className="home-head">
        <div className="brand"><span className="logo">✒</span> Tintero</div>
        <div className="row">
          <SyncBadge onClick={() => setAccount(true)} />
          <button className="btn" onClick={() => fileRef.current?.click()} title="Abrir una copia de un proyecto de Tintero (.json)">Importar proyecto</button>
          <button className="btn" onClick={() => setDrafting(true)} title="Crear un proyecto a partir de un borrador de Word (.docx) o LibreOffice (.odt)">Importar borrador</button>
          <button className="btn" onClick={exportAllFile} disabled={!projects.length && !nIdeas}>Copia de todo</button>
          <button className="btn" onClick={() => setPrefs(true)}>⚙ Preferencias</button>
          {trashed.length > 0 && <button className="btn" onClick={() => setShowTrash(true)}>🗑 Papelera ({trashed.length})</button>}
          <button className="btn primary" onClick={() => setCreating(true)}>＋ Nuevo proyecto</button>
        </div>
        <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => { doImport(e.target.files?.[0]); e.target.value = ''; }} />
      </header>
      <main className="home-main">
        {projects.length === 0 ? (
          <div className="welcome">
            <h1>Tu taller de escritura</h1>
            <p>Planifica tu novela con personajes, lugares, objetos, hilos narrativos y relaciones; escríbela por capítulos y escenas; organízala en el tablero de corcho; sigue tus objetivos y expórtala a Word, ePub o PDF.</p>
            <button className="btn primary big" onClick={() => setCreating(true)}>Empezar un proyecto</button>
          </div>
        ) : (<>
          {lastScene && (() => {
            const lp = projects.find((p) => p.id === lastScene.projectId);
            return lp ? (
              <div className="back-card" role="link" onClick={() => nav(`/p/${lp.id}/escena/${lastScene.id}`)}>
                <span className="bc-icon">✎</span>
                <div className="grow">
                  <strong>Volver a escribir</strong>
                  <div className="small muted">{lastScene.title || 'Sin título'} — {lastScene.chapter} · {lp.title} · {fmtDate(lastScene.updatedAt)}</div>
                </div>
                <span className="btn primary small">Abrir</span>
              </div>
            ) : null;
          })()}
          <div className="project-grid">
            {projects.map((p) => (
              <article key={p.id} className="project-card" onClick={() => nav(`/p/${p.id}`)}>
                {p.cover ? <img className="cover" src={p.cover} alt="" /> : <div className="cover ph">{p.title.slice(0, 1).toUpperCase()}</div>}
                <div className="pc-body">
                  <h3>{p.title}</h3>
                  {p.subtitle && <p className="muted">{p.subtitle}</p>}
                  <p className="small muted">{p.author || 'Sin autor'} · {fmtNum(words[p.id] || 0)} palabras</p>
                  <p className="small muted">Modificado {fmtDate(p.updatedAt)}</p>
                </div>
                <div className="pc-actions" onClick={(e) => e.stopPropagation()}>
                  <button className="icon-btn" title="Exportar proyecto" onClick={() => exportProjectFile(p.id)}>⬇</button>
                  <button className="icon-btn danger" title="Eliminar proyecto" onClick={() => {
                    if (confirm(`¿Mover «${p.title}» a la papelera? Podrás recuperarlo durante ${TRASH_DAYS} días.`)) trashProject(p.id);
                  }}>🗑</button>
                </div>
              </article>
            ))}
          </div>
        </>)}
        <Ideas onMakeProject={(i) => { setFromIdea(i); setCreating(true); }} />
      </main>
      {drafting && <ImportDraftModal onClose={() => setDrafting(false)} onDone={(id) => nav(`/p/${id}`)} />}
      {creating && <NewProjectModal idea={fromIdea} onClose={() => { setCreating(false); setFromIdea(null); }} onCreated={(id) => nav(`/p/${id}`)} />}
      {prefs && <AppSettingsModal onClose={() => setPrefs(false)} />}
      {showTrash && (
        <Modal title="Proyectos en la papelera" onClose={() => setShowTrash(false)}>
          <p className="hint">Se borran definitivamente a los {TRASH_DAYS} días.</p>
          {trashed.length === 0 && <p className="muted">La papelera está vacía.</p>}
          <div className="list">
            {trashed.map((p) => (
              <div key={p.id} className="list-row">
                <div className="grow"><strong>{p.title}</strong><div className="small muted">Eliminado {fmtDate(p.deletedAt!)} · quedan {daysLeft(p.deletedAt!)} días</div></div>
                <button className="btn small primary" onClick={() => restoreProject(p.id)}>Restaurar</button>
                <button className="btn small danger" onClick={() => {
                  if (prompt('Esto no se puede deshacer. Escribe el título del proyecto para borrarlo para siempre:\n\n' + p.title) === p.title) purgeProject(p.id);
                }}>Borrar</button>
              </div>
            ))}
          </div>
        </Modal>
      )}
      {account && <AccountModal onClose={() => setAccount(false)} />}
    </div>
  );
}

function NewProjectModal({ idea, onClose, onCreated }: { idea?: Idea | null; onClose: () => void; onCreated: (id: string) => void }) {
  const [title, setTitle] = useState(idea?.title ?? '');
  const [author, setAuthor] = useState('');
  const [genre, setGenre] = useState('');
  const [wordGoal, setWordGoal] = useState(80000);
  const [tpl, setTpl] = useState('vacio');
  const cur = TEMPLATES.find((t) => t.id === tpl)!;
  const nBeats = cur.parts.reduce((a, p) => a + p.beats.length, 0);
  const ok = async () => {
    if (!title.trim()) return;
    const p = await createProject({ title: title.trim(), author, genre, wordGoal, ...(idea ? { premise: textToHtml(idea.text) } : {}) }, tpl);
    if (idea) await db.ideas.update(idea.id, { projectId: p.id });
    onClose();
    onCreated(p.id);
  };
  return (
    <Modal title={idea ? 'Nuevo proyecto a partir de una idea' : 'Nuevo proyecto'} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={ok} disabled={!title.trim()}>Crear</button></>}>
      <label className="field"><span>Título</span><input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ok()} /></label>
      {idea && <p className="small muted">La idea se guardará como premisa del proyecto.</p>}
      <label className="field"><span>Autor/a</span><input value={author} onChange={(e) => setAuthor(e.target.value)} /></label>
      <label className="field"><span>Género</span><input value={genre} placeholder="Novela negra, fantasía, ficción histórica…" onChange={(e) => setGenre(e.target.value)} /></label>
      <label className="field"><span>Objetivo de palabras</span><input type="number" min={0} step={1000} value={wordGoal} onChange={(e) => setWordGoal(+e.target.value)} /></label>
      <label className="field"><span>Estructura</span>
        <select value={tpl} onChange={(e) => setTpl(e.target.value)}>
          {TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </label>
      <p className="small muted">{cur.description}{nBeats ? ` Se crearán ${nBeats} capítulos, uno por cada punto, con una guía de lo que debe ocurrir en el motivo del capítulo y en la sinopsis de su escena. Puedes renombrarlos, fusionarlos o borrarlos.` : ''}</p>
    </Modal>
  );
}

/** Texto plano de una idea → párrafos HTML para el editor de la premisa. */
function textToHtml(t: string) {
  const esc = (x: string) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return t.split(/\n{2,}/).map((par) => `<p>${esc(par.trim()).replace(/\n/g, '<br>')}</p>`).join('');
}
