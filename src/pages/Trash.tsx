import { useLiveQuery } from 'dexie-react-hooks';
import { db, type TrashEntry } from '../db';
import { usePid } from '../hooks';
import { fmtDate, fmtNum, wordsOfHtml } from '../lib/util';
import { TRASH_DAYS, TRASH_KINDS, daysLeft, emptyProjectTrash, purgeEntry, restoreEntry } from '../lib/trash';
import { Empty } from '../components/ui';

function detail(e: TrashEntry) {
  const scenes = e.rows.scenes ?? [];
  if (e.kind === 'chapter') {
    const w = scenes.reduce((a, s) => a + (s.words || 0), 0);
    return `${scenes.length} escena${scenes.length === 1 ? '' : 's'} · ${fmtNum(w)} palabras`;
  }
  if (e.kind === 'scene') return `${fmtNum(scenes[0]?.words ?? wordsOfHtml(scenes[0]?.content ?? ''))} palabras`;
  if (e.kind === 'research' && e.rows.research.length > 1) return `${e.rows.research.length} elementos`;
  return '';
}

export default function Trash() {
  const pid = usePid();
  const items = useLiveQuery(() => db.trash.where('projectId').equals(pid).reverse().sortBy('deletedAt'), [pid]) ?? [];

  const restore = async (e: TrashEntry) => {
    try { await restoreEntry(e); } catch (err: any) { alert(err.message); }
  };

  return (
    <div className="page scroll-y">
      <div className="page-inner">
        <div className="row">
          <h1 className="grow">Papelera</h1>
          {items.length > 0 && <button className="btn danger" onClick={() => confirm(`¿Borrar definitivamente los ${items.length} elementos de la papelera? No se podrá deshacer.`) && emptyProjectTrash(pid)}>Vaciar papelera</button>}
        </div>
        <p className="hint">Lo que eliminas se guarda aquí durante {TRASH_DAYS} días; después se borra para siempre. Al restaurar un personaje, lugar, objeto o hilo, vuelve también a las escenas en las que aparecía.</p>
        {items.length === 0 ? <Empty>La papelera está vacía.</Empty> : (
          <div className="list">
            {items.map((e) => (
              <div key={e.id} className="list-row trash-row">
                <span className="trash-kind">{TRASH_KINDS[e.kind]}</span>
                <div className="grow">
                  <strong>{e.title}</strong>
                  <div className="small muted">Eliminado {fmtDate(e.deletedAt)} · se borrará en {daysLeft(e.deletedAt)} días{detail(e) ? ` · ${detail(e)}` : ''}</div>
                </div>
                <button className="btn small primary" onClick={() => restore(e)}>Restaurar</button>
                <button className="btn small danger" title="Borrar para siempre" onClick={() => confirm(`¿Borrar «${e.title}» definitivamente?`) && purgeEntry(e.id)}>Borrar</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
