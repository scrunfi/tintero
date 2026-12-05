import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCharacters, usePid, useScenes } from '../hooks';
import { addCharacter, reorder } from '../lib/data';
import { generateName } from '../lib/names';
import { Empty, PromptModal, useDragList } from '../components/ui';
import type { Character, Scene } from '../db';
import ReadingView, { characterItem, useCharacterSections } from '../components/ReadingView';
import { useViewMode, ViewToggle } from './Elements';

export default function Characters() {
  const pid = usePid();
  const chars = useCharacters(pid);
  const scenes = useScenes(pid);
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
          <Section kind="main" title="Personajes principales" chars={chars} scenes={scenes} match={match} onAdd={() => setAdding('main')} />
          <Section kind="secondary" title="Personajes secundarios" chars={chars} scenes={scenes} match={match} onAdd={() => setAdding('secondary')} />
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

function Section({ kind, title, chars, scenes, match, onAdd }: { kind: 'main' | 'secondary'; title: string; chars: Character[]; scenes: Scene[]; match: (c: Character) => boolean; onAdd: () => void }) {
    const list = chars.filter((c) => c.kind === kind);
    const drag = useDragList(list.map((c) => c.id), (ids) => reorder('characters', ids));
    return (
      <section>
        <div className="row"><h2 className="grow">{title}</h2><button className="btn" onClick={onAdd}>＋ Añadir</button></div>
        {list.length === 0 ? <Empty>No hay {title.toLowerCase()}.</Empty> : (
          <div className="card-grid">
            {list.filter(match).map((c) => {
              const n = scenes.filter((s) => s.characterIds.includes(c.id) || s.povId === c.id).length;
              return (
                <Link key={c.id} to={c.id} className="el-card" {...drag(c.id)}>
                  {c.images[0] ? <img src={c.images[0].data} alt="" /> : <div className="avatar" style={{ background: c.color || undefined }}>{c.name.slice(0, 1).toUpperCase()}</div>}
                  <div>
                    <strong>{c.name}</strong>
                    {c.role && <div className="small muted">{c.role}</div>}
                    <div className="small muted">{n} escena{n === 1 ? '' : 's'}{c.group ? ` · ${c.group}` : ''}</div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    );
  }
