import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import {
  chapterIsEmpty, chapterToPart, chapterToScene, chaptersInOrder, LEVEL_NAME, partToChapter, partToScene,
  sceneIsEmpty, sceneToChapter, sceneToPart, type Level,
} from '../lib/convert';
import { Modal } from './ui';

/** Diálogo para convertir una parte, un capítulo o una escena en otro nivel de la estructura. */
export function ConvertModal({ pid, kind, id, onClose }: { pid: string; kind: Level; id: string; onClose: () => void }) {
  const nav = useNavigate();
  const targets = (['part', 'chapter', 'scene'] as Level[]).filter((l) => l !== kind);
  const [to, setTo] = useState<Level>(targets[kind === 'part' ? 0 : kind === 'chapter' ? 1 : 0]);
  const [withFollowing, setWithFollowing] = useState(true);
  // Por defecto no se conserva el elemento si está vacío (lo normal al corregir un error); si tiene texto, siempre se conserva.
  const [keep, setKeep] = useState(false);
  const [merge, setMerge] = useState(true);
  const [chScenes, setChScenes] = useState<'chapters' | 'keep' | 'drop'>('chapters');
  const [children, setChildren] = useState<'scenes' | 'keep'>('scenes');
  const [target, setTarget] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const info = useLiveQuery(async () => {
    const chapters = await chaptersInOrder(pid);
    if (kind === 'scene') {
      const s = await db.scenes.get(id);
      if (!s) return null;
      const sibl = (await db.scenes.where('chapterId').equals(s.chapterId).toArray()).sort((a, b) => a.order - b.order);
      const ch = chapters.find((c) => c.id === s.chapterId);
      const group = chapters.filter((c) => (c.partId ?? null) === (ch?.partId ?? null));
      return {
        title: s.title, chapters, empty: sceneIsEmpty(s),
        followingScenes: sibl.length - 1 - sibl.findIndex((x) => x.id === id),
        followingChapters: group.length - 1 - group.findIndex((c) => c.id === s.chapterId),
        sceneCount: 1, childCount: 0,
      };
    }
    if (kind === 'chapter') {
      const c = await db.chapters.get(id);
      if (!c) return null;
      const group = chapters.filter((x) => (x.partId ?? null) === (c.partId ?? null));
      return {
        title: c.title, chapters, empty: await chapterIsEmpty(c),
        followingScenes: 0, followingChapters: group.length - 1 - group.findIndex((x) => x.id === id),
        sceneCount: await db.scenes.where('chapterId').equals(id).count(), childCount: 0,
      };
    }
    const p = await db.parts.get(id);
    if (!p) return null;
    return { title: p.title, chapters, empty: true, followingScenes: 0, followingChapters: 0, sceneCount: 0, childCount: chapters.filter((c) => c.partId === id).length };
  }, [pid, kind, id]);

  // Destino por defecto para «… en escena»: el capítulo anterior en el manuscrito (o el siguiente).
  useEffect(() => {
    if (!info || target) return;
    const list = info.chapters;
    if (kind === 'chapter') {
      const i = list.findIndex((c) => c.id === id);
      setTarget((list[i - 1] ?? list[i + 1])?.id ?? '');
    } else if (kind === 'part') {
      const first = list.findIndex((c) => c.partId === id);
      setTarget((first > 0 ? list[first - 1] : list[0])?.id ?? '');
    }
  }, [info, kind, id, target]);

  if (info === undefined) return null;
  if (info === null) return <Modal title="Convertir" onClose={onClose}><p>Este elemento ya no existe.</p></Modal>;

  const name = LEVEL_NAME[kind];
  const needsTarget = to === 'scene';
  const targetOptions = info.chapters.filter((c) => !(kind === 'chapter' && c.id === id));
  const canRun = !busy && (!needsTarget || !!target);
  const followingText = [
    info.followingScenes > 0 && `${info.followingScenes} ${info.followingScenes === 1 ? 'escena' : 'escenas'}`,
    info.followingChapters > 0 && `${info.followingChapters} ${info.followingChapters === 1 ? 'capítulo' : 'capítulos'}`,
  ].filter(Boolean).join(' y ');

  const run = async () => {
    setBusy(true); setError('');
    try {
      if (kind === 'scene' && to === 'chapter') nav(`/p/${pid}/capitulos/${await sceneToChapter(id, { withFollowing })}`);
      else if (kind === 'scene' && to === 'part') { await sceneToPart(id, { withFollowing, keepScene: keep || !info.empty }); nav(`/p/${pid}/capitulos`); }
      else if (kind === 'chapter' && to === 'scene') nav(`/p/${pid}/escena/${await chapterToScene(id, { targetChapterId: target, merge })}`);
      else if (kind === 'chapter' && to === 'part') { await chapterToPart(id, { withFollowing, scenes: chScenes === 'drop' && !info.empty ? 'keep' : chScenes }); nav(`/p/${pid}/capitulos`); }
      else if (kind === 'part' && to === 'chapter') nav(`/p/${pid}/capitulos/${await partToChapter(id, { children })}`);
      else if (kind === 'part' && to === 'scene') nav(`/p/${pid}/escena/${await partToScene(id, { targetChapterId: target })}`);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  return (
    <Modal title={`Convertir ${name} «${info.title || 'Sin título'}»`} onClose={onClose} footer={<>
      <button className="btn" onClick={onClose}>Cancelar</button>
      <button className="btn primary" disabled={!canRun} onClick={run}>{busy ? 'Convirtiendo…' : `Convertir en ${LEVEL_NAME[to]}`}</button>
    </>}>
      <div className="field"><span>Convertir en</span>
        <div className="seg">
          {targets.map((l) => <button key={l} className={to === l ? 'on' : ''} onClick={() => setTo(l)}>{LEVEL_NAME[l][0].toUpperCase() + LEVEL_NAME[l].slice(1)}</button>)}
        </div>
      </div>

      {kind === 'scene' && to === 'chapter' && <>
        <p className="hint">Se crea un capítulo nuevo, con el título de la escena, justo después del capítulo actual, y la escena pasa a él.</p>
        {info.followingScenes > 0 && <label className="check"><input type="checkbox" checked={withFollowing} onChange={(e) => setWithFollowing(e.target.checked)} /> Llevar también las {info.followingScenes} {info.followingScenes === 1 ? 'escena siguiente' : 'escenas siguientes'} del capítulo</label>}
      </>}

      {kind === 'scene' && to === 'part' && <>
        <p className="hint">Se crea una parte nueva, con el título de la escena, que empieza en este punto.</p>
        {followingText && <label className="check"><input type="checkbox" checked={withFollowing} onChange={(e) => setWithFollowing(e.target.checked)} /> Pasar a la nueva parte todo lo que viene detrás ({followingText})</label>}
        <label className="check"><input type="checkbox" checked={keep || !info.empty} disabled={!info.empty} onChange={(e) => setKeep(e.target.checked)} /> Conservar la escena como primer capítulo de la parte{!info.empty && ' (tiene texto, así que se conserva)'}</label>
      </>}

      {kind === 'chapter' && to === 'scene' && <>
        <p className="hint">El capítulo se convierte en una escena, con su título, al final del capítulo que elijas. El motivo y las notas del capítulo pasan a las notas de la escena.</p>
        <label className="field"><span>Capítulo de destino</span>
          <select value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="" disabled>Elige un capítulo…</option>
            {targetOptions.map((c) => <option key={c.id} value={c.id}>{c.partTitle ? `${c.partTitle} › ` : ''}{c.title || 'Sin título'}</option>)}
          </select>
        </label>
        {info.sceneCount > 1 && <>
          <label className="check"><input type="radio" name="merge" checked={merge} onChange={() => setMerge(true)} /> Unir sus {info.sceneCount} escenas en una sola</label>
          <label className="check"><input type="radio" name="merge" checked={!merge} onChange={() => setMerge(false)} /> Mover sus {info.sceneCount} escenas tal cual al capítulo de destino</label>
        </>}
        {!targetOptions.length && <p className="error">No hay otro capítulo donde colocar la escena. Crea uno primero.</p>}
      </>}

      {kind === 'chapter' && to === 'part' && <>
        <p className="hint">Se crea una parte nueva, con el título del capítulo, que empieza en este punto.</p>
        {info.followingChapters > 0 && <label className="check"><input type="checkbox" checked={withFollowing} onChange={(e) => setWithFollowing(e.target.checked)} /> Pasar a la nueva parte los {info.followingChapters} {info.followingChapters === 1 ? 'capítulo siguiente' : 'capítulos siguientes'}</label>}
        {info.sceneCount > 0 && <label className="check"><input type="radio" name="chscenes" checked={chScenes === 'chapters'} onChange={() => setChScenes('chapters')} /> Cada {info.sceneCount === 1 ? 'escena' : `una de sus ${info.sceneCount} escenas`} pasa a ser un capítulo de la nueva parte</label>}
        {info.sceneCount > 0 && <label className="check"><input type="radio" name="chscenes" checked={chScenes === 'keep'} onChange={() => setChScenes('keep')} /> Conservar el capítulo entero, con sus escenas, dentro de la nueva parte</label>}
        {info.empty && <label className="check"><input type="radio" name="chscenes" checked={chScenes === 'drop'} onChange={() => setChScenes('drop')} /> Eliminar el capítulo (está vacío)</label>}
      </>}

      {kind === 'part' && to === 'chapter' && <>
        <p className="hint">La parte se convierte en un capítulo con su título.</p>
        {info.childCount > 0 && <>
          <label className="check"><input type="radio" name="children" checked={children === 'scenes'} onChange={() => setChildren('scenes')} /> Sus {info.childCount} capítulos pasan a ser escenas del nuevo capítulo</label>
          <label className="check"><input type="radio" name="children" checked={children === 'keep'} onChange={() => setChildren('keep')} /> Sus {info.childCount} capítulos se quedan como capítulos, detrás del nuevo</label>
        </>}
      </>}

      {kind === 'part' && to === 'scene' && <>
        <p className="hint">La parte desaparece y se crea una escena con su título al final del capítulo que elijas.{info.childCount > 0 && ` Sus ${info.childCount} capítulos se quedan como están, en la parte anterior.`}</p>
        <label className="field"><span>Capítulo de destino</span>
          <select value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="" disabled>Elige un capítulo…</option>
            {targetOptions.map((c) => <option key={c.id} value={c.id}>{c.partTitle ? `${c.partTitle} › ` : ''}{c.title || 'Sin título'}</option>)}
          </select>
        </label>
      </>}

      <p className="small muted">Antes de convertir se guarda una versión automática del proyecto: si algo no queda como esperabas, puedes recuperarla en «Versiones».</p>
      {error && <p className="error">{error}</p>}
    </Modal>
  );
}
