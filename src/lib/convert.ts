import { db, touchProject, type Chapter, type Part, type Scene } from '../db';
import { blankScene, sortManuscript } from './data';
import { createVersion } from './versions';
import { stripHtml, uid, wordsOfHtml } from './util';

/**
 * Conversión entre niveles de la estructura: parte ⇄ capítulo ⇄ escena.
 * Antes de cada conversión se guarda una versión automática del proyecto,
 * así que cualquier error se puede deshacer desde «Versiones».
 */

export type Level = 'part' | 'chapter' | 'scene';
export const LEVEL_NAME: Record<Level, string> = { part: 'parte', chapter: 'capítulo', scene: 'escena' };

const byOrder = <T extends { order: number }>(a: T, b: T) => a.order - b.order;
const hasText = (html?: string) => !!stripHtml(html || '').trim();

async function partsOf(pid: string) { return (await db.parts.where('projectId').equals(pid).toArray()).sort(byOrder); }
async function chaptersIn(pid: string, partId: string | null) {
  return (await db.chapters.where('projectId').equals(pid).filter((c) => (c.partId ?? null) === partId).toArray()).sort(byOrder);
}
async function scenesIn(chapterId: string) { return (await db.scenes.where('chapterId').equals(chapterId).toArray()).sort(byOrder); }

async function setOrders(table: 'parts' | 'chapters' | 'scenes', ids: string[], extra: Record<string, unknown> = {}) {
  for (let i = 0; i < ids.length; i++) await (db[table] as any).update(ids[i], { order: i, ...extra });
}

/** Crea una parte justo después de `afterPartId` (o la primera si es null). */
async function insertPart(pid: string, title: string, afterPartId: string | null): Promise<Part> {
  const parts = await partsOf(pid);
  const part: Part = { id: uid(), projectId: pid, title: title || 'Nueva parte', order: 0 };
  await db.parts.add(part);
  const idx = afterPartId ? parts.findIndex((p) => p.id === afterPartId) + 1 : 0;
  const ids = parts.map((p) => p.id);
  ids.splice(idx, 0, part.id);
  await setOrders('parts', ids);
  return part;
}

/** Crea un capítulo en la parte indicada, detrás de `afterChapterId` (o al final). */
async function insertChapter(pid: string, partId: string | null, title: string, afterChapterId: string | null, fields: Partial<Chapter> = {}): Promise<Chapter> {
  const list = await chaptersIn(pid, partId);
  const ch: Chapter = { id: uid(), projectId: pid, partId, title: title || 'Nuevo capítulo', reason: '', notes: '', order: 0, createdAt: Date.now(), ...fields };
  await db.chapters.add(ch);
  const ids = list.map((c) => c.id);
  const idx = afterChapterId ? ids.indexOf(afterChapterId) + 1 : ids.length;
  ids.splice(idx > 0 ? idx : ids.length, 0, ch.id);
  await setOrders('chapters', ids);
  return ch;
}

/** Mueve escenas al final de un capítulo. */
async function appendScenes(chapterId: string, sceneIds: string[]) {
  const existing = (await scenesIn(chapterId)).map((s) => s.id).filter((id) => !sceneIds.includes(id));
  await setOrders('scenes', [...existing, ...sceneIds]);
  for (const id of sceneIds) await db.scenes.update(id, { chapterId });
}

/** Mueve capítulos al final de una parte (o fuera de partes). */
async function appendChapters(pid: string, partId: string | null, chapterIds: string[]) {
  const existing = (await chaptersIn(pid, partId)).map((c) => c.id).filter((id) => !chapterIds.includes(id));
  await setOrders('chapters', [...existing, ...chapterIds]);
  for (const id of chapterIds) await db.chapters.update(id, { partId });
}

const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))];

function chapterNotesHtml(ch: Chapter) {
  let html = '';
  if (hasText(ch.reason)) html += `<p><strong>Motivo del capítulo «${ch.title}»:</strong></p>${ch.reason}`;
  if (hasText(ch.change)) html += `<p><strong>Qué cambia en el capítulo «${ch.title}» (inicio → fin):</strong></p>${ch.change}`;
  if (hasText(ch.notes)) html += `<p><strong>Notas del capítulo «${ch.title}»:</strong></p>${ch.notes}`;
  return html;
}

