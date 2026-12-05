import { useEffect, useMemo, useState } from 'react';
import { ReactFlow, Background, Controls, MiniMap, MarkerType, useNodesState, type Connection, type Edge, type Node, Handle, Position, type NodeProps } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Relation } from '../db';
import { useCharacters, usePid, useProject } from '../hooks';
import { PALETTE } from '../lib/constants';
import { uid } from '../lib/util';
import { trashRelation } from '../lib/trash';
import { ColorPicker, Modal } from '../components/ui';
import { useSettings } from '../settings';

function CharNode({ data }: NodeProps) {
  const d = data as { label: string; color: string; img?: string; main: boolean };
  return (
    <div className={'rel-node' + (d.main ? ' main' : '')} style={{ borderColor: d.color || undefined }}>
      <Handle type="target" position={Position.Top} />
      {d.img ? <img src={d.img} alt="" /> : <div className="avatar" style={{ background: d.color || undefined }}>{d.label.slice(0, 1).toUpperCase()}</div>}
      <span>{d.label}</span>
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}
const nodeTypes = { char: CharNode };

export default function Relations() {
  const pid = usePid();
  const p = useProject(pid);
  const chars = useCharacters(pid);
  const rels = useLiveQuery(() => db.relations.where('projectId').equals(pid).toArray(), [pid]) ?? [];
  const [showSecondary, setShowSecondary] = useState(true);
  const [edit, setEdit] = useState<Relation | null>(null);
  const { s } = useSettings();
  const dark = s.theme === 'oscuro' || s.theme === 'noche' || s.theme === 'grafito';

  const visible = chars.filter((c) => showSecondary || c.kind === 'main');
  const layout = p?.relationLayout || {};
  const initial: Node[] = useMemo(() => visible.map((c, i) => {
    const a = (i / Math.max(1, visible.length)) * Math.PI * 2;
    return {
      id: c.id, type: 'char',
      position: layout[c.id] ?? { x: 400 + Math.cos(a) * 300, y: 300 + Math.sin(a) * 240 },
      data: { label: c.name, color: c.color, img: c.images[0]?.data, main: c.kind === 'main' },
    };
  }), [JSON.stringify(visible.map((c) => [c.id, c.name, c.color, c.kind, c.images[0]?.id])), p?.id]);
  const [nodes, setNodes, onNodesChange] = useNodesState(initial);
  useEffect(() => setNodes(initial), [initial]);

  const ids = new Set(visible.map((c) => c.id));
  const edges: Edge[] = rels.filter((r) => ids.has(r.source) && ids.has(r.target)).map((r) => ({
    id: r.id, source: r.source, target: r.target, label: r.label,
    style: { stroke: r.color || '#888', strokeWidth: 2, strokeDasharray: r.style === 'dashed' ? '6 4' : undefined },
    labelStyle: { fill: dark ? '#eee' : '#222', fontWeight: 500 },
    labelBgStyle: { fill: dark ? '#2a2a2a' : '#fff' },
    markerEnd: r.directed ? { type: MarkerType.ArrowClosed, color: r.color || '#888' } : undefined,
  }));

  const onConnect = async (c: Connection) => {
    if (!c.source || !c.target || c.source === c.target) return;
    const r: Relation = { id: uid(), projectId: pid, source: c.source, target: c.target, label: '', color: PALETTE[5], style: 'solid', directed: false };
    await db.relations.add(r);
    setEdit(r);
  };

  if (!p) return null;
  return (
    <div className="page full">
      <div className="page-bar">
        <h1 className="grow">Relaciones</h1>
        <label className="check"><input type="checkbox" checked={showSecondary} onChange={(e) => setShowSecondary(e.target.checked)} /> Mostrar secundarios</label>
        <button className="btn" onClick={() => { db.projects.update(pid, { relationLayout: {} }); }}>Reorganizar</button>
      </div>
      <p className="hint pad">Arrastra desde el punto inferior de un personaje hasta otro para crear una relación. Haz clic en una línea para editarla.</p>
      <div className="flow" style={{ colorScheme: dark ? 'dark' : 'light' }}>
        {chars.length === 0 ? <div className="empty">Crea personajes para dibujar sus relaciones.</div> : (
          <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} onNodesChange={onNodesChange} onConnect={onConnect} fitView colorMode={dark ? 'dark' : 'light'}
            onNodeDragStop={(_, n) => db.projects.update(pid, { [`relationLayout.${n.id}`]: n.position } as any)}
            onEdgeClick={(_, e) => setEdit(rels.find((r) => r.id === e.id) ?? null)}>
            <Background />
            <Controls />
            <MiniMap pannable zoomable />
          </ReactFlow>
        )}
      </div>
      {edit && <EditRelation r={edit} names={Object.fromEntries(chars.map((c) => [c.id, c.name]))} onClose={() => setEdit(null)} />}
    </div>
  );
}

function EditRelation({ r, names, onClose }: { r: Relation; names: Record<string, string>; onClose: () => void }) {
  const [v, setV] = useState(r);
  const save = async () => { await db.relations.put(v); onClose(); };
  return (
    <Modal title={`${names[r.source]} — ${names[r.target]}`} onClose={save}
      footer={<><button className="btn danger" onClick={async () => { await trashRelation(r.id); onClose(); }}>Eliminar relación</button><span className="grow" /><button className="btn primary" onClick={save}>Guardar</button></>}>
      <label className="field"><span>Tipo de relación</span>
        <input autoFocus list="rel-sugs" value={v.label} placeholder="Hermanos, amantes, rivales, jefe de…" onChange={(e) => setV({ ...v, label: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && save()} />
        <datalist id="rel-sugs">{['Padre/madre de', 'Hijo/a de', 'Hermanos', 'Pareja', 'Amantes', 'Ex pareja', 'Amigos', 'Mejores amigos', 'Rivales', 'Enemigos', 'Jefe de', 'Compañeros', 'Mentor de', 'Vecinos', 'Admira a', 'Odia a', 'Está enamorado/a de', 'Le debe algo a', 'Traicionó a'].map((x) => <option key={x} value={x} />)}</datalist>
      </label>
      <div className="field"><span>Color</span><ColorPicker value={v.color} palette={PALETTE} onChange={(color) => setV({ ...v, color })} /></div>
      <div className="row">
        <label className="check"><input type="checkbox" checked={v.style === 'dashed'} onChange={(e) => setV({ ...v, style: e.target.checked ? 'dashed' : 'solid' })} /> Línea discontinua (relación oculta o secreta)</label>
      </div>
      <label className="check"><input type="checkbox" checked={v.directed} onChange={(e) => setV({ ...v, directed: e.target.checked })} /> Con dirección (de {names[r.source]} hacia {names[r.target]})</label>
    </Modal>
  );
}
