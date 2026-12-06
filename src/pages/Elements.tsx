import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCharacters, useGallery, usePid, usePlaces, useThings } from '../hooks';
import { stripHtml } from '../lib/util';
import { addElement, reorder } from '../lib/data';
import { Empty, PromptModal, useDragList } from '../components/ui';
import ReadingView, { elementItem } from '../components/ReadingView';
import EntityCard, { sceneItems, Stat, useOrderedScenes } from '../components/EntityCard';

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

export type ElementKind = 'places' | 'things' | 'gallery';

const TEXT: Record<ElementKind, { title: string; one: string; route: string; hint: string }> = {
  places: { title: 'Lugares', one: 'Nuevo lugar', route: 'lugares', hint: 'Los escenarios donde transcurre la historia: países, ciudades, casas, habitaciones…' },
  things: { title: 'Objetos', one: 'Nuevo objeto', route: 'objetos', hint: 'Objetos relevantes para la trama: un arma, una carta, una joya, un mapa…' },
  gallery: { title: 'Galería', one: 'Nueva ficha', route: 'galeria', hint: 'Imágenes que no son de un personaje, lugar u objeto: mapas, ambientación, época, inspiración, portadas… Cada ficha tiene un título, una o varias imágenes y una descripción.' },
};

export default function Elements({ kind }: { kind: ElementKind }) {
  const pid = usePid();
  const places = usePlaces(pid);
  const things = useThings(pid);
  const gallery = useGallery(pid);
  const scenes = useOrderedScenes(pid);
  const chars = useCharacters(pid);
  const nav = useNavigate();
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState('');
  const [mode, setMode] = useViewMode(kind);
  const list: any[] = kind === 'places' ? places : kind === 'things' ? things : gallery;
  const field = kind === 'places' ? 'locationIds' : 'objectIds';
  const drag = useDragList(list.map((x) => x.id), (ids) => reorder(kind, ids));
  const { title, one, route, hint } = TEXT[kind];
  const shown = list.filter((x) => !filter || (x.name + ' ' + (x.city || '') + ' ' + (x.nation || '') + ' ' + x.group).toLowerCase().includes(filter.toLowerCase()));
  const groups = [...new Set(shown.map((x) => x.group || ''))].sort((a, b) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b)));

  return (
    <div className="page scroll-y">
      <div className="page-inner">
        <div className="row wrap">
          <h1 className="grow">{title}</h1>
          <input className="search" placeholder="Filtrar…" value={filter} onChange={(e) => setFilter(e.target.value)} />
          <ViewToggle mode={mode} setMode={setMode} />
          <button className="btn primary" onClick={() => setAdding(true)}>＋ {one}</button>
        </div>
        <p className="hint">{hint}</p>
        {list.length === 0 && <Empty>{kind === 'gallery' ? 'La galería está vacía todavía.' : `No hay ${title.toLowerCase()} todavía.`}</Empty>}
        {mode === 'lectura' && <ReadingView base={`/p/${pid}/${route}`} items={groups.flatMap((g) => shown.filter((x) => (x.group || '') === g)).map((x) => elementItem(x, kind === 'gallery'))} />}
        {mode === 'tarjetas' && groups.map((g) => (
          <section key={g}>
            {groups.length > 1 && <h3>{g || 'Sin grupo'}</h3>}
            {kind === 'gallery' ? (
              <div className="gal-cards">
                {shown.filter((x) => (x.group || '') === g).map((x) => (
                  <Link key={x.id} to={x.id} className="gal-card" {...drag(x.id)}>
                    <div className="gal-cover">
                      {x.images[0] ? <img src={x.images[0].data} alt="" /> : <span className="gal-empty">🖼<br /><span className="small">Sin imágenes</span></span>}
                      {x.images.length > 1 && <span className="gal-count" title={`${x.images.length} imágenes`}>▣ {x.images.length}</span>}
                    </div>
                    <div className="gal-body">
                      <strong className="clamp1">{x.name || 'Sin título'}</strong>
                      {stripHtml(x.description) && <div className="small muted clamp2">{stripHtml(x.description)}</div>}
                    </div>
                  </Link>
                ))}
              </div>
            ) : <div className="ch-cards">
              {shown.filter((x) => (x.group || '') === g).map((x) => {
                const sc = scenes.filter((s) => (s as any)[field].includes(x.id));
                const it = sceneItems(sc);
                const cIds = new Set(sc.flatMap((s) => [...s.characterIds, ...(s.povId ? [s.povId] : [])]));
                const ch = chars.filter((c) => cIds.has(c.id));
                const other = kind === 'places' ? things : places;
                const oIds = new Set(sc.flatMap((s) => kind === 'places' ? s.objectIds : s.locationIds));
                const ot = other.filter((o) => oIds.has(o.id));
                const where = kind === 'places' ? [x.city, x.region, x.nation].filter(Boolean).join(', ') : '';
                return (
                  <EntityCard key={x.id} to={x.id} drag={drag(x.id)}
                    kicker={kind === 'places' ? 'Lugar' : 'Objeto'}
                    image={x.images[0]} icon={kind === 'places' ? '📍' : '🗝️'}
                    status={x.status} title={x.name}
                    subtitle={kind === 'places' ? (where ? '🌍 ' + where : '') : ''}
                    summary={x.description}
                    chips={x.group ? [{ label: x.group, title: 'Grupo: ' + x.group }] : []}
                    stats={<>
                      <Stat icon="🗋" n={sc.length} title="Escenas" items={it.scenes} />
                      <Stat icon="🔖" n={it.chapters.length} title="Capítulos" items={it.chapters} />
                      <Stat icon="👤" n={ch.length} title="Personajes" items={ch.map((c) => c.name)} />
                      {kind === 'places'
                        ? <Stat icon="🗝️" n={ot.length} title="Objetos" items={ot.map((o) => o.name)} />
                        : <Stat icon="📍" n={ot.length} title="Lugares" items={ot.map((o) => o.name)} />}
                    </>} />
                );
              })}
            </div>}
          </section>
        ))}
      </div>
      {adding && <PromptModal title={one} label={kind === 'gallery' ? 'Título' : 'Nombre'} onClose={() => setAdding(false)} onSubmit={async (name) => { const id = await addElement(kind, pid, name); nav(id); }} />}
    </div>
  );
}
