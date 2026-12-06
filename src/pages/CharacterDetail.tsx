import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Character, type CharacterStage, type SectionData } from '../db';
import { useChapters, usePid, useProject, useScenes } from '../hooks';
import { CHARACTER_SECTIONS, PALETTE, STATUS } from '../lib/constants';
import { trashCharacter } from '../lib/trash';
import { EventsBox, ProfileImage, SheetMenu, StatusButton, ViewToggle, useSheetMode } from '../components/Sheet';
import { escapeHtml, stripHtml, uid } from '../lib/util';
import { duplicateCharacter } from '../lib/duplicate';
import RichEditor from '../components/RichEditor';
import { ColorPicker, EditableTitle, ImageGallery, PromptModal, TextField } from '../components/ui';

const EMPTY_SECTION: SectionData = { mode: 'interview', answers: {}, free: '' };

/** Cambia una etapa leyendo antes la ficha actual, para no pisar otros cambios. */
async function patchStage(cid: string, sid: string, fn: (s: CharacterStage) => CharacterStage) {
  const fresh = await db.characters.get(cid);
  if (fresh) await db.characters.update(cid, { stages: (fresh.stages || []).map((x) => (x.id === sid ? fn(x) : x)) });
}

const SECTION_ICON: Record<string, string> = {
  personal: '🪪', physical: '👤', behavior: '🎭', psychology: '⚙', ideas: '💡', sociology: '👥', before: '⏳', conflict: '⚔', evolution: '📈',
  desc: '✎', images: '🖼', scenes: '🎬',
};
const textToHtml = (t: string) => t.split(/\n{2,}/).map((x) => `<p>${escapeHtml(x).replace(/\n/g, '<br>')}</p>`).join('');

