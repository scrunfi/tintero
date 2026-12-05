import { useMemo, useRef, useState } from 'react';
import { Modal } from './ui';
import { fmtNum } from '../lib/util';
import {
  CHAPTER_RULES, SCENE_RULES, buildStructure, guessRules, importDraft, readDraftFiles, summarize,
  type ChapterRule, type DraftPara, type SceneRule,
} from '../lib/importDraft';

/**
 * Importar un borrador de Word (.docx) o LibreOffice (.odt): detecta capítulos y escenas
 * y enseña antes cuántos salen con cada regla. Con `pid` añade los capítulos al final del proyecto;
 * sin él, crea un proyecto nuevo.
 */
export default function ImportDraftModal({ pid, onClose, onDone }: { pid?: string; onClose: () => void; onDone: (projectId: string) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [paras, setParas] = useState<DraftPara[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [ch, setCh] = useState<ChapterRule>('heading');
  const [sc, setSc] = useState<SceneRule>('separator');
  const [title, setTitle] = useState('');

  const load = async (list: File[]) => {
    if (!list.length) return;
    setError(''); setBusy(true);
    try {
      const sorted = [...list].sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }));
      const ps = await readDraftFiles(sorted);
      const g = guessRules(ps, sorted.length > 1);
      setFiles(sorted); setParas(ps); setCh(g.ch); setSc(g.sc);
      setTitle(sorted.length === 1 ? sorted[0].name.replace(/\.(docx|odt)$/i, '') : 'Borrador importado');
    } catch (e: any) {
      setError(e.message || String(e));
    }
    setBusy(false);
  };

  const structure = useMemo(() => (paras ? buildStructure(paras, ch, sc) : []), [paras, ch, sc]);
  const sum = summarize(structure);
  const chCounts = useMemo(() => (paras ? Object.fromEntries(CHAPTER_RULES.map((r) => [r.id, summarize(buildStructure(paras, r.id, sc))])) : {}), [paras, sc]);
  const scCounts = useMemo(() => (paras ? Object.fromEntries(SCENE_RULES.map((r) => [r.id, summarize(buildStructure(paras, ch, r.id))])) : {}), [paras, ch]);

  const go = async () => {
    if (!structure.length) return;
    setBusy(true);
    try {
      const id = await importDraft(structure, pid ? { projectId: pid } : { title: title.trim() || 'Borrador importado' });
      onClose();
      onDone(id);
    } catch (e: any) {
      setError(e.message || String(e));
      setBusy(false);
    }
  };

  return (
    <Modal title="Importar borrador" onClose={onClose} wide
      footer={<>
        {paras && <span className="small muted">{fmtNum(sum.chapters)} capítulos, {fmtNum(sum.scenes)} escenas y {fmtNum(sum.words)} palabras</span>}
        <span className="grow" />
        <button className="btn" onClick={onClose}>Cancelar</button>
        <button className="btn primary" disabled={!paras || !structure.length || busy} onClick={go}>{pid ? 'Añadir al proyecto' : 'Crear proyecto'}</button>
      </>}>
      <input ref={fileRef} type="file" multiple accept=".docx,.odt,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.oasis.opendocument.text" hidden
        onChange={(e) => { load(Array.from(e.target.files || [])); e.target.value = ''; }} />
      {!paras ? (
        <div className="import-drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); load(Array.from(e.dataTransfer.files)); }}>
          <p>Elige el archivo de tu borrador en Word (<strong>.docx</strong>) o LibreOffice (<strong>.odt</strong>). Desde Google Docs, Pages o Scrivener, expórtalo antes a Word.</p>
          <p className="small muted">Puedes seleccionar varios archivos a la vez (uno por capítulo): se ordenan por nombre.</p>
          <button className="btn primary" disabled={busy} onClick={() => fileRef.current?.click()}>{busy ? 'Leyendo…' : 'Elegir archivos…'}</button>
          <p className="small muted">o arrástralos aquí.</p>
          {error && <p className="danger">{error}</p>}
        </div>
      ) : (
        <div className="import-grid">
          <section>
            <p className="small muted">{files.map((f) => f.name).join(', ')} · <button className="link small" onClick={() => { setParas(null); setFiles([]); }}>Elegir otros</button></p>
            {!pid && <label className="field"><span>Título del proyecto</span><input value={title} onChange={(e) => setTitle(e.target.value)} /></label>}
            {pid && <p className="small muted">Los capítulos se añadirán al final del proyecto. Lo que ya tienes no se toca.</p>}
            <h4>¿Dónde empieza cada capítulo?</h4>
            {CHAPTER_RULES.filter((r) => r.id !== 'files' || files.length > 1).map((r) => (
              <label key={r.id} className={'import-rule' + (ch === r.id ? ' on' : '')} title={r.hint}>
                <input type="radio" name="chrule" checked={ch === r.id} onChange={() => setCh(r.id)} />
                <span className="grow">{r.name}<span className="small muted"> — {r.hint}</span></span>
                <span className="small nowrap">{chCounts[r.id]?.chapters ?? 0} cap.</span>
              </label>
            ))}
            <h4>¿Cómo se separan las escenas?</h4>
            {SCENE_RULES.map((r) => (
              <label key={r.id} className={'import-rule' + (sc === r.id ? ' on' : '')} title={r.hint}>
                <input type="radio" name="scrule" checked={sc === r.id} onChange={() => setSc(r.id)} />
                <span className="grow">{r.name}<span className="small muted"> — {r.hint}</span></span>
                <span className="small nowrap">{scCounts[r.id]?.scenes ?? 0} esc.</span>
              </label>
            ))}
            {error && <p className="danger">{error}</p>}
          </section>
          <section>
            <h4>Vista previa</h4>
            <div className="import-preview">
              {structure.length === 0 && <p className="muted">No se ha encontrado texto.</p>}
              {structure.map((c, i) => (
                <div key={i} className="import-ch">
                  <strong>{c.title}</strong>
                  <span className="small muted"> · {c.scenes.length} escena{c.scenes.length === 1 ? '' : 's'} · {fmtNum(c.scenes.reduce((a, s) => a + s.words, 0))} pal.</span>
                  <div className="small muted clamp2">{c.scenes[0]?.html.replace(/<[^>]+>/g, ' ').slice(0, 160)}</div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </Modal>
  );
}
