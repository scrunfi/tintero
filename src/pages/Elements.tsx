import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { usePid, usePlaces, useScenes, useThings } from '../hooks';
import { addElement, reorder } from '../lib/data';
import { stripHtml } from '../lib/util';
import { Empty, PromptModal, useDragList } from '../components/ui';

export default function Elements({ kind }: { kind: 'places' | 'things' }) {
  const pid = usePid();
  const places = usePlaces(pid);
  const things = useThings(pid);
  const scenes = useScenes(pid);
  const nav = useNavigate();
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState('');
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
          <button className="btn primary" onClick={() => setAdding(true)}>＋ Nuevo {kind === 'places' ? 'lugar' : 'objeto'}</button>
        </div>
        <p className="hint">{kind === 'places' ? 'Los escenarios donde transcurre la historia: países, ciudades, casas, habitaciones…' : 'Objetos relevantes para la trama: un arma, una carta, una joya, un mapa…'}</p>
        {list.length === 0 && <Empty>No hay {title.toLowerCase()} todavía.</Empty>}
        {groups.map((g) => (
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
