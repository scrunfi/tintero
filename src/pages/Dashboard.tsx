import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { addChapter, addScene, sortManuscript } from '../lib/data';
import ImportDraftModal from '../components/ImportDraft';
import { db } from '../db';
import { useChapters, useCharacters, useParts, usePid, usePlaces, useProject, useScenes, useStats, useStrands, useThings } from '../hooks';
import { STATUS } from '../lib/constants';
import { fmtDate, fmtNum, todayStr } from '../lib/util';
import { EditableTitle, ImageGallery, Progress, TextField } from '../components/ui';

export default function Dashboard() {
  const pid = usePid();
  const p = useProject(pid);
  const chapters = useChapters(pid);
  const scenes = useScenes(pid);
  const chars = useCharacters(pid);
  const places = usePlaces(pid);
  const things = useThings(pid);
  const strands = useStrands(pid);
  const stats = useStats(pid);
  const parts = useParts(pid);
  const nav = useNavigate();
  const [drafting, setDrafting] = useState(false);
  if (!p) return null;
  const total = scenes.reduce((a, s) => a + s.words, 0);
  const today = stats.find((s) => s.date === todayStr())?.words ?? 0;
  const last = [...scenes].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 6);
  const byStatus = (k: keyof typeof STATUS) => scenes.filter((s) => s.status === k).length;
  const up = (patch: any) => db.projects.update(pid, { ...patch, updatedAt: Date.now() });

  return (
    <div className="page scroll-y">
      <div className="page-inner">
        <div className="dash-head">
          <div className="dash-cover">
            {p.cover ? <img src={p.cover} alt="Portada" /> : <div className="cover ph big">{p.title.slice(0, 1)}</div>}
            <label className="btn small">
              {p.cover ? 'Cambiar portada' : 'Añadir portada'}
              <input type="file" accept="image/*" hidden onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const { resizeImage } = await import('../lib/util');
                up({ cover: await resizeImage(f, 1600) });
              }} />
            </label>
            {p.cover && <button className="link small" onClick={() => up({ cover: '' })}>Quitar portada</button>}
          </div>
          <div className="grow">
            <EditableTitle value={p.title} onSave={(title) => up({ title })} className="h1" />
            <EditableTitle value={p.subtitle} onSave={(subtitle) => up({ subtitle })} placeholder="Subtítulo" className="h3 muted" />
            <div className="grid2 tight">
              <TextField label="Autor/a" value={p.author} onSave={(author) => up({ author })} />
              <TextField label="Género" value={p.genre} onSave={(genre) => up({ genre })} />
            </div>
            {last[0] && <Link className="btn primary" to={`/p/${pid}/escena/${last[0].id}`}>✎ Seguir escribiendo: {last[0].title || 'Sin título'}</Link>}
          </div>
        </div>

        {!p.welcomeDone && total === 0 && (
          <div className="welcome-card">
            <button className="icon-btn close" title="Cerrar la bienvenida" onClick={() => up({ welcomeDone: true })}>×</button>
            <h2>¿Por dónde quieres empezar?</h2>
            <div className="welcome-actions">
              <button onClick={async () => {
                const first = sortManuscript(parts, chapters, scenes).flatMap((x) => x.scenes)[0];
                if (first) return nav(`/p/${pid}/escena/${first.id}`);
                const ch = chapters[0] ?? await addChapter(pid, 'Capítulo 1');
                const sc = await addScene(pid, ch.id);
                nav(`/p/${pid}/escena/${sc.id}`);
              }}><strong>✎ Empezar a escribir</strong><span className="small muted">Abre la primera escena del primer capítulo y ponte a escribir.</span></button>
              <button onClick={() => nav(`/p/${pid}/personajes`)}><strong>👤 Crear un personaje</strong><span className="small muted">Empieza por quién protagoniza tu historia.</span></button>
              <button onClick={() => setDrafting(true)}><strong>⇪ Importar tu borrador</strong><span className="small muted">Trae lo que ya tienes escrito en Word o LibreOffice.</span></button>
            </div>
            <p className="small muted">También puedes definir la <Link to={`/p/${pid}/arquitectura`}>premisa y la arquitectura de la novela</Link> o fijar tus <Link to={`/p/${pid}/objetivos`}>objetivos de escritura</Link>.</p>
          </div>
        )}

        <div className="cards">
          <div className="card stat">
            <div className="stat-n">{fmtNum(total)}</div><div className="muted">palabras en total</div>
            {p.wordGoal > 0 && <><Progress value={total} max={p.wordGoal} /><div className="small muted">{Math.round((total / p.wordGoal) * 100)}% de {fmtNum(p.wordGoal)}</div></>}
          </div>
          <div className="card stat">
            <div className="stat-n">{fmtNum(today)}</div><div className="muted">palabras hoy</div>
            {p.dailyGoal > 0 && <><Progress value={today} max={p.dailyGoal} /><div className="small muted">objetivo diario: {fmtNum(p.dailyGoal)}</div></>}
          </div>
          <div className="card stat">
            <div className="stat-n">{chapters.length} / {scenes.length}</div><div className="muted">capítulos / escenas</div>
            <div className="status-bar">
              {(Object.keys(STATUS) as (keyof typeof STATUS)[]).map((k) => (
                <div key={k} style={{ flex: byStatus(k) || 0.0001, background: STATUS[k].color }} title={`${STATUS[k].name}: ${byStatus(k)}`} />
              ))}
            </div>
            <div className="small muted">{(Object.keys(STATUS) as (keyof typeof STATUS)[]).map((k) => `${STATUS[k].name}: ${byStatus(k)}`).join(' · ')}</div>
          </div>
          <div className="card stat">
            <div className="stat-n">{chars.length}</div><div className="muted">personajes</div>
            <div className="small muted">{places.length} lugares · {things.length} objetos · {strands.length} hilos</div>
          </div>
        </div>

        <h2>Escenas recientes</h2>
        <div className="list">
          {last.map((s) => (
            <Link key={s.id} to={`/p/${pid}/escena/${s.id}`} className="list-row">
              <i className="dot" style={{ background: STATUS[s.status].color }} />
              <span className="grow">{s.title || 'Sin título'} <span className="muted small">— {chapters.find((c) => c.id === s.chapterId)?.title}</span></span>
              <span className="small muted">{fmtNum(s.words)} pal. · {fmtDate(s.updatedAt)}</span>
            </Link>
          ))}
        </div>
      </div>
      {drafting && <ImportDraftModal pid={pid} onClose={() => setDrafting(false)} onDone={() => { up({ welcomeDone: true }); nav(`/p/${pid}/capitulos`); }} />}
    </div>
  );
}

export { ImageGallery };