/** Une varias escenas en la primera (texto, sinopsis, notas, personajes…). Las demás se borran. */
async function mergeScenes(scenes: Scene[], title: string, extraNotes = ''): Promise<Scene> {
  const [base, ...rest] = scenes;
  const all = scenes;
  const content = all.map((s) => s.content || '').filter(hasText).join('');
  const patch: Partial<Scene> = {
    title,
    content,
    words: wordsOfHtml(content),
    synopsis: all.map((s) => s.synopsis).filter((x) => x?.trim()).join('\n\n'),
    notes: all.map((s) => s.notes || '').filter(hasText).join('') + extraNotes,
    characterIds: uniq(all.flatMap((s) => s.characterIds)),
    locationIds: uniq(all.flatMap((s) => s.locationIds)),
    objectIds: uniq(all.flatMap((s) => s.objectIds)),
    strandIds: uniq(all.flatMap((s) => s.strandIds)),
    keywords: uniq(all.flatMap((s) => s.keywords)),
    povId: base.povId || all.find((s) => s.povId)?.povId || '',
    time: base.time || all.find((s) => s.time)?.time || '',
    timeEnd: [...all].reverse().find((s) => s.timeEnd)?.timeEnd || base.timeEnd,
    wordTarget: all.reduce((a, s) => a + (s.wordTarget || 0), 0),
    status: all.every((s) => s.status === 'done') ? 'done' : all.every((s) => s.status === 'todo') ? 'todo' : 'progress',
    updatedAt: Date.now(),
  };
  await db.scenes.update(base.id, patch);
  for (const s of rest) {
    // Las instantáneas de las escenas unidas pasan a la escena resultante.
    await db.snapshots.where('sceneId').equals(s.id).modify({ sceneId: base.id });
    await db.scenes.delete(s.id);
  }
  return { ...base, ...patch } as Scene;
}

/** Un capítulo «vacío»: sin texto en sus escenas ni en su motivo/notas. */
export async function chapterIsEmpty(ch: Chapter) {
  if (hasText(ch.reason) || hasText(ch.change) || hasText(ch.notes)) return false;
  const scenes = await scenesIn(ch.id);
  return scenes.every((s) => !s.words && !s.synopsis?.trim() && !hasText(s.notes));
}

export const sceneIsEmpty = (s: Scene) => !s.words && !s.synopsis?.trim() && !hasText(s.notes);

/** Si un capítulo se queda sin escenas y sin texto propio, se elimina. */
async function dropIfEmpty(chapterId: string) {
  const ch = await db.chapters.get(chapterId);
  if (!ch) return;
  if ((await db.scenes.where('chapterId').equals(chapterId).count()) === 0 && !hasText(ch.reason) && !hasText(ch.change) && !hasText(ch.notes)) await db.chapters.delete(chapterId);
}

async function backup(pid: string, what: string) {
  await createVersion(pid, `Antes de convertir ${what}`, '', true);
}

/* ------------------------------------------------------------------------------------------ */

/** Escena → capítulo. La escena (y, si se pide, las siguientes) pasan a un capítulo nuevo justo después del actual. */
export async function sceneToChapter(sceneId: string, o: { withFollowing: boolean }): Promise<string> {
  const scene = await db.scenes.get(sceneId);
  if (!scene) throw new Error('La escena no existe.');
  const chapter = await db.chapters.get(scene.chapterId);
  if (!chapter) throw new Error('El capítulo de la escena no existe.');
  await backup(scene.projectId, `la escena «${scene.title}» en capítulo`);
  const siblings = await scenesIn(chapter.id);
  const idx = siblings.findIndex((s) => s.id === sceneId);
  const moving = o.withFollowing ? siblings.slice(idx) : [scene];
  const ch = await insertChapter(scene.projectId, chapter.partId ?? null, scene.title, chapter.id);
  await setOrders('scenes', moving.map((s) => s.id), { chapterId: ch.id });
  await dropIfEmpty(chapter.id);
  touchProject(scene.projectId);
  return ch.id;
}

