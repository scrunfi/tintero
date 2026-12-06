import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate, useParams, Link, useLocation } from 'react-router-dom';
import { useChapters, useParts, useProject, useScenes } from '../hooks';
import { addScene, sortManuscript } from '../lib/data';
import { STATUS } from '../lib/constants';
import { restoreProject } from '../lib/trash';
import { fmtNum } from '../lib/util';
import AppSettingsModal from '../components/AppSettingsModal';
import NameGenerator from '../components/NameGenerator';
import ErrorBoundary from '../components/ErrorBoundary';
import AccountModal, { SyncBadge } from '../components/Account';
import { SprintStartModal, SprintWidget } from '../components/Sprint';

export default function ProjectLayout() {
  const { pid } = useParams();
  const project = useProject(pid!);
  const chapters = useChapters(pid!);
  const parts = useParts(pid!);
  const scenes = useScenes(pid!);
  const nav = useNavigate();
  const loc = useLocation();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [prefs, setPrefs] = useState(false);
  const [names, setNames] = useState(false);
  const [account, setAccount] = useState(false);
  const [sprint, setSprint] = useState(false);
  const [collapsed, setCollapsed] = useState(() => window.innerWidth < 900);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'f') { e.preventDefault(); nav(`/p/${pid}/buscar`); }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [pid, nav]);

  useEffect(() => { if (window.innerWidth < 900) setCollapsed(true); }, [loc.pathname]);

  useEffect(() => { if (project) document.title = `${project.title} · Tintero`; }, [project?.title]);

  if (project === undefined) return <div className="loading">Cargando…</div>;
  if (project === null) return <div className="loading">Proyecto no encontrado. <Link to="/">Volver</Link></div>;
  if (project.deletedAt) return (
    <div className="loading">
      <p>«{project.title}» está en la papelera.</p>
      <div className="row"><Link to="/" className="btn">Volver</Link><button className="btn primary" onClick={() => restoreProject(project.id)}>Restaurar proyecto</button></div>
    </div>
  );

  const total = scenes.reduce((a, s) => a + (s.words || 0), 0);
  const ms = sortManuscript(parts, chapters, scenes);
  const curSid = loc.pathname.split('/escena/')[1];
  const curCh = scenes.find((s) => s.id === curSid)?.chapterId;
  const L = (to: string, label: string, icon: string) => (
    <NavLink to={`/p/${pid}${to}`} end={to === ''} className={({ isActive }) => 'nav-item' + (isActive ? ' active' : '')}>
      <span className="nav-ico">{icon}</span>{label}
    </NavLink>
  );

  return (
    <div className={'app' + (collapsed ? ' collapsed' : '')}>
      <aside className="sidebar">
        <div className="side-head">
          <Link to="/" className="back" title="Todos los proyectos">‹ Proyectos</Link>
          <button className="icon-btn" onClick={() => setCollapsed(true)} title="Ocultar panel">⇤</button>
        </div>
        <div className="side-title" title={project.title}>{project.title}</div>
        <div className="side-sync"><SyncBadge onClick={() => setAccount(true)} /></div>
        <div className="side-words">{fmtNum(total)} palabras{project.wordGoal ? ` de ${fmtNum(project.wordGoal)}` : ''}</div>
        <nav className="side-nav">
          {L('', 'Inicio', '⌂')}
          <div className="nav-group">Planificación</div>
          {L('/arquitectura', 'Arquitectura', '▦')}
          {L('/personajes', 'Personajes', '☺')}
          {L('/lugares', 'Lugares', '⚑')}
          {L('/objetos', 'Objetos', '◆')}
          {L('/relaciones', 'Relaciones', '⚭')}
          {L('/galeria', 'Galería', '▣')}
          <div className="nav-group">Escritura</div>
          {L('/capitulos', 'Capítulos', '☰')}
          <div className="binder">
            {ms.map(({ chapter, scenes: sc }) => {
              const isOpen = open[chapter.id] ?? (loc.pathname.includes(chapter.id) || curCh === chapter.id);
              const active = loc.pathname.endsWith('/capitulos/' + chapter.id);
              return (
                <div key={chapter.id}>
                  <div className={'binder-ch' + (active ? ' active' : '')}>
                    <button className="twisty" onClick={() => setOpen((o) => ({ ...o, [chapter.id]: !isOpen }))}>{isOpen ? '▾' : '▸'}</button>
                    <Link to={`/p/${pid}/capitulos/${chapter.id}`}>{chapter.title || 'Sin título'}</Link>
                  </div>
                  {isOpen && (
                    <div className="binder-scenes">
                      {sc.map((s) => (
                        <NavLink key={s.id} to={`/p/${pid}/escena/${s.id}`} className={({ isActive }) => 'binder-sc' + (isActive ? ' active' : '')}>
                          <i className="dot" style={{ background: STATUS[s.status].color }} />{s.title || 'Sin título'}
                        </NavLink>
                      ))}
                      <button className="binder-add" onClick={async () => { const s = await addScene(pid!, chapter.id); nav(`/p/${pid}/escena/${s.id}`); }}>＋ escena</button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {L('/manuscrito', 'Manuscrito completo', '📖')}
          <div className="nav-group">Seguimiento</div>
          {L('/linea-temporal', 'Línea temporal', '⟿')}
          {L('/analisis', 'Análisis', '▤')}
          {L('/objetivos', 'Objetivos y estadísticas', '◎')}
          <div className="nav-group">Material</div>
          {L('/investigacion', 'Investigación y notas', '🗂')}
          <div className="nav-group">Herramientas</div>
          {L('/buscar', 'Buscar y reemplazar', '⌕')}
          <button className="nav-item" onClick={() => setSprint(true)}><span className="nav-ico">⏱</span>Sprint de escritura</button>
          <button className="nav-item" onClick={() => setNames(true)}><span className="nav-ico">✎</span>Generador de nombres</button>
          {L('/versiones', 'Versiones', '⎇')}
          {L('/exportar', 'Exportar', '⇪')}
          {L('/ajustes', 'Ajustes del proyecto', '⚙')}
          {L('/papelera', 'Papelera', '🗑')}
          <button className="nav-item" onClick={() => setPrefs(true)}><span className="nav-ico">◐</span>Preferencias</button>
        </nav>
      </aside>
      {!collapsed && <div className="side-scrim" onClick={() => setCollapsed(true)} />}
      <main className="main">
        {collapsed && <button className="side-open" onClick={() => setCollapsed(false)} title="Mostrar panel">☰</button>}
        <ErrorBoundary resetKey={loc.pathname}><Outlet /></ErrorBoundary>
      </main>
      {prefs && <AppSettingsModal onClose={() => setPrefs(false)} />}
      {names && <NameGenerator onClose={() => setNames(false)} />}
      {account && <AccountModal onClose={() => setAccount(false)} />}
      {sprint && <SprintStartModal pid={pid!} onClose={() => setSprint(false)} />}
      <SprintWidget pid={pid!} />
    </div>
  );
}
