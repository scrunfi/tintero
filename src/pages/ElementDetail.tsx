import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { usePid } from '../hooks';
import { trashElement } from '../lib/trash';
import { duplicateElement } from '../lib/duplicate';
import RichEditor from '../components/RichEditor';
import { EditableTitle, ImageGallery, TextField } from '../components/ui';
import { ScenesOf } from './CharacterDetail';

export default function ElementDetail({ kind }: { kind: 'places' | 'things' }) {
  const pid = usePid();
  const { eid } = useParams();
  const nav = useNavigate();
  const [tab, setTab] = useState<'desc' | 'images' | 'scenes'>('desc');
  const el: any = useLiveQuery(() => (db[kind] as any).get(eid!), [eid, kind]);
  if (!el) return null;
  const table: any = db[kind];
  const up = (patch: any) => table.update(el.id, patch);
  const route = kind === 'places' ? 'lugares' : 'objetos';
  const field = kind === 'places' ? 'locationIds' : 'objectIds';
  return (
    <div className="page scroll-y">
      <div className="page-inner">
        <Link to={`/p/${pid}/${route}`} className="crumb">‹ {kind === 'places' ? 'Lugares' : 'Objetos'}</Link>
        <div className="row">
          <EditableTitle value={el.name} onSave={(name) => up({ name })} className="h1 grow" />
          <button className="btn" title="Crea una copia con toda la ficha" onClick={async () => { const id = await duplicateElement(kind, el.id); nav(`/p/${pid}/${route}/${id}`); }}>⧉ Duplicar</button>
          <button className="btn danger" onClick={async () => {
            if (!confirm(`¿Mover «${el.name}» a la papelera?`)) return;
            await trashElement(kind, el.id);
            nav(`/p/${pid}/${route}`);
          }}>Eliminar</button>
        </div>
        <div className={kind === 'places' ? 'grid4 tight' : 'grid2 tight'}>
          {kind === 'places' && (
            <>
              <TextField label="País / reino" value={el.nation} onSave={(nation) => up({ nation })} />
              <TextField label="Región / provincia" value={el.region} onSave={(region) => up({ region })} />
              <TextField label="Ciudad / pueblo" value={el.city} onSave={(city) => up({ city })} />
            </>
          )}
          <TextField label="Grupo" value={el.group} onSave={(group) => up({ group })} />
        </div>
        <div className="tabs">
          <button className={tab === 'desc' ? 'on' : ''} onClick={() => setTab('desc')}>Descripción</button>
          <button className={tab === 'images' ? 'on' : ''} onClick={() => setTab('images')}>Imágenes ({el.images.length})</button>
          <button className={tab === 'scenes' ? 'on' : ''} onClick={() => setTab('scenes')}>Escenas</button>
        </div>
        {tab === 'desc' && <RichEditor key={el.id} value={el.description} toolbar="full" className="paper" placeholder={kind === 'places' ? 'Cómo es este lugar: aspecto, olores, sonidos, historia, quién lo frecuenta…' : 'Cómo es este objeto, de dónde viene, quién lo tiene y por qué importa…'} onSave={(description) => up({ description })} />}
        {tab === 'images' && <ImageGallery images={el.images} onChange={(images) => up({ images })} />}
        {tab === 'scenes' && <ScenesOf pid={pid} field={field} id={el.id} />}
      </div>
    </div>
  );
}