/** Escena → parte. Empieza una parte nueva en este punto. */
export async function sceneToPart(sceneId: string, o: { withFollowing: boolean; keepScene: boolean }): Promise<string> {
  const scene = await db.scenes.get(sceneId);
  if (!scene) throw new Error('La escena no existe.');
  const chapter = await db.chapters.get(scene.chapterId);
  if (!chapter) throw new Error('El capítulo de la escena no existe.');
  const pid = scene.projectId;
  await backup(pid, `la escena «${scene.title}» en parte`);
  const siblings = await scenesIn(chapter.id);
  const idx = siblings.findIndex((s) => s.id === sceneId);
  const followingScenes = o.withFollowing ? siblings.slice(idx + 1) : [];
  const group = await chaptersIn(pid, chapter.partId ?? null);
  const followingChapters = o.withFollowing ? group.slice(group.findIndex((c) => c.id === chapter.id) + 1) : [];

  const part = await insertPart(pid, scene.title, chapter.partId ?? null);
  const chunk = [...(o.keepScene ? [scene] : []), ...followingScenes];
  if (chunk.length) {
    const title = o.keepScene ? scene.title : `${chapter.title} (continuación)`;
    const ch = await insertChapter(pid, part.id, title, null);
    await setOrders('scenes', chunk.map((s) => s.id), { chapterId: ch.id });
  }
  if (followingChapters.length) await appendChapters(pid, part.id, followingChapters.map((c) => c.id));
  if (!o.keepScene) {
    await db.snapshots.where('sceneId').equals(scene.id).delete();
    await db.scenes.delete(scene.id);
  }
  await dropIfEmpty(chapter.id);
  touchProject(pid);
  return part.id;
}

/** Capítulo → escena. El capítulo se convierte en una escena al final de otro capítulo. */
export async function chapterToScene(chapterId: string, o: { targetChapterId: string; merge: boolean }): Promise<string> {
  const ch = await db.chapters.get(chapterId);
  if (!ch) throw new Error('El capítulo no existe.');
  if (o.targetChapterId === chapterId) throw new Error('Elige otro capítulo de destino.');
  await backup(ch.projectId, `el capítulo «${ch.title}» en escena`);
  const id = await chapterIntoScene(ch, o.targetChapterId, o.merge);
  touchProject(ch.projectId);
  return id;
}

async function chapterIntoScene(ch: Chapter, targetChapterId: string, merge: boolean): Promise<string> {
  const scenes = await scenesIn(ch.id);
  const notes = chapterNotesHtml(ch);
  let firstId: string;
  if (!scenes.length) {
    const sc = blankScene(ch.projectId, targetChapterId, ch.title, 0);
    sc.notes = notes;
    await db.scenes.add(sc);
    firstId = sc.id;
    await appendScenes(targetChapterId, [sc.id]);
  } else if (merge || scenes.length === 1) {
    const s = await mergeScenes(scenes, ch.title, notes);
    firstId = s.id;
    await appendScenes(targetChapterId, [s.id]);
  } else {
    firstId = scenes[0].id;
    if (notes) await db.scenes.update(firstId, { notes: (scenes[0].notes || '') + notes });
    await appendScenes(targetChapterId, scenes.map((s) => s.id));
  }
  await db.chapters.delete(ch.id);
  return firstId;
}

/**
 * Capítulo → parte. El título pasa a una parte nueva que empieza en este punto.
 * Sus escenas pueden convertirse en capítulos de la parte (`scenes: 'chapters'`),
 * quedarse juntas en el mismo capítulo (`'keep'`) o eliminarse si está vacío (`'drop'`).
 */
