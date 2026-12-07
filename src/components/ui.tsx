import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { ImageItem } from '../db';
import { resizeImage, uid } from '../lib/util';

export function Modal({ title, onClose, children, wide, footer }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean; footer?: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={'modal' + (wide ? ' wide' : '')} role="dialog" aria-label={title}>
        <div className="modal-head"><h3>{title}</h3><button className="icon-btn" onClick={onClose} aria-label="Cerrar">✕</button></div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

/** Diálogo para pedir un texto (sustituye a window.prompt). */
export function PromptModal({ title, label, initial = '', onSubmit, onClose, okText = 'Aceptar', extra }: { title: string; label: string; initial?: string; onSubmit: (v: string) => void; onClose: () => void; okText?: string; extra?: ReactNode }) {
  const [v, setV] = useState(initial);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { ref.current?.focus(); ref.current?.select(); }, []);
  const ok = () => { if (v.trim()) { onSubmit(v.trim()); onClose(); } };
  return (
    <Modal title={title} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={ok}>{okText}</button></>}>
      <label className="field"><span>{label}</span><input ref={ref} value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ok()} /></label>
      {extra}
    </Modal>
  );
}

export function EditableTitle({ value, onSave, className = '', placeholder = 'Sin título' }: { value: string; onSave: (v: string) => void; className?: string; placeholder?: string }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return (
    <input
      className={'title-input ' + className}
      value={v}
      placeholder={placeholder}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v !== value && onSave(v)}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
    />
  );
}

export function TextField({ label, value, onSave, multiline, placeholder, type = 'text' }: { label: string; value: string; onSave: (v: string) => void; multiline?: boolean; placeholder?: string; type?: string }) {
  const [v, setV] = useState(value ?? '');
  useEffect(() => setV(value ?? ''), [value]);
  return (
    <label className="field">
      <span>{label}</span>
      {multiline ? (
        <textarea value={v} placeholder={placeholder} rows={3} onChange={(e) => setV(e.target.value)} onBlur={() => v !== value && onSave(v)} />
      ) : (
        <input type={type} value={v} placeholder={placeholder} onChange={(e) => setV(e.target.value)} onBlur={() => v !== value && onSave(v)} />
      )}
    </label>
  );
}

export interface ChipOption { id: string; label: string; color?: string }

export function ChipSelect({ options, value, onChange, placeholder = 'Añadir…', single }: { options: ChipOption[]; value: string[]; onChange: (v: string[]) => void; placeholder?: string; single?: boolean }) {
  const selected = value.map((id) => options.find((o) => o.id === id)).filter(Boolean) as ChipOption[];
  const rest = options.filter((o) => !value.includes(o.id));
  return (
    <div className="chips">
      {selected.map((o) => (
        <span key={o.id} className="chip" style={o.color ? { borderColor: o.color } : undefined}>
          {o.color && <i className="dot" style={{ background: o.color }} />}{o.label}
          <button onClick={() => onChange(value.filter((x) => x !== o.id))} aria-label={`Quitar ${o.label}`}>×</button>
        </span>
      ))}
      {rest.length > 0 && (!single || value.length === 0) && (
        <select className="chip-add" value="" onChange={(e) => e.target.value && onChange(single ? [e.target.value] : [...value, e.target.value])}>
          <option value="">{placeholder}</option>
          {rest.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
      )}
      {options.length === 0 && <span className="muted small">No hay elementos todavía.</span>}
    </div>
  );
}

/** Galería de imágenes: cuadrícula con subtítulos; la primera es la imagen de perfil; clic para verla a tamaño completo. */
export function ImageGallery({ images, onChange, readOnly, coverLabel = 'Imagen de perfil' }: { images: ImageItem[]; onChange: (imgs: ImageItem[]) => void; readOnly?: boolean; coverLabel?: string }) {
  const [view, setView] = useState<number | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const add = async (files: FileList | null) => {
    if (!files) return;
    const added: ImageItem[] = [];
    for (const f of Array.from(files)) added.push({ id: uid(), name: f.name, data: await resizeImage(f), caption: '' });
    onChange([...images, ...added]);
  };
  return (
    <div>
      {readOnly && !images.length && <p className="muted small">No hay imágenes.</p>}
      <div className="gallery" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { if (readOnly) return; e.preventDefault(); add(e.dataTransfer.files); }}>
        {images.map((im, i) => (
          <figure key={im.id} className="thumb">
            <div className="thumb-img">
              <img src={im.data} alt={im.caption || im.name} onClick={() => setView(i)} />
              {i === 0 && <span className="thumb-profile">{coverLabel}</span>}
              {!readOnly && (
                <div className="thumb-actions">
                  {i > 0 && <button className="icon-btn" title={'Usar como ' + coverLabel.toLowerCase()} onClick={() => onChange([im, ...images.filter((x) => x.id !== im.id)])}>★</button>}
                  <button className="icon-btn danger" title="Eliminar imagen" onClick={() => confirm('¿Eliminar esta imagen?') && onChange(images.filter((x) => x.id !== im.id))}>🗑</button>
                </div>
              )}
            </div>
            {readOnly ? <figcaption>{im.caption || <span className="muted">{im.name}</span>}</figcaption>
              : <input value={im.caption} placeholder="Pie de imagen" onChange={(e) => onChange(images.map((x) => (x.id === im.id ? { ...x, caption: e.target.value } : x)))} />}
          </figure>
        ))}
        {!readOnly && <button className="thumb add" onClick={() => input.current?.click()}>＋<br /><span className="small">Añadir imagen<br />(o arrastra aquí)</span></button>}
      </div>
      <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
      {view !== null && <ImageViewer images={images} start={view} onClose={() => setView(null)} />}
    </div>
  );
}

