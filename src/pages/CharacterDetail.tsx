import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Character, type SectionData } from '../db';
import { useChapters, usePid, useProject, useScenes } from '../hooks';
import { CHARACTER_SECTIONS, PALETTE, STATUS } from '../lib/constants';
import { trashCharacter } from '../lib/trash';
import { duplicateCharacter } from '../lib/duplicate';
import RichEditor from '../components/RichEditor';
import { ColorPicker, EditableTitle, ImageGallery, TextField } from '../components/ui';

export default function CharacterDetail() {
  const pid = usePid();
  const { cid } = useParams();
  const nav = useNavigate();
  const p = useProject(pid);
  const c = useLiveQuery(() => db.characters.get(cid!), [cid]);
  const [tab, setTab] = useState('personal');
  if (!c || !p) return null;
  const up = (patch: Partial<Character>) => db.characters.update(c.id, patch);
  const sections = [...CHARACTER_SECTIONS, ...(p.extraSections || []).map((x) => ({ ...x, hint: '' }))];
  const tabs = c.kind === 'main' ? [...sections.map((s) => ({ key: s.key, title: s.title })), { key: 'images', title: 'Imágenes' }, { key: 'scenes', title: 'Escenas' }] : [{ key: 'desc', title: 'Descripción' }, { key: 'images', title: 'Imágenes' }, { key: 'scenes', title: 'Escenas' }];
  const curTab = tabs.find((t) => t.key === tab) ? tab : tabs[0].key;
  const section = sections.find((s) => s.key === curTab);

  return (
    <div className="page scroll-y">
      <div className="page-inner">
        <Link to={`/p/${pid}/personajes`} className="crumb">‹ Personajes</Link>
        <div className="row wrap">
          {c.images[0] ? <img className="avatar big" src={c.images[0].data} alt="" /> : <div className="avatar big" style={{ background: c.color || undefined }}>{c.name.slice(0, 1).toUpperCase()}</div>}
          <div className="grow">
            <EditableTitle value={c.name} onSave={(name) => up({ name })} className="h1" />
            <div className="small muted">{c.kind === 'main' ? 'Personaje principal' : 'Personaje secundario'}</div>
          </div>
          <button className="btn" onClick={() => up({ kind: c.kind === 'main' ? 'secondary' : 'main' })}>Convertir en {c.kind === 'main' ? 'secundario' : 'principal'}</button>
          <button className="btn" title="Crea una copia con toda la ficha" onClick={async () => { const id = await duplicateCharacter(c.id); nav(`/p/${pid}/personajes/${id}`); }}>⧉ Duplicar</button>
          <button className="btn danger" onClick={async () => {
            if (!confirm(`¿Mover a «${c.name}» a la papelera? Se quitará de las escenas y relaciones (se recupera todo al restaurarlo).`)) return;
            await trashCharacter(c.id);
            nav(`/p/${pid}/personajes`);
          }}>Eliminar</button>
        </div>
        <div className="grid3 tight">
          <TextField label="Alias / apodo" value={c.aka} onSave={(aka) => up({ aka })} />
          <TextField label="Papel en la historia" placeholder="Protagonista, antagonista, mentor…" value={c.role} onSave={(role) => up({ role })} />
          <TextField label="Grupo" placeholder="Familia, bando, organización…" value={c.group} onSave={(group) => up({ group })} />
        </div>
        <TextField label="Resumen en una frase" value={c.summary} onSave={(summary) => up({ summary })} />
        <div className="field"><span>Color (para el mapa de relaciones y análisis)</span><ColorPicker value={c.color} palette={PALETTE} onChange={(color) => up({ color })} /></div>

        <div className="tabs scrollable">{tabs.map((t) => <button key={t.key} className={curTab === t.key ? 'on' : ''} onClick={() => setTab(t.key)}>{t.title}</button>)}</div>

        {section && <SectionEditor c={c} sectionKey={section.key} hint={section.hint} questions={p.customQuestions?.[section.key] ?? section.questions} />}
        {curTab === 'desc' && <RichEditor key={c.id} value={c.description} toolbar="full" className="paper" placeholder="Describe a este personaje: aspecto, carácter, función en la historia…" onSave={(description) => up({ description })} />}
        {curTab === 'images' && <ImageGallery images={c.images} onChange={(images) => up({ images })} />}
        {curTab === 'scenes' && <ScenesOf pid={pid} field="characterIds" id={c.id} />}
      </div>
    </div>
  );
}

function SectionEditor({ c, sectionKey, hint, questions }: { c: Character; sectionKey: string; hint: string; questions: string[] }) {
  const d: SectionData = c.sections[sectionKey] ?? { mode: 'interview', answers: {}, free: '' };
  const ensure = async (patch: Partial<SectionData>) => {
    const fresh = await db.characters.get(c.id);
    const cur = fresh?.sections[sectionKey] ?? { mode: 'interview', answers: {}, free: '' };
    await db.characters.update(c.id, { sections: { ...fresh!.sections, [sectionKey]: { ...cur, ...patch, answers: { ...cur.answers, ...(patch.answers || {}) } } } });
  };
  return (
    <div>
      <div className="row">
        <p className="hint grow">{hint}</p>
        <div className="seg">
          <button className={d.mode === 'interview' ? 'on' : ''} onClick={() => ensure({ mode: 'interview' })}>Entrevista</button>
          <button className={d.mode === 'free' ? 'on' : ''} onClick={() => ensure({ mode: 'free' })}>Texto libre</button>
        </div>
      </div>
      {d.mode === 'interview' ? (
        <div className="interview">
          {questions.map((q, i) => (
            <Answer key={c.id + sectionKey + i} q={q} value={d.answers[i] ?? ''} onSave={(v) => ensure({ answers: { [i]: v } })} />
          ))}
          {questions.length === 0 && <p className="muted">No hay preguntas en esta sección. Puedes añadirlas en Ajustes del proyecto.</p>}
        </div>
      ) : (
        <RichEditor key={c.id + sectionKey} value={d.free} toolbar="full" className="paper" placeholder="Escribe libremente…" onSave={(free) => ensure({ free })} />
      )}
    </div>
  );
}

function Answer({ q, value, onSave }: { q: string; value: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  return (
    <label className="qa">
      <span>{q}</span>
      <textarea value={v} rows={Math.max(2, Math.min(10, v.split('\n').length + 1))} onChange={(e) => setV(e.target.value)} onBlur={() => v !== value && onSave(v)} />
    </label>
  );
}

export function ScenesOf({ pid, field, id }: { pid: string; field: 'characterIds' | 'locationIds' | 'objectIds' | 'strandIds'; id: string }) {
  const scenes = useScenes(pid);
  const chapters = useChapters(pid);
  const list = chapters.flatMap((ch) => scenes.filter((s) => s.chapterId === ch.id && (s[field].includes(id) || (field === 'characterIds' && s.povId === id))).map((s) => ({ s, ch })));
  if (!list.length) return <p className="muted">No aparece en ninguna escena todavía. Asígnalo desde el panel de detalles de cada escena.</p>;
  return (
    <div className="list">
      {list.map(({ s, ch }) => (
        <Link key={s.id} className="list-row" to={`/p/${pid}/escena/${s.id}`}>
          <i className="dot" style={{ background: STATUS[s.status].color }} />
          <span className="grow">{s.title || 'Sin título'} <span className="small muted">— {ch.title}</span></span>
          {field === 'characterIds' && s.povId === id && <span className="badge">Punto de vista</span>}
        </Link>
      ))}
    </div>
  );
}
