import { useState } from 'react';
import { db } from '../db';
import { usePid, useProject, useScenes, useStrands } from '../hooks';
import { nextOrder, reorder } from '../lib/data';
import { trashStrand } from '../lib/trash';
import { PALETTE } from '../lib/constants';
import { uid } from '../lib/util';
import RichEditor from '../components/RichEditor';
import { ColorPicker, EditableTitle, Empty, PromptModal, useDragList } from '../components/ui';

const TABS = [
  { key: 'premise', title: 'Premisa', hint: 'La idea central de la historia en pocas frases: quién quiere qué, qué se lo impide y qué está en juego.' },
  { key: 'fabula', title: 'Fábula', hint: 'Los acontecimientos de la historia en orden cronológico, de principio a fin, tal como sucedieron.' },
  { key: 'setting', title: 'Ambientación', hint: 'Época, lugar geográfico y contexto social, político y cultural en el que transcurre la historia.' },
  { key: 'worldRules', title: 'Reglas del mundo', hint: 'Cómo funciona el mundo de la historia: sus leyes, la magia o la tecnología, lo que es posible y lo que no, y lo que cuesta romper esas reglas.' },
  { key: 'strands', title: 'Hilos narrativos', hint: 'Las líneas argumentales (trama principal, subtramas) que se entrelazan a lo largo de la novela.' },
  { key: 'notes', title: 'Notas generales', hint: 'Todo lo que quieras recordar sobre el proyecto.' },
] as const;

export default function Architecture() {
  const pid = usePid();
  const p = useProject(pid);
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('premise');
  if (!p) return null;
  const t = TABS.find((x) => x.key === tab)!;
  return (
    <div className="page scroll-y">
      <div className="page-inner">
        <h1>Arquitectura</h1>
        <div className="tabs">{TABS.map((x) => <button key={x.key} className={tab === x.key ? 'on' : ''} onClick={() => setTab(x.key)}>{x.title}</button>)}</div>
        <p className="hint">{t.hint}</p>
        {tab === 'strands' ? <Strands pid={pid} /> : (
          <RichEditor key={tab} value={(p as any)[tab] || ''} toolbar="full" className="paper" placeholder={t.hint}
            onSave={(html) => db.projects.update(pid, { [tab]: html, updatedAt: Date.now() } as any)} />
        )}
      </div>
    </div>
  );
}

function Strands({ pid }: { pid: string }) {
  const strands = useStrands(pid);
  const scenes = useScenes(pid);
  const [adding, setAdding] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const drag = useDragList(strands.map((s) => s.id), (ids) => reorder('strands', ids));
  const cur = strands.find((s) => s.id === sel) ?? strands[0];
  return (
    <div className="split">
      <div className="split-list">
        {strands.length === 0 && <Empty>Aún no hay hilos narrativos.</Empty>}
        {strands.map((s) => (
          <div key={s.id} {...drag(s.id)} className={'list-row' + (cur?.id === s.id ? ' active' : '')} onClick={() => setSel(s.id)}>
            <i className="dot" style={{ background: s.color }} /><span className="grow">{s.name}</span>
            <span className="small muted">{scenes.filter((x) => x.strandIds.includes(s.id)).length} esc.</span>
          </div>
        ))}
        <button className="btn" onClick={() => setAdding(true)}>＋ Nuevo hilo</button>
      </div>
      {cur && (
        <div className="split-detail">
          <div className="row">
            <EditableTitle value={cur.name} onSave={(name) => db.strands.update(cur.id, { name })} className="h2 grow" />
            <button className="btn danger" onClick={async () => { if (confirm(`¿Mover el hilo «${cur.name}» a la papelera?`)) { await trashStrand(cur.id); setSel(null); } }}>Eliminar</button>
          </div>
          <ColorPicker value={cur.color} palette={PALETTE} onChange={(color) => db.strands.update(cur.id, { color })} />
          <RichEditor key={cur.id} value={cur.description} toolbar="full" className="paper" placeholder="Describe este hilo narrativo…" onSave={(description) => db.strands.update(cur.id, { description })} />
        </div>
      )}
      {adding && (
        <PromptModal title="Nuevo hilo narrativo" label="Nombre" onClose={() => setAdding(false)} onSubmit={async (name) => {
          const order = await nextOrder('strands', (x) => x.projectId === pid);
          const id = uid();
          await db.strands.add({ id, projectId: pid, name, description: '', color: PALETTE[order % PALETTE.length], order });
          setSel(id);
        }} />
      )}
    </div>
  );
}
