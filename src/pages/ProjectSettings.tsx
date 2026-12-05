import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { db, type Label } from '../db';
import { usePid, useProject } from '../hooks';
import { CHARACTER_SECTIONS, PALETTE } from '../lib/constants';
import { trashProject } from '../lib/trash';
import { bundleProject, exportProjectFile, importBundle } from '../lib/backup';
import { uid } from '../lib/util';
import { ColorPicker, TextField } from '../components/ui';

export default function ProjectSettings() {
  const pid = usePid();
  const p = useProject(pid);
  const nav = useNavigate();
  const [qsec, setQsec] = useState(CHARACTER_SECTIONS[0].key);
  if (!p) return null;
  const up = (patch: any) => db.projects.update(pid, { ...patch, updatedAt: Date.now() });
  const setLabels = (labels: Label[]) => up({ labels });
  const allSecs = [...CHARACTER_SECTIONS, ...(p.extraSections || []).map((x) => ({ ...x, hint: '' }))];
  const sec = allSecs.find((s) => s.key === qsec) ?? allSecs[0];
  const isExtra = (p.extraSections || []).some((x) => x.key === sec.key);
  const questions = isExtra ? sec.questions : p.customQuestions?.[sec.key] ?? sec.questions;
  const setQuestions = (qs: string[]) => {
    if (isExtra) up({ extraSections: p.extraSections.map((x) => (x.key === sec.key ? { ...x, questions: qs } : x)) });
    else up({ customQuestions: { ...p.customQuestions, [sec.key]: qs } });
  };

  return (
    <div className="page scroll-y">
      <div className="page-inner">
        <h1>Ajustes del proyecto</h1>
        <section className="card">
          <h3>Datos</h3>
          <div className="grid2 tight">
            <TextField label="Título" value={p.title} onSave={(title) => up({ title })} />
            <TextField label="Subtítulo" value={p.subtitle} onSave={(subtitle) => up({ subtitle })} />
            <TextField label="Autor/a" value={p.author} onSave={(author) => up({ author })} />
            <label className="field"><span>Idioma del texto</span>
              <select value={p.language} onChange={(e) => up({ language: e.target.value })}>
                <option value="es">Español</option><option value="ca">Catalán</option><option value="gl">Gallego</option><option value="eu">Euskera</option><option value="en">Inglés</option><option value="pt">Portugués</option><option value="fr">Francés</option><option value="it">Italiano</option>
              </select>
            </label>
          </div>
          <label className="check"><input type="checkbox" checked={!!p.smartQuotes} onChange={(e) => up({ smartQuotes: e.target.checked })} /> Comillas tipográficas automáticas al escribir: <code>"</code> se convierte en « o », y <code>'</code> en ’ (pulsa Retroceso justo después para dejar la comilla recta)</label>
        </section>

        <section className="card">
          <h3>Etiquetas de escena</h3>
          <p className="hint">Además del estado (por hacer, en progreso, terminado), cada escena puede tener una etiqueta de color, como en Scrivener.</p>
          {p.labels.map((l, i) => (
            <div key={l.id} className="row">
              <input value={l.name} onChange={(e) => setLabels(p.labels.map((x) => (x.id === l.id ? { ...x, name: e.target.value } : x)))} />
              <ColorPicker value={l.color} palette={PALETTE} onChange={(color) => setLabels(p.labels.map((x) => (x.id === l.id ? { ...x, color } : x)))} />
              <button className="icon-btn" disabled={i === 0} onClick={() => { const a = [...p.labels]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; setLabels(a); }}>↑</button>
              <button className="icon-btn danger" onClick={() => confirm(`¿Eliminar la etiqueta «${l.name}»?`) && setLabels(p.labels.filter((x) => x.id !== l.id))}>🗑</button>
            </div>
          ))}
          <button className="btn small" onClick={() => setLabels([...p.labels, { id: uid(), name: 'Nueva etiqueta', color: PALETTE[p.labels.length % PALETTE.length] }])}>＋ Etiqueta</button>
        </section>

        <section className="card">
          <h3>Ficha de personajes principales</h3>
          <p className="hint">Personaliza las preguntas de cada sección de la entrevista o crea secciones nuevas. Las respuestas existentes se asocian por posición.</p>
          <div className="row wrap">
            <select value={sec.key} onChange={(e) => setQsec(e.target.value)}>{allSecs.map((s) => <option key={s.key} value={s.key}>{s.title}</option>)}</select>
            <button className="btn small" onClick={() => { const t = prompt('Nombre de la nueva sección'); if (t) { const key = 'x' + uid(); up({ extraSections: [...(p.extraSections || []), { key, title: t, questions: [] }] }); setQsec(key); } }}>＋ Nueva sección</button>
            {isExtra && <button className="btn small danger" onClick={() => { if (confirm('¿Eliminar esta sección? Las respuestas se conservarán ocultas.')) { up({ extraSections: p.extraSections.filter((x) => x.key !== sec.key) }); setQsec(CHARACTER_SECTIONS[0].key); } }}>Eliminar sección</button>}
            {!isExtra && p.customQuestions?.[sec.key] && <button className="btn small" onClick={() => { const c = { ...p.customQuestions }; delete c[sec.key]; up({ customQuestions: c }); }}>Restaurar preguntas originales</button>}
          </div>
          <QuestionsEditor key={sec.key + questions.length} questions={questions} onChange={setQuestions} />
        </section>

        <section className="card">
          <h3>Proyecto</h3>
          <div className="row wrap">
            <button className="btn" onClick={() => exportProjectFile(pid)}>⬇ Descargar copia del proyecto</button>
            <button className="btn" onClick={async () => { const b = await bundleProject(pid); b.project.title += ' (copia)'; const id = await importBundle(b, true); nav(`/p/${id}`); }}>Duplicar proyecto</button>
            <button className="btn danger" onClick={async () => { if (confirm(`¿Mover «${p.title}» a la papelera? Podrás recuperarlo desde la pantalla de inicio durante 30 días.`)) { await trashProject(pid); nav('/'); } }}>Eliminar proyecto</button>
          </div>
        </section>
      </div>
    </div>
  );
}

function QuestionsEditor({ questions, onChange }: { questions: string[]; onChange: (q: string[]) => void }) {
  const [qs, setQs] = useState(questions);
  const commit = (a: string[]) => { setQs(a); onChange(a); };
  return (
    <div className="q-editor">
      {qs.map((q, i) => (
        <div key={i} className="row tight">
          <span className="muted small">{i + 1}.</span>
          <input className="grow" value={q} onChange={(e) => setQs(qs.map((x, j) => (j === i ? e.target.value : x)))} onBlur={() => onChange(qs)} />
          <button className="icon-btn danger" title="Quitar" onClick={() => commit(qs.filter((_, j) => j !== i))}>✕</button>
        </div>
      ))}
      <button className="btn small" onClick={() => commit([...qs, 'Nueva pregunta'])}>＋ Pregunta</button>
    </div>
  );
}
