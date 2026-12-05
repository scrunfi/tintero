import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import type { Editor } from '@tiptap/react';
import { db, type Project, type Scene, type Snapshot } from '../db';
import { useChapters, useCharacters, useParts, usePid, usePlaces, useProject, useScenes, useStats, useStrands, useThings } from '../hooks';
import { saveSceneContent, sortManuscript } from '../lib/data';
import { trashScene } from '../lib/trash';
import { POV_MODES, STATUS } from '../lib/constants';
import { fmtDate, fmtNum, stripHtml, todayStr, uid, wordsOfHtml } from '../lib/util';
import RichEditor, { listComments, removeComment, updateComment, type CommentInfo } from '../components/RichEditor';
import RefViewer from '../components/RefViewer';
import Diff from '../components/Diff';
import { AdvancedMenu, ChipSelect, EditableTitle, Modal, Progress, PromptModal, TextField } from '../components/ui';
import { clampZoom, useSettings } from '../settings';
import { SprintStartModal } from '../components/Sprint';
import { ConvertModal } from '../components/Convert';
import { styleCounts, LONG_SENTENCE, REPEAT_WINDOW } from '../components/styleCheck';
import { readBlocks, stopReading, ttsSupported } from '../lib/tts';

type Panel = '' | 'detalles' | 'comentarios' | 'instantaneas' | 'referencia' | 'notas';