/** Visor de imágenes a tamaño grande, con navegación (← →) si hay varias. */
export function ImageViewer({ images, start = 0, onClose }: { images: ImageItem[]; start?: number; onClose: () => void }) {
  const [view, setView] = useState(start);
  const n = images.length;
  const go = (d: number) => setView((v) => (n ? (v + d + n) % n : v));
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [n]);
  const cur = images[Math.min(view, n - 1)];
  if (!cur) return null;
  return (
    <Modal title={`${cur.caption || cur.name}${n > 1 ? `  ·  ${Math.min(view, n - 1) + 1} / ${n}` : ''}`} onClose={onClose} wide>
      <div className="viewer">
        {n > 1 && <button className="viewer-nav left" title="Anterior (←)" onClick={() => go(-1)}>‹</button>}
        <img src={cur.data} alt={cur.caption} />
        {n > 1 && <button className="viewer-nav right" title="Siguiente (→)" onClick={() => go(1)}>›</button>}
      </div>
    </Modal>
  );
}

export function ColorPicker({ value, onChange, palette }: { value: string; onChange: (c: string) => void; palette: string[] }) {
  return (
    <div className="palette">
      {palette.map((c) => (
        <button key={c} className={'swatch' + (c === value ? ' on' : '')} style={{ background: c }} onClick={() => onChange(c)} aria-label={`Color ${c}`} />
      ))}
      <input type="color" value={value || '#888888'} onChange={(e) => onChange(e.target.value)} title="Color personalizado" />
    </div>
  );
}

export function Progress({ value, max, label }: { value: number; max: number; label?: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="progress" title={label}>
      <div className="progress-bar" style={{ width: pct + '%' }} />
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

/** Reordenación por arrastrar y soltar (HTML5) para listas simples. */
export function useDragList(ids: string[], onReorder: (ids: string[]) => void) {
  const drag = useRef<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const props = (id: string) => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => { drag.current = id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', id); },
    onDragOver: (e: React.DragEvent) => { if (drag.current) { e.preventDefault(); setOver(id); } },
    onDragLeave: () => setOver((o) => (o === id ? null : o)),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      const from = drag.current;
      drag.current = null;
      setOver(null);
      if (!from || from === id) return;
      const a = ids.filter((x) => x !== from);
      a.splice(a.indexOf(id), 0, from);
      onReorder(a);
    },
    onDragEnd: () => { drag.current = null; setOver(null); },
    'data-over': over === id ? 'true' : undefined,
  });
  return props;
}

/** Menú desplegable «Avanzado» para acciones poco frecuentes. */
export function AdvancedMenu({ items, small }: { items: { label: string; title?: string; onClick: () => void }[]; small?: boolean }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) ref.current.open = false; };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  return (
    <details ref={ref} className="adv-menu">
      <summary className={'btn' + (small ? ' small' : '')} title="Acciones avanzadas">Avanzado ▾</summary>
      <div className="adv-pop">
        {items.map((it) => <button key={it.label} title={it.title} onClick={() => { if (ref.current) ref.current.open = false; it.onClick(); }}>{it.label}</button>)}
      </div>
    </details>
  );
}
