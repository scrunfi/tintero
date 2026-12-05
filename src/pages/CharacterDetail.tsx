import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Character, type SceneStatus, type SectionData } from '../db';
import { useChapters, usePid, useProject, useScenes } from '../hooks';
import { CHARACTER_SECTIONS, PALETTE, STATUS } from '../lib/constants';
import { trashCharacter, trashEvent } from '../lib/trash';
import { escapeHtml, resizeImage, stripHtml, uid } from '../lib/util';
import { duplicateCharacter } from '../lib/duplicate';
import RichEditor from '../components/RichEditor';
import { ColorPicker, EditableTitle, ImageGallery, TextField } from '../components/ui';

const SECTION_ICON: Record<string, string> = {
  personal: '🪪', physical: '👤', behavior: '🎭', psychology: '⚙', ideas: '💡', sociology: '👥', before: '⏳', conflict: '⚔', evolution: '📈',
  desc: '✎', images: '🖼', scenes: '🎬',
};
const STATUS_ORDER: SceneStatus[] = ['todo', 'progress', 'done'];
const fmtDate = (t: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t); return m ? `${m[3]}/${m[2]}/${m[1]}` : t; };
const textToHtml = (t: string) => t.split(/\n{2,}/).map((x) => `<p>${escapeHtml(x).replace(/\n/g, '<br>')}</p>`).join('');

