import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCharacters, usePid, usePlaces } from '../hooks';
import { addCharacter, reorder } from '../lib/data';
import { generateName } from '../lib/names';
import { Empty, PromptModal, useDragList } from '../components/ui';
import type { Character, Place } from '../db';
import EntityCard, { sceneItems, Stat, useOrderedScenes, type OrderedScene } from '../components/EntityCard';
import ReadingView, { characterItem, useCharacterSections } from '../components/ReadingView';
import { useViewMode, ViewToggle } from './Elements';

export default function Characters() {
  const pid = usePid();
  const chars = useCharacters(pid);
  const scenes = useOrderedScenes(pid);
  const places = usePlaces(pid);
  const nav = useNavigate();
  const [adding, setAdding] = useState<null | 'main' | 'secondary'>(null);
  const [filter, setFilter] = useState('');
  const [group, setGroup] = useState('');
  const [mode, setMode] = useViewMode('personajes');
  const { sections, custom } = useCharacterSections(pid);
  const groups = [...new Set(chars.map((c) => c.group).filter(Boolean))];
  const match = (c: Character) => (!filter || (c.name + ' ' + c.aka + ' ' + c.role).toLowerCase().includes(filter.toLowerCase())) && (!group || c.group === group);

  return (
    <div className="page scroll-y">
      <div className="page-inner">
        <div className="row wrap"><h1 className="grow">Personajes</h1>
          <input className="search" placeholder="Filtrar…" value={filter} onChange={(e) => setFilter(e.target.value)} />
          {groups.length > 0 && <select value={group} onChange={(e) => setGroup(e.target.value)}><option value="">Todos los grupos</option>{groups.map((g) => <option key={g}>{g}</option>)}</select>}
          <ViewToggle mode={mode} setMode={setMode} />
        </div>
        <p className="hint">Los personajes principales tienen una ficha completa en forma de entrevista; los secundarios, una descripción libre.</p>
        {mode === 'lectura' ? (
          <ReadingView base={`/p/${pid}/personajes`} items={[...chars.filter((c) => c.kind === 'main'), ...chars.filter((c) => c.kind === 'secondary')].filter(match).map((c) => characterItem(c, sections, custom))} empty="No hay personajes." />
        ) : <>
          <Section kind="main" title="Personajes principales" chars={chars} scenes={scenes} places={places} match={match} onAdd={() => setAdding('main')} />
          <Section kind="secondary" title="Personajes secundarios" chars={chars} scenes={scenes} places={places} match={match} onAdd={() => setAdding('secondary')} />
        </>}
      </div>
      {adding && (
        <PromptModal title={adding === 'main' ? 'Nuevo personaje principal' : 'Nuevo personaje secundario'} label="Nombre" onClose={() => setAdding(null)}
          extra={<button className="link small" onClick={(e) => { const inp = (e.currentTarget.closest('.modal')!.querySelector('input') as HTMLInputElement); const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!; setter.call(inp, generateName()); inp.dispatchEvent(new Event('input', { bubbles: true })); }}>🎲 Sugerir un nombre</button>}
          onSubmit={async (name) => { const c = await addCharacter(pid, adding, name); nav(c.id); }} />
      )}
    </div>
  );
}

function Section({ kind, title, chars, scenes, places, match, onAdd }: { kind: 'main' | 'secondary'; title: string; chars: Character[]; scenes: OrderedScene[]; places: Place[]; match: (c: Character) => boolean; onAdd: () => void }) {
  const list = chars.filter((c) => c.kind === kind);
  const drag = useDragList(list.map((c) => c.id), (ids) => reorder('characters', ids));
  return (
    <section>
      <div className="row"><h2 className="grow">{title}</h2><button className="btn" onClick={onAdd}>＋ Añadir</button></div>
      {list.length === 0 ? <Empty>No hay {title.toLowerCase()}.</Empty> : (
        <div className="ch-cards">
          {list.filter(match).map((c) => {
            const sc = scenes.filter((s) => s.characterIds.includes(c.id) || s.povId === c.id);
            const pov = sc.filter((s) => s.povId === c.id);
            const pIds = new Set(sc.flatMap((s) => s.locationIds));
            const pl = places.filter((p) => pIds.has(p.id));
            const it = sceneItems(sc);
            return (
              <EntityCard key={c.id} to={c.id} drag={drag(c.id)}
                kicker={kind === 'main' ? 'Personaje principal' : 'Personaje secundario'}
                image={c.images[0]} icon={c.name.slice(0, 1).toUpperCase() || '👤'} iconColor={c.images[0] ? undefined : c.color || 'var(--accent)'}
                status={c.status} title={c.name}
                subtitle={[c.role, c.aka && `«${c.aka}»`].filter(Boolean).join(' · ')}
                summary={c.summary || c.description}
                chips={[...(c.group ? [{ label: c.group, color: c.color || 'var(--accent)', title: 'Grupo: ' + c.group }] : []), ...(c.stages?.length ? [{ label: `⏳ ${c.stages.length + 1} etapas`, title: 'Etapas: ' + [c.baseStageName || 'Inicial', ...c.stages.map((x) => x.name)].join(' → ') }] : [])]}
                stats={<>
                  <Stat icon="🗋" n={sc.length} title="Escenas" items={it.scenes} />
                  <Stat icon="🔖" n={it.chapters.length} title="Capítulos" items={it.chapters} />
                  <Stat icon="👁" n={pov.length} title="Punto de vista" items={sceneItems(pov).scenes} />
                  <Stat icon="📍" n={pl.length} title="Lugares" items={pl.map((p) => p.name)} />
                </>} />
            );
          })}
        </div>
      )}
    </section>
  );
}