export async function chapterToPart(chapterId: string, o: { withFollowing: boolean; scenes: 'chapters' | 'keep' | 'drop' }): Promise<string> {
  const ch = await db.chapters.get(chapterId);
  if (!ch) throw new Error('El capítulo no existe.');
  const pid = ch.projectId;
  await backup(pid, `el capítulo «${ch.title}» en parte`);
  const group = await chaptersIn(pid, ch.partId ?? null);
  const following = o.withFollowing ? group.slice(group.findIndex((c) => c.id === ch.id) + 1) : [];
  const part = await insertPart(pid, ch.title, ch.partId ?? null);
  const newChapters: string[] = [];
  const mode = o.scenes === 'chapters' && !(await db.scenes.where('chapterId').equals(ch.id).count()) ? 'keep' : o.scenes;
  if (mode === 'chapters') {
    // Cada escena pasa a ser un capítulo con su título; el motivo y las notas del capítulo van a las notas del primero.
    const scenes = await scenesIn(ch.id);
    const notes = chapterNotesHtml(ch);
    for (const [i, s] of scenes.entries()) {
      const c: Chapter = { id: uid(), projectId: pid, partId: part.id, title: s.title || `Capítulo ${i + 1}`, reason: '', notes: i === 0 ? notes : '', order: i, createdAt: Date.now() };
      await db.chapters.add(c);
      await db.scenes.update(s.id, { chapterId: c.id, order: 0 });
      newChapters.push(c.id);
    }
    await db.chapters.delete(ch.id);
  }
  const moving = [...(mode === 'keep' ? [ch.id] : newChapters), ...following.map((c) => c.id)];
  if (moving.length) await setOrders('chapters', moving, { partId: part.id });
  if (mode === 'drop') {
    const scenes = await scenesIn(ch.id);
    const ids = scenes.map((s) => s.id);
    if (ids.length) {
      await db.snapshots.where('sceneId').anyOf(ids).delete();
      await db.scenes.bulkDelete(ids);
    }
    await db.chapters.delete(ch.id);
  }
  touchProject(pid);
  return part.id;
}

/** La parte anterior a una dada (o null si es la primera: los capítulos «sin parte» van delante). */
async function previousPartId(pid: string, partId: string) {
  const parts = await partsOf(pid);
  const i = parts.findIndex((p) => p.id === partId);
  return i > 0 ? parts[i - 1].id : null;
}

/** Parte → capítulo. Sus capítulos pueden convertirse en escenas del nuevo capítulo o quedarse como capítulos. */
export async function partToChapter(partId: string, o: { children: 'scenes' | 'keep' }): Promise<string> {
  const part = await db.parts.get(partId);
  if (!part) throw new Error('La parte no existe.');
  const pid = part.projectId;
  await backup(pid, `la parte «${part.title}» en capítulo`);
  const children = await chaptersIn(pid, partId);
  const dest = await previousPartId(pid, partId);
  const ch = await insertChapter(pid, dest, part.title, null);
  if (o.children === 'scenes') {
    for (const c of children) await chapterIntoScene(c, ch.id, true);
  } else if (children.length) {
    await appendChapters(pid, dest, children.map((c) => c.id));
  }
  await db.parts.delete(partId);
  touchProject(pid);
  return ch.id;
}

/** Parte → escena. La parte desaparece (sus capítulos se quedan) y se crea una escena con su título. */
export async function partToScene(partId: string, o: { targetChapterId: string }): Promise<string> {
  const part = await db.parts.get(partId);
  if (!part) throw new Error('La parte no existe.');
  const pid = part.projectId;
  await backup(pid, `la parte «${part.title}» en escena`);
  const children = await chaptersIn(pid, partId);
  const dest = await previousPartId(pid, partId);
  if (children.length) await appendChapters(pid, dest, children.map((c) => c.id));
  const sc = blankScene(pid, o.targetChapterId, part.title, 0);
  await db.scenes.add(sc);
  await appendScenes(o.targetChapterId, [sc.id]);
  await db.parts.delete(partId);
  touchProject(pid);
  return sc.id;
}

/** Capítulos en el orden del manuscrito (para elegir destino). */
export async function chaptersInOrder(pid: string) {
  const [parts, chapters] = await Promise.all([partsOf(pid), db.chapters.where('projectId').equals(pid).toArray()]);
  const titles = new Map(parts.map((p) => [p.id, p.title]));
  return sortManuscript(parts, chapters, []).map(({ chapter }) => ({ ...chapter, partTitle: chapter.partId ? titles.get(chapter.partId) ?? '' : '' }));
}