export default function CharacterDetail() {
  const pid = usePid();
  const { cid } = useParams();
  const nav = useNavigate();
  const p = useProject(pid);
  const c = useLiveQuery(() => db.characters.get(cid!), [cid]);
  const events = useLiveQuery(() => db.events.where('projectId').equals(pid).toArray(), [pid]) ?? [];
  const [mode, setMode] = useState<'cards' | 'reading'>(() => (localStorage.getItem('tintero.charMode') as 'cards' | 'reading') || 'cards');
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [showData, setShowData] = useState(false);
  const [newEv, setNewEv] = useState<{ time: string; title: string } | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  if (!c || !p) return null;
  const up = (patch: Partial<Character>) => db.characters.update(c.id, patch);
  const setM = (m: 'cards' | 'reading') => { setMode(m); localStorage.setItem('tintero.charMode', m); };
  const sections = [...CHARACTER_SECTIONS, ...(p.extraSections || []).map((x) => ({ ...x, hint: '' }))];
  const status = c.status || 'todo';
  const myEvents = events.filter((e) => e.characterIds?.includes(c.id)).sort((a, b) => a.time.localeCompare(b.time));
  const profile = c.images[0];

  const panels: { key: string; title: string; done: number; total: number }[] = c.kind === 'main'
    ? sections.map((s) => {
      const d = c.sections[s.key];
      const qs = p.customQuestions?.[s.key] ?? s.questions;
      if (d?.mode === 'free') return { key: s.key, title: s.title, done: stripHtml(d.free) ? 1 : 0, total: 1 };
      return { key: s.key, title: s.title, done: qs.filter((_, i) => d?.answers[i]?.trim()).length, total: qs.length };
    })
    : [{ key: 'desc', title: 'Descripción', done: stripHtml(c.description) ? 1 : 0, total: 1 }];
  const extra = [{ key: 'images', title: 'Imágenes', n: c.images.length }, { key: 'scenes', title: 'Escenas', n: -1 }];
  const isOpen = (k: string, i: number) => open[k] ?? (mode === 'reading' || i === 0);
  const toggle = (k: string, i: number) => setOpen({ ...open, [k]: !isOpen(k, i) });
  const dotColor = (done: number, total: number) => STATUS[done === 0 ? 'todo' : done >= total ? 'done' : 'progress'].color;

  const addProfile = async (f?: File) => {
    if (!f) return;
    const im = { id: uid(), name: f.name, data: await resizeImage(f), caption: '' };
    up({ images: [im, ...c.images] });
  };
  const saveEvent = async () => {
    if (!newEv?.title.trim() || !newEv.time) return alert('Indica una fecha y qué ocurre.');
    await db.events.put({ id: uid(), projectId: pid, title: newEv.title.trim(), description: '', time: newEv.time, color: c.color || PALETTE[6], characterIds: [c.id] });
    setNewEv(null);
  };

  const readingBody = (key: string) => {
    if (key === 'desc') return stripHtml(c.description) ? <div className="prose cp-read" dangerouslySetInnerHTML={{ __html: c.description }} /> : null;
    const s = sections.find((x) => x.key === key)!;
    const d = c.sections[key];
    if (!d) return null;
    if (d.mode === 'free') return stripHtml(d.free) ? <div className="prose cp-read" dangerouslySetInnerHTML={{ __html: d.free }} /> : null;
    const qs = p.customQuestions?.[key] ?? s.questions;
    const rows = qs.map((q, i) => ({ q, a: d.answers[i]?.trim() })).filter((x) => x.a);
    if (!rows.length) return null;
    return <div className="cp-read">{rows.map((r, i) => <div key={i} className="cp-qa"><div className="cp-q">{r.q}</div><div className="cp-a" dangerouslySetInnerHTML={{ __html: textToHtml(r.a!) }} /></div>)}</div>;
  };

  return (
    <div className="page scroll-y">
      <div className="page-inner wide char-page">
        <header className="cp-header">
          {profile ? <img className="cp-thumb" src={profile.data} alt="" /> : <div className="cp-thumb avatar" style={{ background: c.color || undefined }}>{c.name.slice(0, 1).toUpperCase()}</div>}
          <div className="grow">
            <div className="crumb"><Link to={`/p/${pid}/personajes`}>Personajes</Link> › {c.name || 'Sin nombre'}</div>
            <EditableTitle value={c.name} onSave={(name) => up({ name })} className="h1 cp-name" />
          </div>
          <button className="cp-status" title={`Estado de la ficha: ${STATUS[status].name} (clic para cambiar)`} onClick={() => up({ status: STATUS_ORDER[(STATUS_ORDER.indexOf(status) + 1) % 3] })}><i className="dot" style={{ background: STATUS[status].color }} /></button>
          <div className="seg">
            <button className={mode === 'cards' ? 'on' : ''} onClick={() => { setM('cards'); setOpen({}); }}>▦ Fichas</button>
            <button className={mode === 'reading' ? 'on' : ''} onClick={() => { setM('reading'); setOpen({}); }}>▤ Lectura</button>
          </div>
          <details className="cp-menu">
            <summary className="icon-btn" title="Más acciones">⋯</summary>
            <div className="cp-menu-pop">
              <button onClick={() => up({ kind: c.kind === 'main' ? 'secondary' : 'main' })}>Convertir en {c.kind === 'main' ? 'secundario' : 'principal'}</button>
              <button onClick={async () => { const id = await duplicateCharacter(c.id); nav(`/p/${pid}/personajes/${id}`); }}>⧉ Duplicar</button>
              <button className="danger" onClick={async () => {
                if (!confirm(`¿Mover a «${c.name}» a la papelera? Se quitará de las escenas y relaciones (se recupera todo al restaurarlo).`)) return;
                await trashCharacter(c.id);
                nav(`/p/${pid}/personajes`);
              }}>Eliminar</button>
            </div>
          </details>
        </header>

        <div className="cp-layout">
          <aside className="cp-side">
            <div className="chips">
              {c.group && <span className="cp-group"><i className="dot" style={{ background: c.color || 'var(--accent)' }} />{c.group}</span>}
              <span className="small muted">{c.kind === 'main' ? 'Principal' : 'Secundario'}{c.role && ` · ${c.role}`}</span>
            </div>
            <figure className="cp-profile" onClick={() => !profile && picker.current?.click()}>
              {profile ? <img src={profile.data} alt="" /> : <div className="cp-profile-empty">＋<br /><span className="small">Añadir imagen</span></div>}
              <figcaption>Imagen de perfil</figcaption>
            </figure>
            <input ref={picker} type="file" accept="image/*" hidden onChange={(e) => { addProfile(e.target.files?.[0]); e.target.value = ''; }} />
            {c.summary && !showData && <p className="cp-summary">{c.summary}</p>}

            <div className="cp-box">
              <button className="cp-box-head" onClick={() => setShowData(!showData)}><span className="grow">Datos</span><span className="muted">{showData ? '▴' : '▾'}</span></button>
              {showData && (
                <div className="cp-box-body">
                  <TextField label="Alias / apodo" value={c.aka} onSave={(aka) => up({ aka })} />
                  <TextField label="Papel en la historia" placeholder="Protagonista, antagonista…" value={c.role} onSave={(role) => up({ role })} />
                  <TextField label="Grupo" placeholder="Familia, bando…" value={c.group} onSave={(group) => up({ group })} />
                  <TextField label="Resumen en una frase" multiline value={c.summary} onSave={(summary) => up({ summary })} />
                  <div className="field"><span>Color</span><ColorPicker value={c.color} palette={PALETTE} onChange={(color) => up({ color })} /></div>
                </div>
              )}
            </div>

            <div className="cp-box">
              <div className="cp-box-head"><span className="grow">Acontecimientos</span><span className="badge">{myEvents.length}</span><button className="icon-btn" title="Añadir acontecimiento" onClick={() => setNewEv({ time: '', title: '' })}>＋</button></div>
              <div className="cp-events">
                {myEvents.map((e) => (
                  <div key={e.id} className="cp-ev" style={{ borderLeftColor: e.color }}>
                    <div className="small muted">{fmtDate(e.time)}</div>
                    <div>{e.title}</div>
                    <button className="icon-btn" title="Quitar" onClick={() => confirm('¿Eliminar este acontecimiento?') && trashEvent(e.id)}>×</button>
                  </div>
                ))}
                {!myEvents.length && !newEv && <p className="small muted">Nacimiento, pérdidas, encuentros… Aparecerán también en la línea temporal.</p>}
                {newEv && (
                  <div className="cp-ev-new">
                    <input type="date" value={newEv.time.slice(0, 10)} onChange={(e) => setNewEv({ ...newEv, time: e.target.value ? e.target.value + 'T00:00' : '' })} />
                    <input autoFocus placeholder="¿Qué ocurre?" value={newEv.title} onChange={(e) => setNewEv({ ...newEv, title: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') saveEvent(); if (e.key === 'Escape') setNewEv(null); }} />
                    <div className="row tight"><span className="grow" /><button className="btn small" onClick={() => setNewEv(null)}>Cancelar</button><button className="btn small primary" onClick={saveEvent}>Añadir</button></div>
                  </div>
                )}
              </div>
            </div>
          </aside>

          <main className="cp-main">
            {panels.map((pn, i) => {
              const o = isOpen(pn.key, i);
              const body = mode === 'reading' ? readingBody(pn.key) : null;
              if (mode === 'reading' && !body && open[pn.key] === undefined && pn.done === 0) return (
                <section key={pn.key} className="cp-panel empty-sec">
                  <button className="cp-panel-head" onClick={() => { setM('cards'); setOpen({ [pn.key]: true }); }}>
                    <span className="cp-ico">{SECTION_ICON[pn.key] || '✎'}</span><h2 className="grow">{pn.title}</h2>
                    <span className="small muted">sin escribir · editar</span>
                  </button>
                </section>
              );
              return (
                <section key={pn.key} className={'cp-panel' + (o ? ' open' : '')}>
                  <button className="cp-panel-head" onClick={() => toggle(pn.key, i)}>
                    <span className="cp-ico">{SECTION_ICON[pn.key] || '✎'}</span>
                    <h2 className="grow">{pn.title}</h2>
                    {pn.total > 1 && <span className="small muted">{pn.done}/{pn.total}</span>}
                    <i className="dot" style={{ background: dotColor(pn.done, pn.total) }} />
                    <span className="cp-chev">{o ? '▴' : '▾'}</span>
                  </button>
                  {o && (
                    <div className="cp-panel-body" onDoubleClick={mode === 'reading' ? () => { setM('cards'); setOpen({ [pn.key]: true }); } : undefined} title={mode === 'reading' ? 'Doble clic para editar' : undefined}>
                      {mode === 'reading' ? (body ?? <p className="muted small">Nada escrito todavía.</p>)
                        : pn.key === 'desc' ? <RichEditor key={c.id} value={c.description} toolbar="full" className="paper" placeholder="Describe a este personaje: aspecto, carácter, función en la historia…" onSave={(description) => up({ description })} />
                        : (() => { const s = sections.find((x) => x.key === pn.key)!; return <SectionEditor c={c} sectionKey={s.key} hint={s.hint} questions={p.customQuestions?.[s.key] ?? s.questions} />; })()}
                    </div>
                  )}
                </section>
              );
            })}
            {extra.map((x) => {
              const o = open[x.key] ?? false;
              return (
                <section key={x.key} className={'cp-panel' + (o ? ' open' : '')}>
                  <button className="cp-panel-head" onClick={() => setOpen({ ...open, [x.key]: !o })}>
                    <span className="cp-ico">{SECTION_ICON[x.key]}</span>
                    <h2 className="grow">{x.title}</h2>
                    {x.n >= 0 && <span className="small muted">{x.n}</span>}
                    <span className="cp-chev">{o ? '▴' : '▾'}</span>
                  </button>
                  {o && <div className="cp-panel-body">{x.key === 'images' ? <ImageGallery images={c.images} onChange={(images) => up({ images })} /> : <ScenesOf pid={pid} field="characterIds" id={c.id} />}</div>}
                </section>
              );
            })}
          </main>
        </div>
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
