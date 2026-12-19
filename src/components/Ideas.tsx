import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { db, type Idea } from '../db';
import { fmtDate, uid } from '../lib/util';
import { Modal } from './ui';

/** Cuaderno de ideas para historias futuras, en la página principal. */
export default function Ideas({ onMakeProject }: { onMakeProject: (idea: Idea) => void }) {
  const nav = useNavigate();
  const ideas = useLiveQuery(() => db.ideas.orderBy('updatedAt').reverse().toArray()) ?? [];
  const projects = useLiveQuery(() => db.projects.toArray()) ?? [];
  const [quick, setQuick] = useState('');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<Idea | null>(null);

  const add = async () => {
    const t = quick.trim();
    if (!t) return;
    const now = Date.now();
    await db.ideas.add({ id: uid(), title: '', text: t, tags: [], createdAt: now, updatedAt: now });
    setQuick('');
  };

  const q = query.trim().toLowerCase();
  const shown = ideas
    .filter((i) => !q || [i.title, i.text, ...i.tags].some((s) => s.toLowerCase().includes(q)))
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));
  const liveProject = (id?: string) => (id ? projects.find((p) => p.id === id && !p.deletedAt) : undefined);

  return (
    <section className="ideas">
      <div className="ideas-head">
        <h2>💡 Ideas</h2>
        <span className="small muted">Semillas para historias nuevas: una premisa, un personaje, una imagen, un «¿y si…?».</span>
        {ideas.length > 3 && <input className="ideas-search" placeholder="Buscar ideas…" value={query} onChange={(e) => setQuery(e.target.value)} />}
      </div>
      <div className="ideas-quick">
        <textarea
          rows={2}
          placeholder="Apunta una idea… (Ctrl+Intro para guardar)"
          value={quick}
          onChange={(e) => setQuick(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); add(); } }}
        />
        <button className="btn primary" onClick={add} disabled={!quick.trim()}>Guardar idea</button>
      </div>
      {shown.length > 0 && (
        <div className="ideas-grid">
          {shown.map((i) => {
            const proj = liveProject(i.projectId);
            return (
              <article key={i.id} className={'idea-card' + (i.pinned ? ' pinned' : '')} onClick={() => setEditing(i)}>
                {i.title && <h4>{i.title}</h4>}
                <p className="idea-text">{i.text}</p>
                {i.tags.length > 0 && <div className="idea-tags">{i.tags.map((t) => <span key={t} className="idea-tag">{t}</span>)}</div>}
                <div className="idea-foot" onClick={(e) => e.stopPropagation()}>
                  <span className="small muted grow">{new Date(i.updatedAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                  <button className="icon-btn" title={i.pinned ? 'Desfijar' : 'Fijar arriba'} onClick={() => db.ideas.update(i.id, { pinned: !i.pinned })}>{i.pinned ? '★' : '☆'}</button>
                  {proj
                    ? <button className="btn small" title="Abrir el proyecto nacido de esta idea" onClick={() => nav(`/p/${proj.id}`)}>Ver proyecto</button>
                    : <button className="btn small" title="Crear un proyecto con esta idea como premisa" onClick={() => onMakeProject(i)}>Convertir en proyecto</button>}
                  <button className="icon-btn danger" title="Borrar idea" onClick={() => { if (confirm('¿Borrar esta idea?')) db.ideas.delete(i.id); }}>🗑</button>
                </div>
              </article>
            );
          })}
        </div>
      )}
      {ideas.length > 0 && shown.length === 0 && <p className="muted">Ninguna idea coincide con «{query}».</p>}
      {editing && <IdeaModal idea={editing} onClose={() => setEditing(null)} />}
    </section>
  );
}

function IdeaModal({ idea, onClose }: { idea: Idea; onClose: () => void }) {
  const [title, setTitle] = useState(idea.title);
  const [text, setText] = useState(idea.text);
  const [tags, setTags] = useState(idea.tags.join(', '));
  const save = async () => {
    await db.ideas.update(idea.id, {
      title: title.trim(),
      text: text.trim(),
      tags: [...new Set(tags.split(',').map((t) => t.trim()).filter(Boolean))],
      updatedAt: Date.now(),
    });
    onClose();
  };
  return (
    <Modal title="Idea" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={save} disabled={!text.trim() && !title.trim()}>Guardar</button></>}>
      <label className="field"><span>Título (opcional)</span><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Un nombre provisional" /></label>
      <label className="field"><span>Idea</span><textarea autoFocus rows={8} value={text} onChange={(e) => setText(e.target.value)} /></label>
      <label className="field"><span>Etiquetas</span><input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="fantasía, relato corto, personaje…" /></label>
      <p className="small muted">Creada {fmtDate(idea.createdAt)}</p>
    </Modal>
  );
}
