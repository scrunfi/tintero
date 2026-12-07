import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type ImageItem, type SceneStatus } from '../db';
import { PALETTE, STATUS } from '../lib/constants';
import { trashEvent } from '../lib/trash';
import { resizeImage, uid } from '../lib/util';
import { ImageViewer } from './ui';

/** Piezas comunes de las fichas (personajes, lugares, objetos) al estilo bibisco 6. */

const STATUS_ORDER: SceneStatus[] = ['todo', 'progress', 'done'];
export const fmtDate = (t: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t); return m ? `${m[3]}/${m[2]}/${m[1]}` : t; };

export function StatusButton({ value, onChange, what = 'ficha' }: { value?: SceneStatus; onChange: (s: SceneStatus) => void; what?: string }) {
  const st = value || 'todo';
  return (
    <button className="cp-status" title={`Estado de la ${what}: ${STATUS[st].name} (clic para cambiar)`} onClick={() => onChange(STATUS_ORDER[(STATUS_ORDER.indexOf(st) + 1) % 3])}>
      <i className="dot" style={{ background: STATUS[st].color }} />
    </button>
  );
}

export function SheetMenu({ items }: { items: { label: string; onClick: () => void; danger?: boolean }[] }) {
  const ref = useRef<HTMLDetailsElement>(null);
  return (
    <details className="cp-menu" ref={ref}>
      <summary className="icon-btn" title="Más acciones">⋯</summary>
      <div className="cp-menu-pop">
        {items.map((it) => <button key={it.label} className={it.danger ? 'danger' : ''} onClick={() => { ref.current?.removeAttribute('open'); it.onClick(); }}>{it.label}</button>)}
      </div>
    </details>
  );
}

export function ViewToggle({ mode, onChange }: { mode: 'cards' | 'reading'; onChange: (m: 'cards' | 'reading') => void }) {
  return (
    <div className="seg">
      <button className={mode === 'cards' ? 'on' : ''} onClick={() => onChange('cards')}>▦ Fichas</button>
      <button className={mode === 'reading' ? 'on' : ''} onClick={() => onChange('reading')}>▤ Lectura</button>
    </div>
  );
}

export function useSheetMode(): ['cards' | 'reading', (m: 'cards' | 'reading') => void] {
  const [mode, setMode] = useState<'cards' | 'reading'>(() => (localStorage.getItem('tintero.charMode') as 'cards' | 'reading') || 'cards');
  return [mode, (m) => { setMode(m); localStorage.setItem('tintero.charMode', m); }];
}

/** Imagen de perfil: la primera de la galería. Un clic la abre en grande; si no hay, permite añadirla. */
export function ProfileImage({ images, onChange, label = 'Imagen de perfil' }: { images: ImageItem[]; onChange: (imgs: ImageItem[]) => void; label?: string }) {
  const picker = useRef<HTMLInputElement>(null);
  const [viewing, setViewing] = useState(false);
  const profile = images[0];
  const add = async (f?: File) => {
    if (!f) return;
    onChange([{ id: uid(), name: f.name, data: await resizeImage(f), caption: '' }, ...images]);
  };
  return (
    <>
      {viewing && <ImageViewer images={images} onClose={() => setViewing(false)} />}
      <figure className="cp-profile" onClick={() => (profile ? setViewing(true) : picker.current?.click())} title={profile ? 'Ver en grande' : 'Añadir ' + label.toLowerCase()}>
        {profile ? <img src={profile.data} alt="" /> : <div className="cp-profile-empty">＋<br /><span className="small">Añadir imagen</span></div>}
        <figcaption>{label}</figcaption>
      </figure>
      <input ref={picker} type="file" accept="image/*" hidden onChange={(e) => { add(e.target.files?.[0]); e.target.value = ''; }} />
    </>
  );
}

/** Acontecimientos ligados a una ficha; también aparecen en la línea temporal. */
export function EventsBox({ pid, field, id, color }: { pid: string; field: 'characterIds' | 'elementIds'; id: string; color?: string }) {
  const events = useLiveQuery(() => db.events.where('projectId').equals(pid).toArray(), [pid]) ?? [];
  const [ne, setNe] = useState<{ time: string; title: string } | null>(null);
  const mine = events.filter((e) => e[field]?.includes(id)).sort((a, b) => a.time.localeCompare(b.time));
  const save = async () => {
    if (!ne?.title.trim() || !ne.time) return alert('Indica una fecha y qué ocurre.');
    await db.events.put({ id: uid(), projectId: pid, title: ne.title.trim(), description: '', time: ne.time, color: color || PALETTE[6], [field]: [id] });
    setNe(null);
  };
  return (
    <div className="cp-box">
      <div className="cp-box-head"><span className="grow">Acontecimientos</span><span className="badge">{mine.length}</span><button className="icon-btn" title="Añadir acontecimiento" onClick={() => setNe({ time: '', title: '' })}>＋</button></div>
      <div className="cp-events">
        {mine.map((e) => (
          <div key={e.id} className="cp-ev" style={{ borderLeftColor: e.color }}>
            <div className="small muted">{fmtDate(e.time)}</div>
            <div>{e.title}</div>
            <button className="icon-btn" title="Quitar" onClick={() => confirm('¿Eliminar este acontecimiento?') && trashEvent(e.id)}>×</button>
          </div>
        ))}
        {!mine.length && !ne && <p className="small muted">Fechas importantes de su historia. Aparecerán también en la línea temporal.</p>}
        {ne && (
          <div className="cp-ev-new">
            <input type="date" value={ne.time.slice(0, 10)} onChange={(e) => setNe({ ...ne, time: e.target.value ? e.target.value + 'T00:00' : '' })} />
            <input autoFocus placeholder="¿Qué ocurre?" value={ne.title} onChange={(e) => setNe({ ...ne, title: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') setNe(null); }} />
            <div className="row tight"><span className="grow" /><button className="btn small" onClick={() => setNe(null)}>Cancelar</button><button className="btn small primary" onClick={save}>Añadir</button></div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Sección plegable de la columna principal. */
export function Panel({ icon, title, open, onToggle, right, children, id }: { icon: string; title: string; open: boolean; onToggle: () => void; right?: React.ReactNode; children?: React.ReactNode; id?: string }) {
  return (
    <section id={id} className={'cp-panel' + (open ? ' open' : '')}>
      <button className="cp-panel-head" onClick={onToggle}>
        <span className="cp-ico">{icon}</span>
        <h2 className="grow">{title}</h2>
        {right}
        <span className="cp-chev">{open ? '▴' : '▾'}</span>
      </button>
      {open && <div className="cp-panel-body">{children}</div>}
    </section>
  );
}
