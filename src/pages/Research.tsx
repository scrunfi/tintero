import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type ResearchItem } from '../db';
import { usePid } from '../hooks';
import { download, readFileAsDataURL, resizeImage, uid } from '../lib/util';
import { trashResearch } from '../lib/trash';
import RichEditor from '../components/RichEditor';
import { EditableTitle, Empty, TextField } from '../components/ui';

const ICON: Record<ResearchItem['type'], string> = { folder: '📁', note: '📝', image: '🖼', link: '🔗', file: '📄' };

export default function Research() {
  const pid = usePid();
  const items = useLiveQuery(() => db.research.where('projectId').equals(pid).toArray().then((a) => a.sort((x, y) => x.order - y.order)), [pid]) ?? [];
  const [sel, setSel] = useState<string | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [filter, setFilter] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const cur = items.find((x) => x.id === sel);
  const parentFor = () => (cur ? (cur.type === 'folder' ? cur.id : cur.parentId) : null);

  const add = async (type: ResearchItem['type'], extra: Partial<ResearchItem> = {}) => {
    const parentId = parentFor();
    const it: ResearchItem = { id: uid(), projectId: pid, parentId, type, title: { folder: 'Nueva carpeta', note: 'Nueva nota', image: 'Imagen', link: 'Nuevo enlace', file: 'Archivo' }[type], content: '', data: '', mime: '', url: '', order: items.length, createdAt: Date.now(), ...extra };
    await db.research.add(it);
    if (parentId) setOpen((o) => ({ ...o, [parentId]: true }));
    setSel(it.id);
  };
  const upload = async (files: FileList | null) => {
    if (!files) return;
    for (const f of Array.from(files)) {
      if (f.size > 25 * 1024 * 1024) { alert(`«${f.name}» supera 25 MB.`); continue; }
      const isImg = f.type.startsWith('image/');
      await add(isImg ? 'image' : 'file', { title: f.name.replace(/\.[^.]+$/, ''), data: isImg ? await resizeImage(f, 2000) : await readFileAsDataURL(f), mime: f.type });
    }
  };
  const remove = async (it: ResearchItem) => {
    const kids = (id: string): string[] => items.filter((x) => x.parentId === id).flatMap((x) => [x.id, ...kids(x.id)]);
    const ids = [it.id, ...kids(it.id)];
    if (!confirm(ids.length > 1 ? `¿Mover «${it.title}» y sus ${ids.length - 1} elementos a la papelera?` : `¿Mover «${it.title}» a la papelera?`)) return;
    await trashResearch(ids);
    setSel(null);
  };

  const Tree = ({ parent, depth }: { parent: string | null; depth: number }) => (
    <>
      {items.filter((x) => x.parentId === parent).filter((x) => !filter || x.type === 'folder' || x.title.toLowerCase().includes(filter.toLowerCase())).map((x) => (
        <div key={x.id}>
          <div className={'tree-row' + (sel === x.id ? ' active' : '')} style={{ paddingLeft: 8 + depth * 16 }} onClick={() => { setSel(x.id); if (x.type === 'folder') setOpen((o) => ({ ...o, [x.id]: !o[x.id] })); }}
            draggable onDragStart={(e) => e.dataTransfer.setData('text/research', x.id)}
            onDragOver={(e) => x.type === 'folder' && e.preventDefault()}
            onDrop={(e) => { const id = e.dataTransfer.getData('text/research'); if (id && id !== x.id && x.type === 'folder') { db.research.update(id, { parentId: x.id }); setOpen((o) => ({ ...o, [x.id]: true })); } }}>
            {x.type === 'folder' && <span className="twisty">{open[x.id] || filter ? '▾' : '▸'}</span>}{ICON[x.type]} {x.title}
          </div>
          {x.type === 'folder' && (open[x.id] || filter) && <Tree parent={x.id} depth={depth + 1} />}
        </div>
      ))}
    </>
  );

  return (
    <div className="page full">
      <div className="page-bar">
        <h1 className="grow">Investigación y notas</h1>
        <button className="btn small" onClick={() => add('folder')}>📁 Carpeta</button>
        <button className="btn small" onClick={() => add('note')}>📝 Nota</button>
        <button className="btn small" onClick={() => add('link')}>🔗 Enlace</button>
        <button className="btn small" onClick={() => fileRef.current?.click()}>⬆ Imagen o archivo</button>
        <input ref={fileRef} type="file" multiple hidden onChange={(e) => { upload(e.target.files); e.target.value = ''; }} />
      </div>
      <div className="split full-split">
        <div className="split-list tree scroll-y" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { if (e.target === e.currentTarget) { const id = e.dataTransfer.getData('text/research'); if (id) db.research.update(id, { parentId: null }); else upload(e.dataTransfer.files); } }}>
          <input className="search" placeholder="Filtrar…" value={filter} onChange={(e) => setFilter(e.target.value)} />
          {items.length === 0 && <Empty>Guarda aquí documentación, fotos, enlaces, PDF y notas sueltas. Puedes arrastrar archivos.</Empty>}
          <Tree parent={null} depth={0} />
          <div className="small muted pad">Arrastra elementos sobre una carpeta para moverlos, o al espacio vacío para sacarlos.</div>
        </div>
        <div className="split-detail scroll-y">
          {cur ? (
            <div>
              <div className="row">
                <span className="big-ico">{ICON[cur.type]}</span>
                <EditableTitle value={cur.title} onSave={(title) => db.research.update(cur.id, { title })} className="h2 grow" />
                {cur.data && <button className="btn small" onClick={() => fetch(cur.data).then((r) => r.blob()).then((b) => download(cur.title + extOf(cur.mime), b))}>⬇ Descargar</button>}
                <button className="btn small danger" onClick={() => remove(cur)}>Eliminar</button>
              </div>
              {cur.type === 'link' && (
                <div className="row">
                  <div className="grow"><TextField label="Dirección web" value={cur.url} placeholder="https://…" onSave={(url) => db.research.update(cur.id, { url })} /></div>
                  {cur.url && <a className="btn" href={cur.url} target="_blank" rel="noreferrer">Abrir ↗</a>}
                </div>
              )}
              {cur.type === 'image' && <img src={cur.data} alt={cur.title} className="research-img" />}
              {cur.type === 'file' && cur.mime === 'application/pdf' && <iframe title={cur.title} src={cur.data} className="research-pdf" />}
              {cur.type === 'file' && cur.mime.startsWith('audio/') && <audio controls src={cur.data} />}
              {cur.type === 'file' && cur.mime.startsWith('video/') && <video controls src={cur.data} className="research-img" />}
              {cur.type === 'file' && cur.mime.startsWith('text/') && <pre className="research-text">{decodeText(cur.data)}</pre>}
              {cur.type !== 'folder' && (
                <>
                  <h4>{cur.type === 'note' ? '' : 'Notas'}</h4>
                  <RichEditor key={cur.id} value={cur.content} toolbar="full" className={cur.type === 'note' ? 'paper' : ''} placeholder="Escribe tus notas…" onSave={(content) => db.research.update(cur.id, { content })} />
                </>
              )}
              {cur.type === 'folder' && <p className="muted">{items.filter((x) => x.parentId === cur.id).length} elementos. Con la carpeta seleccionada, los nuevos elementos se crean dentro.</p>}
            </div>
          ) : <Empty>Selecciona un elemento.</Empty>}
        </div>
      </div>
    </div>
  );
}

function extOf(mime: string) {
  const m: Record<string, string> = { 'application/pdf': '.pdf', 'image/jpeg': '.jpg', 'image/png': '.png', 'image/gif': '.gif', 'image/webp': '.webp', 'text/plain': '.txt' };
  return m[mime] ?? '';
}

function decodeText(dataUrl: string) {
  try {
    const b64 = dataUrl.split(',')[1];
    return new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
  } catch { return ''; }
}
