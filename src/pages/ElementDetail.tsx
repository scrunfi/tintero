import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Place, type Thing } from '../db';
import { usePid, useScenes } from '../hooks';
import { STATUS } from '../lib/constants';
import { trashElement } from '../lib/trash';
import { duplicateElement } from '../lib/duplicate';
import { stripHtml } from '../lib/util';
import RichEditor from '../components/RichEditor';
import { EditableTitle, ImageGallery, TextField } from '../components/ui';
import { EventsBox, Panel, ProfileImage, SheetMenu, StatusButton, ViewToggle, useSheetMode } from '../components/Sheet';
import { ScenesOf } from './CharacterDetail';

/** Ficha de lugar u objeto, con el mismo diseño que la de personaje. */
export default function ElementDetail({ kind }: { kind: 'places' | 'things' }) {
  const pid = usePid();
  const { eid } = useParams();
  const nav = useNavigate();
  const scenes = useScenes(pid);
  const [mode, setMode] = useSheetMode();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [showData, setShowData] = useState(false);
  const el = useLiveQuery(() => (db[kind] as any).get(eid!), [eid, kind]) as (Place & Thing) | undefined;
  if (!el) return null;
  const table: any = db[kind];
  const up = (patch: Partial<Place & Thing>) => table.update(el.id, patch);
  const isPlace = kind === 'places';
  const route = isPlace ? 'lugares' : 'objetos';
  const field = isPlace ? 'locationIds' : 'objectIds';
  const where = isPlace ? [el.city, el.region, el.nation].filter(Boolean).join(', ') : '';
  const nScenes = scenes.filter((s) => (s[field] as string[]).includes(el.id)).length;
  const hasDesc = !!stripHtml(el.description);
  const isOpen = (k: string, def: boolean) => open[k] ?? def;
  const toggle = (k: string, def: boolean) => setOpen({ ...open, [k]: !isOpen(k, def) });
  const showImages = () => { setOpen({ ...open, images: true }); setTimeout(() => document.getElementById('cp-images')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); };
  const changeMode = (m: 'cards' | 'reading') => { setMode(m); setOpen({}); };

  return (
    <div className="page scroll-y">
      <div className="page-inner wide char-page">
        <header className="cp-header">
          {el.images[0] ? <img className="cp-thumb" src={el.images[0].data} alt="" /> : <div className="cp-thumb avatar sq">{isPlace ? '⌂' : '◆'}</div>}
          <div className="grow">
            <div className="crumb"><Link to={`/p/${pid}/${route}`}>{isPlace ? 'Lugares' : 'Objetos'}</Link> › {el.name || 'Sin nombre'}</div>
            <div className="row tight wrap">
              <EditableTitle value={el.name} onSave={(name) => up({ name })} className="h1 cp-name" />
              {where && <span className="cp-where">({where})</span>}
            </div>
          </div>
          <StatusButton value={el.status} onChange={(status) => up({ status })} />
          <ViewToggle mode={mode} onChange={changeMode} />
          <SheetMenu items={[
            { label: '⧉ Duplicar', onClick: async () => { const id = await duplicateElement(kind, el.id); nav(`/p/${pid}/${route}/${id}`); } },
            { label: 'Eliminar', danger: true, onClick: async () => {
              if (!confirm(`¿Mover «${el.name}» a la papelera?`)) return;
              await trashElement(kind, el.id);
              nav(`/p/${pid}/${route}`);
            } },
          ]} />
        </header>

        <div className="cp-layout">
          <aside className="cp-side">
            <div className="chips">
              {el.group && <span className="cp-group"><i className="dot" />{el.group}</span>}
              <span className="small muted">{isPlace ? 'Lugar' : 'Objeto'} · {nScenes} {nScenes === 1 ? 'escena' : 'escenas'}</span>
            </div>
            <ProfileImage images={el.images} onChange={(images) => up({ images })} onOpen={showImages} />

            <div className="cp-box">
              <button className="cp-box-head" onClick={() => setShowData(!showData)}><span className="grow">Datos</span><span className="muted">{showData ? '▴' : '▾'}</span></button>
              {showData && (
                <div className="cp-box-body">
                  {isPlace && (
                    <>
                      <TextField label="País / reino" value={el.nation} onSave={(nation) => up({ nation })} />
                      <TextField label="Región / provincia" value={el.region} onSave={(region) => up({ region })} />
                      <TextField label="Ciudad / pueblo" value={el.city} onSave={(city) => up({ city })} />
                    </>
                  )}
                  <TextField label="Grupo" placeholder={isPlace ? 'Reino, barrio, mundo…' : 'Armas, reliquias, documentos…'} value={el.group} onSave={(group) => up({ group })} />
                </div>
              )}
            </div>

            <EventsBox pid={pid} field="elementIds" id={el.id} />
          </aside>

          <main className="cp-main">
            <Panel icon={isPlace ? '⌂' : '◆'} title="Descripción" open={isOpen('desc', true)} onToggle={() => toggle('desc', true)}
              right={<i className="dot" style={{ background: STATUS[hasDesc ? 'done' : 'todo'].color }} />}>
              {mode === 'reading'
                ? (hasDesc ? <div className="prose cp-read" onDoubleClick={() => changeMode('cards')} title="Doble clic para editar" dangerouslySetInnerHTML={{ __html: el.description }} /> : <p className="muted small">Nada escrito todavía.</p>)
                : <RichEditor key={el.id} value={el.description} toolbar="full" className="paper" placeholder={isPlace ? 'Cómo es este lugar: aspecto, olores, sonidos, historia, quién lo frecuenta…' : 'Cómo es este objeto, de dónde viene, quién lo tiene y por qué importa…'} onSave={(description) => up({ description })} />}
            </Panel>
            <Panel id="cp-images" icon="🖼" title={`Imágenes de ${el.name || 'Sin nombre'}`} open={isOpen('images', mode === 'reading' && el.images.length > 0)} onToggle={() => toggle('images', mode === 'reading' && el.images.length > 0)}
              right={<span className="small muted">{el.images.length}</span>}>
              <ImageGallery images={el.images} onChange={(images) => up({ images })} readOnly={mode === 'reading'} />
            </Panel>
            <Panel icon="🎬" title="Escenas" open={isOpen('scenes', false)} onToggle={() => toggle('scenes', false)} right={<span className="small muted">{nScenes}</span>}>
              <ScenesOf pid={pid} field={field} id={el.id} />
            </Panel>
          </main>
        </div>
      </div>
    </div>
  );
}