export default function SceneEditor() {
  const pid = usePid();
  const { sid } = useParams();
  const nav = useNavigate();
  const p = useProject(pid);
  const scene = useLiveQuery(() => db.scenes.get(sid!), [sid]);
  const chapters = useChapters(pid);
  const parts = useParts(pid);
  const all = useScenes(pid);
  const stats = useStats(pid);
  const { s: st, set } = useSettings();
  const [panel, setPanel] = useState<Panel>(() => (localStorage.getItem('tintero.panel') as Panel) ?? 'detalles');
  const [focus, setFocus] = useState(false);
  const [words, setWords] = useState(0);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [comments, setComments] = useState<CommentInfo[]>([]);
  const [sprintOpen, setSprintOpen] = useState(false);
  const [reading, setReading] = useState(false);
  const [, setStyleTick] = useState(0);
  const readEl = useRef<HTMLElement | null>(null);
  const zoomRef = useRef(st.editorZoom || 100);
  zoomRef.current = st.editorZoom || 100;
  const zoomBy = (d: number) => set({ editorZoom: clampZoom(zoomRef.current + d) });
  // Ctrl + rueda del ratón (o pellizco en el trackpad) sobre el texto cambia su tamaño.
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const wheelAcc = useRef(0);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      wheelAcc.current += e.deltaY;
      if (Math.abs(wheelAcc.current) >= 40) { zoomBy(wheelAcc.current < 0 ? 10 : -10); wheelAcc.current = 0; }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  });
  const startWords = useRef<number | null>(null);
  const lastAuto = useRef(Date.now());

  useEffect(() => { startWords.current = null; lastAuto.current = Date.now(); }, [sid]);

  // Lectura en voz alta: se detiene al cambiar de escena o salir.
  const clearReadMark = () => { readEl.current?.classList.remove('tts-reading'); readEl.current = null; };
  const stopRead = () => { stopReading(); clearReadMark(); setReading(false); };
  useEffect(() => stopRead, [sid]);
  const startRead = () => {
    if (!editor) return;
    const blocks: { text: string; pos: number }[] = [];
    editor.state.doc.descendants((node, pos) => {
      if (node.isTextblock) { blocks.push({ text: node.textContent, pos }); return false; }
      return true;
    });
    if (!blocks.some((b) => b.text.trim())) return;
    // Empezar en el párrafo del cursor si no está al principio ni al final
    const { from } = editor.state.selection;
    let start = blocks.findIndex((b, i) => from >= b.pos && (i === blocks.length - 1 || from < blocks[i + 1].pos));
    if (start < 0 || from >= editor.state.doc.content.size - 2) start = 0;
    setReading(true);
    readBlocks(blocks.map((b) => b.text), start, {
      voice: st.ttsVoice, rate: st.ttsRate,
      onBlock: (i) => {
        clearReadMark();
        const el = editor.view.nodeDOM(blocks[i].pos) as HTMLElement | null;
        if (el?.classList) { el.classList.add('tts-reading'); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); readEl.current = el; }
      },
      onEnd: () => { clearReadMark(); setReading(false); },
    });
  };
  const styleOpts = { enabled: st.styleCheck, adverbs: st.styleAdverbs, weak: st.styleWeak, repeats: st.styleRepeats, long: st.styleLong };
  useEffect(() => { if (scene && startWords.current === null) startWords.current = scene.words; }, [scene]);
  useEffect(() => { try { localStorage.setItem('tintero.panel', panel); } catch { /* */ } }, [panel]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'e') { e.preventDefault(); setFocus((f) => !f); }
      // Tamaño del texto: Ctrl + / Ctrl − / Ctrl 0
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') { e.preventDefault(); zoomBy(10); }
        else if (e.key === '-' || e.code === 'NumpadSubtract') { e.preventDefault(); zoomBy(-10); }
        else if (e.key === '0' || e.code === 'Numpad0') { e.preventDefault(); set({ editorZoom: 100 }); }
      }
      if (e.key === 'Escape' && focus) setFocus(false);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [focus]);

  // Pantalla completa solo si el usuario lo pide, y solo la deshacemos si la activamos nosotros.
  const ownFs = useRef(false);
  useEffect(() => {
    if (focus && st.focusFullscreen && !document.fullscreenElement && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().then(() => { ownFs.current = true; }).catch(() => {});
    }
    if (!focus && ownFs.current) {
      ownFs.current = false;
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    }
  }, [focus]);
  useEffect(() => {
    const onFs = () => { if (!document.fullscreenElement) ownFs.current = false; window.dispatchEvent(new Event('resize')); };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  if (scene === undefined || !p) return null;
  if (scene === null) return <div className="page pad">Escena no encontrada. <Link to={`/p/${pid}/capitulos`}>Volver a capítulos</Link></div>;

  const ch = chapters.find((c) => c.id === scene.chapterId);
  const flat = sortManuscript(parts, chapters, all).flatMap((x) => x.scenes);
  const idx = flat.findIndex((x) => x.id === scene.id);
  const prev = flat[idx - 1];
  const next = flat[idx + 1];
  const up = (patch: Partial<Scene>) => db.scenes.update(scene.id, { ...patch, updatedAt: Date.now() });
  const today = stats.find((x) => x.date === todayStr())?.words ?? 0;
  const session = words - (startWords.current ?? words);

  const onTick = () => {
    if (editor) setComments(listComments(editor));
    if (st.styleCheck) setStyleTick((n) => n + 1);
    if (st.autoSnapshotMinutes && Date.now() - lastAuto.current > st.autoSnapshotMinutes * 60000) {
      lastAuto.current = Date.now();
      db.scenes.get(scene.id).then((cur) => cur && db.snapshots.add({ id: uid(), projectId: pid, sceneId: scene.id, title: 'Automática', content: cur.content, words: cur.words, createdAt: Date.now() }));
    }
  };

  const zoom = st.editorZoom || 100;
  const pageStyle = { '--ed-font': `'${st.editorFont}', Georgia, serif`, '--ed-size': (st.fontSize * zoom) / 100 + 'px', '--ed-lh': st.lineHeight, '--ed-width': st.fullWidth ? '100%' : st.pageWidth + 'px' } as React.CSSProperties;

  const editorEl = (
    <RichEditor
      key={scene.id}
      value={scene.content}
      toolbar={focus ? 'none' : 'full'}
      className={'manuscript' + (st.indent ? ' indent' : '')}
      placeholder="Empieza a escribir tu escena…"
      spellcheck={st.spellcheck}
      typewriter={st.typewriter}
      paragraphFocus={st.paragraphFocus}
      styleCheck={styleOpts}
      smartQuotes={!!p.smartQuotes}
      onSave={(html) => saveSceneContent(scene, html)}
      onWords={setWords}
      onEditor={(e) => { setEditor(e); setComments(listComments(e)); }}
      onChangeTick={onTick}
      autofocus
    />
  );

  if (focus) {
    return (
      <div className="focus-mode" style={{ ...pageStyle, ...(st.focusBackground ? { backgroundImage: `url(${st.focusBackground})` } : {}) }}>
        <div className="focus-top">
          <span>{scene.title}</span>
          <span className="grow" />
          <button className="btn small" onClick={() => setSprintOpen(true)}>⏱ Sprint</button>
          <label className="check small"><input type="checkbox" checked={st.typewriter} onChange={(e) => set({ typewriter: e.target.checked })} /> Máquina de escribir</label>
          <label className="check small"><input type="checkbox" checked={st.paragraphFocus} onChange={(e) => set({ paragraphFocus: e.target.checked })} /> Foco en párrafo</label>
          <label className="check small"><input type="checkbox" checked={st.fullWidth} onChange={(e) => set({ fullWidth: e.target.checked })} /> Todo el ancho</label>
          <label className="check small" title="Ocultar también la barra del navegador o de la ventana"><input type="checkbox" checked={st.focusFullscreen} onChange={(e) => {
            set({ focusFullscreen: e.target.checked });
            if (e.target.checked && !document.fullscreenElement) document.documentElement.requestFullscreen?.().then(() => { ownFs.current = true; }).catch(() => {});
            if (!e.target.checked && ownFs.current && document.fullscreenElement) { ownFs.current = false; document.exitFullscreen().catch(() => {}); }
          }} /> Pantalla completa</label>
          <button className="btn small" onClick={() => setFocus(false)}>Salir (Esc)</button>
        </div>
        <div className="focus-scroll scroll-y" ref={scrollRef}>{editorEl}</div>
        {sprintOpen && <SprintStartModal pid={pid} onClose={() => setSprintOpen(false)} />}
        <div className="focus-bottom">
          {fmtNum(words)} palabras{scene.wordTarget ? ` / ${fmtNum(scene.wordTarget)}` : ''} · sesión {session >= 0 ? '+' : ''}{fmtNum(session)} · hoy {fmtNum(today)}{p.dailyGoal ? ` / ${fmtNum(p.dailyGoal)}` : ''}
          {p.dailyGoal > 0 && <Progress value={today} max={p.dailyGoal} />}
        </div>
      </div>
    );
  }

  const tab = (k: Panel, label: string, n?: number) => (
    <button className={panel === k ? 'on' : ''} onClick={() => setPanel(panel === k ? '' : k)}>{label}{n ? ` (${n})` : ''}</button>
  );

  return (
    <div className="page full scene-page">
      <div className="page-bar">
        <div className="crumbs">
          <Link to={`/p/${pid}/capitulos/${ch?.id}`} className="crumb">‹ {ch?.title}</Link>
          <EditableTitle value={scene.title} onSave={(title) => up({ title })} className="h3" />
        </div>
        <span className="grow" />
        <select className="status-sel" value={scene.status} style={{ borderColor: STATUS[scene.status].color }} onChange={(e) => up({ status: e.target.value as any })}>
          {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}
        </select>
        <div className="word-box" title="Palabras de la escena · escritas en esta sesión · escritas hoy">
          <strong>{fmtNum(words)}</strong>{scene.wordTarget ? ` / ${fmtNum(scene.wordTarget)}` : ''} pal.
          <span className="muted small"> · sesión {session >= 0 ? '+' : ''}{fmtNum(session)} · hoy {fmtNum(today)}</span>
          {scene.wordTarget > 0 && <Progress value={words} max={scene.wordTarget} />}
        </div>
        <button className="btn" title="Escena anterior" disabled={!prev} onClick={() => prev && nav(`/p/${pid}/escena/${prev.id}`)}>‹</button>
        <button className="btn" title="Escena siguiente" disabled={!next} onClick={() => next && nav(`/p/${pid}/escena/${next.id}`)}>›</button>
        <button className="btn" title="Sprint de escritura: escribe durante un tiempo fijo" onClick={() => setSprintOpen(true)}>⏱ Sprint</button>
        {ttsSupported() && (reading
          ? <button className="btn on" title="Detener la lectura" onClick={stopRead}>■ Detener</button>
          : <button className="btn" title="Leer en voz alta desde el párrafo del cursor" onClick={startRead}>🔊 Leer</button>)}
        <button className={'btn' + (st.styleCheck ? ' on' : '')} title="Revisión de estilo: marca adverbios, muletillas, repeticiones y frases largas" onClick={() => set({ styleCheck: !st.styleCheck })}>Aa Estilo</button>
        <button className="btn primary" title="Modo concentración (Ctrl+Mayús+E)" onClick={() => setFocus(true)}>⛶ Concentración</button>
      </div>
      <SceneGlance scene={scene} pid={pid} p={p} onOpen={() => setPanel('detalles')} zoom={zoom} onZoom={zoomBy} onZoomReset={() => set({ editorZoom: 100 })} />
      {st.styleCheck && <StyleLegendInner editor={editor} />}
      <div className="scene-body">
        <div className="editor-scroll scroll-y" style={pageStyle} ref={scrollRef}>
          <WidthFrame>{editorEl}</WidthFrame>
        </div>
        {panel && (
          <aside className="inspector scroll-y">
            {panel === 'detalles' && <Details key={scene.id} scene={scene} pid={pid} p={p} up={up} prevEnd={prev?.timeEnd || undefined} onDelete={async () => {
              if (!confirm('¿Mover esta escena a la papelera?')) return;
              await trashScene(scene.id);
              nav(`/p/${pid}/capitulos/${scene.chapterId}`);
            }} />}
            {panel === 'notas' && <>
              <h4>Notas de la escena</h4>
              <RichEditor key={scene.id + 'n'} value={scene.notes} placeholder="Ideas, pendientes, cosas por investigar…" onSave={(notes) => up({ notes })} />
            </>}
            {panel === 'comentarios' && <Comments editor={editor} comments={comments} refresh={() => editor && setComments(listComments(editor))} />}
            {panel === 'instantaneas' && <Snapshots scene={scene} pid={pid} />}
            {panel === 'referencia' && <RefViewer pid={pid} exclude={scene.id} />}
          </aside>
        )}
        {sprintOpen && <SprintStartModal pid={pid} onClose={() => setSprintOpen(false)} />}
        <div className="inspector-tabs">
          {tab('detalles', 'Detalles')}
          {tab('notas', 'Notas')}
          {tab('comentarios', 'Comentarios', comments.length)}
          {tab('instantaneas', 'Instantáneas')}
          {tab('referencia', 'Referencia')}
        </div>
      </div>
    </div>
  );
}

const fmtWhen = (t: string) => {
  const d = new Date(t);
  if (!t || isNaN(+d)) return t;
  return d.toLocaleString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

/** «La escena de un vistazo»: PDV, fecha, lugar, personajes, objetos, hilos y etiqueta, siempre visibles. */
function SceneGlance({ scene, pid, p, onOpen, zoom, onZoom, onZoomReset }: { scene: Scene; pid: string; p: Project; onOpen: () => void; zoom: number; onZoom: (d: number) => void; onZoomReset: () => void }) {
  const chars = useCharacters(pid);
  const places = usePlaces(pid);
  const things = useThings(pid);
  const strands = useStrands(pid);
  const names = (list: { id: string; name: string }[], ids: string[]) => ids.map((id) => list.find((x) => x.id === id)?.name).filter(Boolean) as string[];
  const pov = chars.find((c) => c.id === scene.povId);
  const locs = names(places, scene.locationIds);
  const cs = names(chars, scene.characterIds);
  const os = names(things, scene.objectIds);
  const hs = strands.filter((x) => scene.strandIds.includes(x.id));
  const label = p.labels.find((l) => l.id === scene.labelId);
  const item = (show: boolean, icon: string, text: string, title: string) => show ? <button className="glance-item" title={title} onClick={onOpen}><span>{icon}</span>{text}</button> : null;
  const empty = !pov && !scene.time && !locs.length && !cs.length && !os.length && !hs.length && !label;
  return (
    <div className="scene-glance">
      {empty && <button className="glance-item muted" onClick={onOpen}>Sin detalles todavía: añade punto de vista, fecha, lugar, personajes… en el panel «Detalles»</button>}
      {item(!!pov, '👁', pov?.name + (scene.povMode ? ` · ${POV_MODES[scene.povMode]}` : ''), 'Punto de vista')}
      {item(!!scene.time, '🕑', fmtWhen(scene.time) + (scene.timeEnd ? ' → ' + fmtWhen(scene.timeEnd) : ''), 'Fecha y hora')}
      {item(locs.length > 0, '⌂', locs[0] + (locs.length > 1 ? ` +${locs.length - 1}` : ''), 'Lugares: ' + locs.join(', '))}
      {item(cs.length > 0, '👤', String(cs.length), 'Personajes: ' + cs.join(', '))}
      {item(os.length > 0, '◆', String(os.length), 'Objetos: ' + os.join(', '))}
      {item(hs.length > 0, '🧵', String(hs.length), 'Hilos narrativos: ' + hs.map((x) => x.name).join(', '))}
      {hs.length > 0 && <span className="glance-dots">{hs.map((x) => <i key={x.id} className="dot" style={{ background: x.color }} title={x.name} />)}</span>}
      {label && <span className="glance-item static" title="Etiqueta"><i className="dot" style={{ background: label.color }} />{label.name}</span>}
      <span className="grow" />
      <span className="zoom-ctl" title="Tamaño del texto (Ctrl + / Ctrl − / Ctrl 0, o Ctrl + rueda del ratón)">
        <button onClick={() => onZoom(-10)} disabled={zoom <= 70} aria-label="Reducir texto">−</button>
        <button onClick={onZoomReset} className="zoom-n">{zoom}%</button>
        <button onClick={() => onZoom(10)} disabled={zoom >= 200} aria-label="Ampliar texto">+</button>
      </span>
    </div>
  );
}

/** Marco del editor con bordes que se arrastran para cambiar el ancho (doble clic: ancho por defecto). */
function WidthFrame({ children }: { children: React.ReactNode }) {
  const { s, set } = useSettings();
  const start = (side: 1 | -1) => (e: React.PointerEvent) => {
    e.preventDefault();
    const frame = (e.currentTarget as HTMLElement).parentElement!;
    const x0 = e.clientX;
    const w0 = frame.getBoundingClientRect().width;
    const max = (frame.parentElement?.clientWidth ?? 2000) - 16;
    const move = (ev: PointerEvent) => {
      const w = Math.round(Math.min(Math.max(w0 + 2 * side * (ev.clientX - x0), 420), Math.max(max, 420)) / 10) * 10;
      set({ pageWidth: w, fullWidth: false });
    };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); document.body.classList.remove('resizing-x'); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    document.body.classList.add('resizing-x');
  };
  const reset = () => set({ pageWidth: 760, fullWidth: false });
  const title = 'Arrastra para cambiar el ancho del texto · doble clic: ancho por defecto';
  return (
    <div className="width-frame">
      {!s.fullWidth && <div className="width-handle left" title={title} onPointerDown={start(-1)} onDoubleClick={reset} />}
      {children}
      {!s.fullWidth && <div className="width-handle right" title={title} onPointerDown={start(1)} onDoubleClick={reset} />}
    </div>
  );
}

function StyleLegendInner({ editor }: { editor: Editor | null }) {
  const { s, set } = useSettings();
  const c = styleCounts(editor);
  const item = (k: 'styleAdverbs' | 'styleWeak' | 'styleRepeats' | 'styleLong', cls: string, label: string, n: number, title: string) => (
    <label className="check small" title={title}><input type="checkbox" checked={s[k]} onChange={(e) => set({ [k]: e.target.checked })} /> <span className={cls}>{label}</span> <span className="muted">{s[k] ? n : ''}</span></label>
  );
  return (
    <div className="style-legend">
      {item('styleAdverbs', 'st-adv', 'Adverbios en -mente', c.adverbs, 'Muchos adverbios en -mente suelen indicar verbos débiles')}
      {item('styleWeak', 'st-weak', 'Palabras débiles', c.weak, 'Muletillas y palabras poco precisas: muy, algo, de repente, empezó a, parecía…')}
      {item('styleRepeats', 'st-rep', 'Repeticiones', c.repeats, `La misma palabra a menos de ${REPEAT_WINDOW} palabras de distancia`)}
      {item('styleLong', 'st-long', 'Frases largas', c.long, `Frases de más de ${LONG_SENTENCE} palabras`)}
      <span className="small muted">Pasa el ratón por encima de lo marcado para ver por qué.</span>
    </div>
  );
}

/**
 * Campo de fecha y hora con estado propio: si se repintara con el valor guardado en cada
 * pulsación, el navegador reiniciaría el segmento que se está escribiendo (p. ej. los minutos).
 * Si no hay valor muestra `fallback` en gris, sin guardarlo hasta que el usuario lo cambie.
 */
function DateTimeInput({ value, fallback, onSave }: { value: string; fallback?: string; onSave: (v: string) => void }) {
  const [local, setLocal] = useState(value || fallback || '');
  const editing = useRef(false);
  useEffect(() => { if (!editing.current) setLocal(value || fallback || ''); }, [value, fallback]);
  const isDefault = !value && !!fallback && local === fallback;
  return <>
    <input type="datetime-local" value={local} style={isDefault ? { color: 'var(--muted)' } : undefined}
      title={isDefault ? 'Propuesto: fin de la escena anterior' : undefined}
      onFocus={() => { editing.current = true; }}
      onBlur={() => { editing.current = false; if (local !== value && !isDefault) onSave(local); }}
      onChange={(e) => { setLocal(e.target.value); onSave(e.target.value); }} />
    {isDefault && <button type="button" className="link small" style={{ alignSelf: 'flex-start' }} title="Guardar el fin de la escena anterior como valor de este campo"
      onClick={(e) => { e.preventDefault(); onSave(fallback!); }}>Usar esta fecha</button>}
  </>;
}

function Details({ scene, pid, p, up, onDelete, prevEnd }: { scene: Scene; pid: string; p: Project; up: (p: Partial<Scene>) => void; onDelete: () => void; prevEnd?: string }) {
  const chars = useCharacters(pid);
  const places = usePlaces(pid);
  const things = useThings(pid);
  const strands = useStrands(pid);
  const [kw, setKw] = useState('');
  const allKw = [...new Set((useScenes(pid)).flatMap((s) => s.keywords || []))];
  return (
    <div className="details">
      <TextField label="Sinopsis" multiline value={scene.synopsis} onSave={(synopsis) => up({ synopsis })} placeholder="De qué trata esta escena (aparece en el tablero de corcho)" />
      <label className="field"><span>Etiqueta</span>
        <select value={scene.labelId} onChange={(e) => up({ labelId: e.target.value })}>
          <option value="">— Sin etiqueta —</option>{p.labels.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
      </label>
      <div className="field"><span>Punto de vista</span>
        <div className="row tight">
          <select value={scene.povId} onChange={(e) => up({ povId: e.target.value })}>
            <option value="">— Personaje —</option>{chars.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select value={scene.povMode} onChange={(e) => up({ povMode: e.target.value as any })}>
            {Object.entries(POV_MODES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
      </div>
      <div className="field"><span>Personajes en escena</span><ChipSelect options={chars.map((c) => ({ id: c.id, label: c.name, color: c.color }))} value={scene.characterIds} onChange={(characterIds) => up({ characterIds })} /></div>
      <div className="field"><span>Lugares</span><ChipSelect options={places.map((c) => ({ id: c.id, label: c.name }))} value={scene.locationIds} onChange={(locationIds) => up({ locationIds })} /></div>
      <div className="field"><span>Objetos</span><ChipSelect options={things.map((c) => ({ id: c.id, label: c.name }))} value={scene.objectIds} onChange={(objectIds) => up({ objectIds })} /></div>
      <div className="field"><span>Hilos narrativos</span><ChipSelect options={strands.map((c) => ({ id: c.id, label: c.name, color: c.color }))} value={scene.strandIds} onChange={(strandIds) => up({ strandIds })} /></div>
      <div className="grid2 tight">
        <label className="field"><span>Fecha y hora (inicio)</span><DateTimeInput value={scene.time} fallback={prevEnd} onSave={(time) => up({ time })} /></label>
        <label className="field"><span>Fin (opcional)</span><DateTimeInput value={scene.timeEnd} fallback={prevEnd} onSave={(timeEnd) => up({ timeEnd })} /></label>
      </div>
      {prevEnd && (!scene.time || !scene.timeEnd) && <p className="small muted">En gris: fin de la escena anterior, propuesto por defecto. Se guarda al pulsar «Usar esta fecha» o al cambiarlo.</p>}
      <div className="field"><span>Palabras clave</span>
        <div className="chips">
          {(scene.keywords || []).map((k) => <span key={k} className="chip">{k}<button onClick={() => up({ keywords: scene.keywords.filter((x) => x !== k) })}>×</button></span>)}
          <input list="kw-list" className="chip-add" value={kw} placeholder="Añadir…" onChange={(e) => setKw(e.target.value)} onKeyDown={(e) => {
            if (e.key === 'Enter' && kw.trim()) { up({ keywords: [...new Set([...(scene.keywords || []), kw.trim()])] }); setKw(''); }
          }} />
          <datalist id="kw-list">{allKw.map((k) => <option key={k} value={k} />)}</datalist>
        </div>
      </div>
      <div className="field"><span>Tensión dramática: {scene.tension ? `${scene.tension}/10` : 'sin valorar'}</span>
        <div className="row tight">
          <input type="range" className="grow" min={0} max={10} step={1} value={scene.tension || 0} onChange={(e) => up({ tension: +e.target.value })} aria-label="Tensión dramática de 0 a 10" />
          {!!scene.tension && <button className="link small" onClick={() => up({ tension: 0 })}>Quitar</button>}
        </div>
        <span className="small muted">Se dibuja en Análisis → Tensión para ver el ritmo de la novela.</span>
      </div>
      <label className="field"><span>Objetivo de palabras de la escena</span><input type="number" min={0} step={100} value={scene.wordTarget || ''} onChange={(e) => up({ wordTarget: +e.target.value })} /></label>
      <label className="check"><input type="checkbox" checked={scene.include} onChange={(e) => up({ include: e.target.checked })} /> Incluir al exportar el manuscrito</label>
      <p className="small muted">Creada {fmtDate(scene.createdAt)} · modificada {fmtDate(scene.updatedAt)}</p>
      <ConvertButton pid={pid} id={scene.id} />
      <button className="btn danger small" onClick={onDelete}>Eliminar escena</button>
    </div>
  );
}

function Comments({ editor, comments, refresh }: { editor: Editor | null; comments: CommentInfo[]; refresh: () => void }) {
  const [edit, setEdit] = useState<CommentInfo | null>(null);
  return (
    <div>
      <h4>Comentarios</h4>
      <p className="small muted">Selecciona texto y pulsa 💬 en la barra de herramientas para añadir un comentario. No se incluyen al exportar.</p>
      {comments.length === 0 && <p className="muted">No hay comentarios en esta escena.</p>}
      {comments.map((c) => (
        <div key={c.cid} className="comment-card" onClick={() => { editor?.chain().focus().setTextSelection(c.from).scrollIntoView().run(); }}>
          <div className="comment-excerpt">«{c.excerpt.slice(0, 80)}{c.excerpt.length > 80 ? '…' : ''}»</div>
          <div>{c.text}</div>
          <div className="row tight">
            <button className="link small" onClick={(e) => { e.stopPropagation(); setEdit(c); }}>Editar</button>
            <button className="link small danger" onClick={(e) => { e.stopPropagation(); if (editor) { removeComment(editor, c.cid); refresh(); } }}>Resolver / borrar</button>
          </div>
        </div>
      ))}
      {edit && <PromptModal title="Editar comentario" label="Comentario" initial={edit.text} onClose={() => setEdit(null)} onSubmit={(t) => { if (editor) { updateComment(editor, edit.cid, t); refresh(); } }} />}
    </div>
  );
}

function Snapshots({ scene, pid }: { scene: Scene; pid: string }) {
  const snaps = useLiveQuery(() => db.snapshots.where('sceneId').equals(scene.id).reverse().sortBy('createdAt'), [scene.id]) ?? [];
  const [naming, setNaming] = useState(false);
  const [view, setView] = useState<Snapshot | null>(null);
  const [renaming, setRenaming] = useState<Snapshot | null>(null);
  const take = (title: string) => db.snapshots.add({ id: uid(), projectId: pid, sceneId: scene.id, title, content: scene.content, words: scene.words, createdAt: Date.now() });
  const restore = async (s: Snapshot) => {
    if (!confirm('¿Restaurar esta instantánea? Se guardará una instantánea del texto actual antes de sustituirlo.')) return;
    const cur = (await db.scenes.get(scene.id))!;
    await db.snapshots.add({ id: uid(), projectId: pid, sceneId: scene.id, title: 'Antes de restaurar', content: cur.content, words: cur.words, createdAt: Date.now() });
    await saveSceneContent(cur, s.content);
    setView(null);
  };
  return (
    <div>
      <h4>Instantáneas</h4>
      <p className="small muted">Guarda versiones de la escena para poder volver atrás o comparar revisiones.</p>
      <button className="btn primary small" onClick={() => setNaming(true)}>📸 Tomar instantánea</button>
      <div className="snap-list">
        {snaps.map((s) => (
          <div key={s.id} className="snap">
            <div className="grow" onClick={() => setView(s)}>
              <strong>{s.title}</strong>
              <div className="small muted">{fmtDate(s.createdAt)} · {fmtNum(s.words)} pal.</div>
            </div>
            <button className="icon-btn" title="Cambiar el nombre (p. ej. «Primer borrador»)" onClick={() => setRenaming(s)}>✎</button>
            <button className="icon-btn danger" title="Eliminar" onClick={() => confirm('¿Eliminar la instantánea?') && db.snapshots.delete(s.id)}>🗑</button>
          </div>
        ))}
      </div>
      {naming && <PromptModal title="Nueva instantánea" label="Nombre" initial={`Revisión ${snaps.length + 1}`} onClose={() => setNaming(false)} onSubmit={take} />}
      {renaming && <PromptModal title="Nombre de la instantánea" label="Nombre" initial={renaming.title} onClose={() => setRenaming(null)} onSubmit={(title) => db.snapshots.update(renaming.id, { title })} />}
      {view && <SnapshotView snap={view} snaps={snaps} current={scene.content} onClose={() => setView(null)} onRestore={(x) => restore(x)} />}
    </div>
  );
}

function SnapshotView({ snap, snaps, current, onClose, onRestore }: { snap: Snapshot; snaps: Snapshot[]; current: string; onClose: () => void; onRestore: (s: Snapshot) => void }) {
  // '' = no comparar · 'actual' = texto actual · id = otra instantánea
  const [against, setAgainst] = useState('');
  const other = snaps.find((x) => x.id === against);
  // La más antigua siempre a la izquierda / tachada.
  const [older, newer] = other && other.createdAt > snap.createdAt ? [snap, other] : other ? [other, snap] : [snap, null];
  return (
    <Modal title={`${snap.title} — ${fmtDate(snap.createdAt)}`} onClose={onClose} wide
      footer={<>
        <label className="field inline"><span>Comparar con</span>
          <select value={against} onChange={(e) => setAgainst(e.target.value)}>
            <option value="">— No comparar —</option>
            <option value="actual">El texto actual</option>
            {snaps.filter((x) => x.id !== snap.id).map((x) => <option key={x.id} value={x.id}>{x.title} · {fmtDate(x.createdAt)}</option>)}
          </select>
        </label>
        <span className="grow" /><button className="btn" onClick={onClose}>Cerrar</button>
        {other && <button className="btn" title={`Hacer que «${other.title}» sea el texto actual de la escena`} onClick={() => onRestore(other)}>Restaurar «{other.title}»</button>}
        <button className="btn primary" onClick={() => onRestore(snap)}>Restaurar esta versión</button>
      </>}>
      {against === 'actual' ? <Diff a={stripHtml(snap.content)} b={stripHtml(current)} oldLabel={`«${snap.title}»`} />
        : other && newer ? <Diff a={stripHtml(older.content)} b={stripHtml(newer.content)} oldLabel={`«${older.title}»`} newLabel={`«${newer.title}»`} />
        : <div className="prose snap-view" dangerouslySetInnerHTML={{ __html: snap.content || '<p><em>(vacía)</em></p>' }} />}
    </Modal>
  );
}


function ConvertButton({ pid, id }: { pid: string; id: string }) {
  const [open, setOpen] = useState(false);
  return <>
    <AdvancedMenu small items={[{ label: '⇄ Convertir en capítulo o parte…', title: 'Por si la creaste en el nivel equivocado', onClick: () => setOpen(true) }]} />
    {open && <ConvertModal pid={pid} kind="scene" id={id} onClose={() => setOpen(false)} />}
  </>;
}