export default function CharacterDetail() {
  const pid = usePid();
  const { cid } = useParams();
  const nav = useNavigate();
  const p = useProject(pid);
  const c = useLiveQuery(() => db.characters.get(cid!), [cid]);
  const [mode, setM] = useSheetMode();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [showData, setShowData] = useState(false);
  const [tabs, setTabs] = useState<Record<string, string>>({});
  const [newStage, setNewStage] = useState(false);
  if (!c || !p) return null;
  const up = (patch: Partial<Character>) => db.characters.update(c.id, patch);
  const stages = c.stages || [];
  const stage = stages.find((x) => x.id === tabs[c.id]);
  const baseName = c.baseStageName || 'Inicial';
  const setTab = (id: string) => { setTabs({ ...tabs, [c.id]: id }); setOpen({}); };
  /** Lo que se edita en la pestaña actual: la ficha principal o una etapa. */
  const cur = stage ?? { sections: c.sections, description: c.description, images: c.images };
  const setImages = (images: Character['images']) => (stage ? patchStage(c.id, stage.id, (x) => ({ ...x, images })) : up({ images }));
  const addStage = async (name: string) => {
    const st: CharacterStage = { id: uid(), name: name.trim() || 'Nueva etapa', when: '', summary: '', sections: {}, description: '', images: [] };
    const fresh = await db.characters.get(c.id);
    await db.characters.update(c.id, { stages: [...(fresh?.stages || []), st] });
    setTab(st.id);
  };
  const moveStage = async (d: -1 | 1) => {
    if (!stage) return;
    const i = stages.indexOf(stage), j = i + d;
    if (j < 0 || j >= stages.length) return;
    const next = [...stages]; [next[i], next[j]] = [next[j], next[i]];
    await up({ stages: next });
  };
  const removeStage = async () => {
    if (!stage || !confirm(`¿Eliminar la etapa «${stage.name}» con todo lo que tiene escrito y sus imágenes?`)) return;
    const fresh = await db.characters.get(c.id);
    await up({ stages: (fresh?.stages || []).filter((x) => x.id !== stage.id) });
    setTab('');
  };
  const sections = [...CHARACTER_SECTIONS, ...(p.extraSections || []).map((x) => ({ ...x, hint: '' }))];
  const profile = c.images[0];

  const panels: { key: string; title: string; done: number; total: number }[] = c.kind === 'main'
    ? sections.map((s) => {
      const d = cur.sections[s.key];
      const qs = p.customQuestions?.[s.key] ?? s.questions;
      if (d?.mode === 'free') return { key: s.key, title: s.title, done: stripHtml(d.free) ? 1 : 0, total: 1 };
      return { key: s.key, title: s.title, done: qs.filter((_, i) => d?.answers[i]?.trim()).length, total: qs.length };
    })
    : [{ key: 'desc', title: 'Descripción', done: stripHtml(cur.description) ? 1 : 0, total: 1 }];
  const extra = [{ key: 'images', title: 'Imágenes', n: cur.images.length }, ...(stage ? [] : [{ key: 'scenes', title: 'Escenas', n: -1 }])];
  const isOpen = (k: string, i: number) => open[k] ?? (mode === 'reading' || i === 0);
  const toggle = (k: string, i: number) => setOpen({ ...open, [k]: !isOpen(k, i) });
  const dotColor = (done: number, total: number) => STATUS[done === 0 ? 'todo' : done >= total ? 'done' : 'progress'].color;

  const showImages = () => { setOpen({ ...open, images: true }); setTimeout(() => document.getElementById('cp-images')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); };

  const readingBody = (key: string) => {
    if (key === 'desc') return stripHtml(cur.description) ? <div className="prose cp-read" dangerouslySetInnerHTML={{ __html: cur.description }} /> : null;
    const s = sections.find((x) => x.key === key)!;
    const d = cur.sections[key];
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
          <StatusButton value={c.status} onChange={(status) => up({ status })} />
          <ViewToggle mode={mode} onChange={(m) => { setM(m); setOpen({}); }} />
          <SheetMenu items={[
            { label: `Convertir en ${c.kind === 'main' ? 'secundario' : 'principal'}`, onClick: () => up({ kind: c.kind === 'main' ? 'secondary' : 'main' }) },
            { label: '⧉ Duplicar', onClick: async () => { const id = await duplicateCharacter(c.id); nav(`/p/${pid}/personajes/${id}`); } },
            { label: 'Eliminar', danger: true, onClick: async () => {
              if (!confirm(`¿Mover a «${c.name}» a la papelera? Se quitará de las escenas y relaciones (se recupera todo al restaurarlo).`)) return;
              await trashCharacter(c.id);
              nav(`/p/${pid}/personajes`);
            } },
          ]} />
        </header>

        <div className="tabs scrollable cp-stages" title="Etapas del personaje: cómo es en distintos momentos de la novela">
          <button className={!stage ? 'on' : ''} onClick={() => setTab('')}>{stages.length ? baseName : 'Ficha'}</button>
          {stages.map((x) => <button key={x.id} className={stage?.id === x.id ? 'on' : ''} onClick={() => setTab(x.id)} title={x.when || undefined}>{x.name}</button>)}
          <button className="cp-stage-add" onClick={() => setNewStage(true)} title="Añade otra etapa del personaje (de joven, de anciano, tras la guerra…) con su foto y sus nuevas características">＋ Etapa</button>
        </div>
        {newStage && <PromptModal title="Nueva etapa del personaje" label="Nombre de la etapa (p. ej. «De anciano»)" onClose={() => setNewStage(false)} onSubmit={(v) => { setNewStage(false); addStage(v); }} />}

        <div className="cp-layout">
          <aside className="cp-side">
            <div className="chips">
              {c.group && <span className="cp-group"><i className="dot" style={{ background: c.color || 'var(--accent)' }} />{c.group}</span>}
              <span className="small muted">{c.kind === 'main' ? 'Principal' : 'Secundario'}{c.role && ` · ${c.role}`}</span>
            </div>
            <ProfileImage key={stage?.id ?? 'base'} images={cur.images} onChange={setImages} onOpen={showImages} />
            {stage ? (stage.summary && <p className="cp-summary">{stage.summary}</p>) : c.summary && !showData && <p className="cp-summary">{c.summary}</p>}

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

            <EventsBox pid={pid} field="characterIds" id={c.id} color={c.color} />
          </aside>

          <main className="cp-main">
            {stage ? (
              <div className="cp-stage-box">
                <div className="row wrap">
                  <div className="grow"><TextField key={stage.id + 'n'} label="Nombre de la etapa" value={stage.name} onSave={(name) => patchStage(c.id, stage.id, (x) => ({ ...x, name: name.trim() || x.name }))} /></div>
                  <div className="grow"><TextField key={stage.id + 'w'} label="Cuándo" placeholder="Capítulos 20–30, año 1990, tras la guerra…" value={stage.when} onSave={(when) => patchStage(c.id, stage.id, (x) => ({ ...x, when }))} /></div>
                  <div className="row cp-stage-actions">
                    <button className="icon-btn" title="Mover a la izquierda" disabled={stages.indexOf(stage) === 0} onClick={() => moveStage(-1)}>◀</button>
                    <button className="icon-btn" title="Mover a la derecha" disabled={stages.indexOf(stage) === stages.length - 1} onClick={() => moveStage(1)}>▶</button>
                    <button className="btn danger small" onClick={removeStage}>Eliminar etapa</button>
                  </div>
                </div>
                <TextField key={stage.id + 's'} label="Qué ha cambiado" multiline placeholder="En una frase: cómo es ahora y qué le ha llevado hasta aquí." value={stage.summary} onSave={(summary) => patchStage(c.id, stage.id, (x) => ({ ...x, summary }))} />
                <p className="hint">Escribe solo lo que cambia en esta etapa. Lo que dejes en blanco sigue igual que en «{baseName}» (en gris verás lo que pusiste allí).</p>
              </div>
            ) : stages.length > 0 && (
              <div className="cp-stage-box">
                <TextField key={c.id + 'bn'} label="Nombre de esta etapa" placeholder="De joven, antes de la guerra…" value={c.baseStageName || ''} onSave={(v) => up({ baseStageName: v.trim() })} />
              </div>
            )}
            {panels.map((pn, i) => {
              const o = isOpen(pn.key, i);
              const body = mode === 'reading' ? readingBody(pn.key) : null;
              if (mode === 'reading' && !body && open[pn.key] === undefined && pn.done === 0) return (
                <section key={pn.key} className="cp-panel empty-sec">
                  <button className="cp-panel-head" onClick={() => { setM('cards'); setOpen({ [pn.key]: true }); }}>
                    <span className="cp-ico">{SECTION_ICON[pn.key] || '✎'}</span><h2 className="grow">{pn.title}</h2>
                    <span className="small muted">{stage ? 'sin cambios · editar' : 'sin escribir · editar'}</span>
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
                        : pn.key === 'desc' ? <RichEditor key={c.id + (stage?.id ?? '')} value={cur.description} toolbar="full" className="paper"
                            placeholder={stage ? 'Cómo es en esta etapa: aspecto, carácter, lo que ha cambiado…' : 'Describe a este personaje: aspecto, carácter, función en la historia…'}
                            onSave={(description) => (stage ? patchStage(c.id, stage.id, (x) => ({ ...x, description })) : up({ description }))} />
                        : (() => { const s = sections.find((x) => x.key === pn.key)!; return <SectionEditor key={stage?.id ?? 'base'} c={c} stageId={stage?.id} sectionKey={s.key} hint={s.hint} questions={p.customQuestions?.[s.key] ?? s.questions} />; })()}
                    </div>
                  )}
                </section>
              );
            })}
            {extra.map((x) => {
              const o = open[x.key] ?? false;
              return (
                <section key={x.key} id={'cp-' + x.key} className={'cp-panel' + (o ? ' open' : '')}>
                  <button className="cp-panel-head" onClick={() => setOpen({ ...open, [x.key]: !o })}>
                    <span className="cp-ico">{SECTION_ICON[x.key]}</span>
                    <h2 className="grow">{x.title}</h2>
                    {x.n >= 0 && <span className="small muted">{x.n}</span>}
                    <span className="cp-chev">{o ? '▴' : '▾'}</span>
                  </button>
                  {o && <div className="cp-panel-body">{x.key === 'images' ? <ImageGallery images={cur.images} onChange={setImages} readOnly={mode === 'reading'} /> : <ScenesOf pid={pid} field="characterIds" id={c.id} />}</div>}
                </section>
              );
            })}
          </main>
        </div>
      </div>
    </div>
  );
}

