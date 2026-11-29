import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { db } from '../db';
import { createProject, deleteProject } from '../lib/data';
import { exportAllFile, exportProjectFile, importFile } from '../lib/backup';
import { fmtDate, fmtNum } from '../lib/util';
import { Modal } from '../components/ui';
import AppSettingsModal from '../components/AppSettingsModal';
import AccountModal, { SyncBadge } from '../components/Account';

export default function Home() {
  const nav = useNavigate();
  const projects = useLiveQuery(() => db.projects.orderBy('updatedAt').reverse().toArray()) ?? [];
  const words = useLiveQuery(async () => {
    const m: Record<string, number> = {};
    await db.scenes.each((s) => { m[s.projectId] = (m[s.projectId] || 0) + (s.words || 0); });
    return m;
  }) ?? {};
  const [creating, setCreating] = useState(false);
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
          <button className="btn" onClick={() => fileRef.current?.click()}>Importar proyecto</button>
          <button className="btn" onClick={exportAllFile} disabled={!projects.length}>Copia de todo</button>
          <button className="btn" onClick={() => setPrefs(true)}>⚙ Preferencias</button>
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
        ) : (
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
                    if (prompt(`Esta acción no se puede deshacer. Escribe el título del proyecto para eliminarlo:\n\n${p.title}`) === p.title) deleteProject(p.id);
                  }}>🗑</button>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
      {creating && <NewProjectModal onClose={() => setCreating(false)} onCreated={(id) => nav(`/p/${id}`)} />}
      {prefs && <AppSettingsModal onClose={() => setPrefs(false)} />}
      {account && <AccountModal onClose={() => setAccount(false)} />}
    </div>
  );
}

function NewProjectModal({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [genre, setGenre] = useState('');
  const [wordGoal, setWordGoal] = useState(80000);
  const ok = async () => {
    if (!title.trim()) return;
    const p = await createProject({ title: title.trim(), author, genre, wordGoal });
    onClose();
    onCreated(p.id);
  };
  return (
    <Modal title="Nuevo proyecto" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={ok} disabled={!title.trim()}>Crear</button></>}>
      <label className="field"><span>Título</span><input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ok()} /></label>
      <label className="field"><span>Autor/a</span><input value={author} onChange={(e) => setAuthor(e.target.value)} /></label>
      <label className="field"><span>Género</span><input value={genre} placeholder="Novela negra, fantasía, ficción histórica…" onChange={(e) => setGenre(e.target.value)} /></label>
      <label className="field"><span>Objetivo de palabras</span><input type="number" min={0} step={1000} value={wordGoal} onChange={(e) => setWordGoal(+e.target.value)} /></label>
    </Modal>
  );
}
