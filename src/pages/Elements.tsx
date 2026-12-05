import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { usePid, usePlaces, useScenes, useThings } from '../hooks';
import { addElement, reorder } from '../lib/data';
import { stripHtml } from '../lib/util';
import { Empty, PromptModal, useDragList } from '../components/ui';
import ReadingView, { elementItem } from '../components/ReadingView';

export type ViewMode = 'tarjetas' | 'lectura';

/** Modo de vista (tarjetas o lectura) recordado por página. */
export function useViewMode(key: string) {
  const [mode, setMode] = useState<ViewMode>(() => (localStorage.getItem('tintero.view.' + key) as ViewMode) || 'tarjetas');
  const set = (m: ViewMode) => { setMode(m); try { localStorage.setItem('tintero.view.' + key, m); } catch { /* */ } };
  return [mode, set] as const;
}

export function ViewToggle({ mode, setMode }: { mode: ViewMode; setMode: (m: ViewMode) => void }) {
  return (
    <div className="seg" title="Tarjetas o un único documento para leer">
      <button className={mode === 'tarjetas' ? 'on' : ''} onClick={() => setMode('tarjetas')}>▦ Tarjetas</button>
      <button className={mode === 'lectura' ? 'on' : ''} onClick={() => setMode('lectura')}>☰ Lectura</button>
    </div>
  );
}

export default function Elements({ kind }: { kind: 'places' | 'things' }) {
  const pid = usePid();
  const places = usePlaces(pid);
  const things = useThings(pid);
  const scenes = useScenes(pid);
  const nav = useNavigate();
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState('');
  const [mode, setMode] = useViewMode(kind);
  const list: any[] = kind === 'places' ? places : things;
  const field = kind === 'places' ? 'locationIds' : 'objectIds';
  const drag = useDragList(list.map((x) => x.id), (ids) => reorder(kind, ids));
  const title = kind === 'places' ? 'Lugares' : 'Objetos';
  const shown = list.filter((x) => !filter || (x.name + ' ' + (x.city || '') + ' ' + (x.nation || '') + ' ' + x.group).toLowerCase().includes(filter.toLowerCase()));
  const groups = [...new Set(shown.map((x) => x.group || ''))].sort((a, b) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b)));

  return (
    <div className="page scroll-y">
      <div className="page-inner">
        <div className="row wrap">
          <h1 className="grow">{title}</h1>
          <input className="search" placeholder="Filtrar…" value={filter} onChange={(e) => setFilter(e.target.value)} />
          <ViewToggle mode={mode} setMode={setMode} />
          <button className="btn primary" onClick={() => setAdding(true)}>＋ Nuevo {kind === 'places' ? 'lugar' : 'objeto'}</button>
        </div>
        <p className="hint">{kind === 'places' ? 'Los escenarios donde transcurre la historia: países, ciudades, casas, habitaciones…' : 'Objetos relevantes para la trama: un arma, una carta, una joya, un mapa…'}</p>
        {list.length === 0 && <Empty>No hay {title.toLowerCase()} todavía.</Empty>}
        {mode === 'lectura' && <ReadingView base={`/p/${pid}/${kind === 'places' ? 'lugares' : 'objetos'}`} items={groups.flatMap((g) => shown.filter((x) => (x.group || '') === g)).map(elementItem)} />}
        {mode === 'tarjetas' && groups.map((g) => (
          <section key={g}>
            {groups.length > 1 && <h3>{g || 'Sin grupo'}</h3>}
            <div className="card-grid">
              {shown.filter((x) => (x.group || '') === g).map((x) => {
                const n = scenes.filter((s) => (s as any)[field].includes(x.id)).length;
                return (
                  <Link key={x.id} to={x.id} className="el-card" {...drag(x.id)}>
                    {x.images[0] ? <img src={x.images[0].data} alt="" /> : <div className="avatar sq">{kind === 'places' ? '⚑' : '◆'}</div>}
                    <div>
                      <strong>{x.name}</strong>
                      {kind === 'places' && <div className="small muted">{[x.city, x.region, x.nation].filter(Boolean).join(', ')}</div>}
                      <div className="small muted clamp2">{stripHtml(x.description).slice(0, 120)}</div>
                      <div className="small muted">{n} escena{n === 1 ? '' : 's'}</div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </div>
      {adding && <PromptModal title={`Nuevo ${kind === 'places' ? 'lugar' : 'objeto'}`} label="Nombre" onClose={() => setAdding(false)} onSubmit={async (name) => { const id = await addElement(kind, pid, name); nav(id); }} />}
    </div>
  );
}