function SectionEditor({ c, stageId, sectionKey, hint, questions }: { c: Character; stageId?: string; sectionKey: string; hint: string; questions: string[] }) {
  const stage = stageId ? c.stages?.find((x) => x.id === stageId) : undefined;
  const d: SectionData = (stage ? stage.sections : c.sections)[sectionKey] ?? EMPTY_SECTION;
  const base: SectionData | undefined = stage ? c.sections[sectionKey] : undefined;
  const merge = (cur: SectionData | undefined, patch: Partial<SectionData>): SectionData => {
    const x = cur ?? EMPTY_SECTION;
    return { ...x, ...patch, answers: { ...x.answers, ...(patch.answers || {}) } };
  };
  const ensure = async (patch: Partial<SectionData>) => {
    if (stageId) return patchStage(c.id, stageId, (x) => ({ ...x, sections: { ...x.sections, [sectionKey]: merge(x.sections[sectionKey], patch) } }));
    const fresh = await db.characters.get(c.id);
    await db.characters.update(c.id, { sections: { ...fresh!.sections, [sectionKey]: merge(fresh!.sections[sectionKey], patch) } });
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
            <Answer key={c.id + (stageId ?? '') + sectionKey + i} q={q} value={d.answers[i] ?? ''} placeholder={base?.answers[i]?.trim()} onSave={(v) => ensure({ answers: { [i]: v } })} />
          ))}
          {questions.length === 0 && <p className="muted">No hay preguntas en esta sección. Puedes añadirlas en Ajustes del proyecto.</p>}
        </div>
      ) : (
        <RichEditor key={c.id + (stageId ?? '') + sectionKey} value={d.free} toolbar="full" className="paper" placeholder={stage ? 'Lo que ha cambiado en esta etapa…' : 'Escribe libremente…'} onSave={(free) => ensure({ free })} />
      )}
    </div>
  );
}

function Answer({ q, value, placeholder, onSave }: { q: string; value: string; placeholder?: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  return (
    <label className="qa">
      <span>{q}</span>
      <textarea value={v} placeholder={placeholder} rows={Math.max(2, Math.min(10, v.split('\n').length + 1))} onChange={(e) => setV(e.target.value)} onBlur={() => v !== value && onSave(v)} />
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
