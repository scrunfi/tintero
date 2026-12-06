import { db, touchProject, PROJECT_TABLES, type Project, type Scene, type Chapter, type Character, type Place, type Thing } from '../db';
import { DEFAULT_COMPILE, DEFAULT_LABELS } from './constants';
import { TEMPLATES } from './templates';
import { uid, todayStr, wordsOfHtml } from './util';

export function newProject(p: Partial<Project>): Project {
  const now = Date.now();
  return {
    id: uid(), title: 'Nuevo proyecto', subtitle: '', author: '', language: 'es', genre: '',
    createdAt: now, updatedAt: now, premise: '', fabula: '', setting: '', notes: '',
    wordGoal: 80000, dailyGoal: 500, deadline: '', labels: DEFAULT_LABELS.map((l) => ({ ...l })),
    customQuestions: {}, extraSections: [], relationLayout: {}, compile: { ...DEFAULT_COMPILE }, smartQuotes: true,
    ...p,
  };
}

export async function createProject(p: Partial<Project>, templateId = 'vacio') {
  const project = newProject(p);
  await db.projects.add(project);
  const tpl = TEMPLATES.find((t) => t.id === templateId);
  if (!tpl || !tpl.parts.length) {
    const ch = await addChapter(project.id, 'Capítulo 1');
    await addScene(project.id, ch.id, 'Escena 1');
    return project;
  }
  // Cada punto de la estructura es un capítulo con una escena; la guía va al motivo del capítulo y a la sinopsis.
  const usesParts = tpl.parts.length > 1;
  let chOrder = 0;
  for (const [pi, part] of tpl.parts.entries()) {
    let partId: string | null = null;
    if (usesParts) {
      partId = uid();
      await db.parts.add({ id: partId, projectId: project.id, title: part.title, order: pi });
    }
    for (const beat of part.beats) {
      const ch: Chapter = { id: uid(), projectId: project.id, partId, title: beat.title, reason: beat.guide, notes: '', order: chOrder++, createdAt: Date.now() };
      await db.chapters.add(ch);
      const sc = blankScene(project.id, ch.id, beat.title, 0);
      sc.synopsis = beat.guide;
      await db.scenes.add(sc);
    }
  }
  return project;
}

export async function nextOrder(table: 'chapters' | 'scenes' | 'characters' | 'places' | 'things' | 'gallery' | 'strands' | 'parts' | 'research', filter: (x: any) => boolean) {
  const items = await (db[table] as any).filter(filter).toArray();
  return items.reduce((m: number, x: any) => Math.max(m, x.order ?? 0), -1) + 1;
}

export async function addChapter(projectId: string, title = 'Nuevo capítulo', partId: string | null = null): Promise<Chapter> {
  const order = await nextOrder('chapters', (c) => c.projectId === projectId);
  const ch: Chapter = { id: uid(), projectId, partId, title, reason: '', notes: '', order, createdAt: Date.now() };
  await db.chapters.add(ch);
  touchProject(projectId);
  return ch;
}

export function blankScene(projectId: string, chapterId: string, title: string, order: number): Scene {
  const now = Date.now();
  return {
    id: uid(), projectId, chapterId, title, order, status: 'todo', labelId: '', synopsis: '', content: '',
    notes: '', povId: '', povMode: '', characterIds: [], locationIds: [], objectIds: [], strandIds: [],
    time: '', timeEnd: '', keywords: [], wordTarget: 0, words: 0, include: true, createdAt: now, updatedAt: now,
  };
}

/** Siguiente «Escena N» del capítulo: el mayor número usado (o el nº de escenas) más uno. */
async function nextSceneTitle(chapterId: string) {
  const scenes = await db.scenes.where('chapterId').equals(chapterId).toArray();
  const used = scenes.map((s) => /^escena\s+(\d+)$/i.exec(s.title.trim())?.[1]).filter(Boolean).map(Number);
  return `Escena ${Math.max(scenes.length, ...used) + 1}`;
}

export async function addScene(projectId: string, chapterId: string, title?: string): Promise<Scene> {
  title ??= await nextSceneTitle(chapterId);
  const order = await nextOrder('scenes', (s) => s.chapterId === chapterId);
  const sc = blankScene(projectId, chapterId, title, order);
  await db.scenes.add(sc);
  touchProject(projectId);
  return sc;
}

export async function addCharacter(projectId: string, kind: 'main' | 'secondary', name: string): Promise<Character> {
  const order = await nextOrder('characters', (c) => c.projectId === projectId && c.kind === kind);
  const c: Character = {
    id: uid(), projectId, kind, name, aka: '', role: '', group: '', color: '', summary: '', description: '',
    sections: {}, images: [], order, createdAt: Date.now(),
  };
  await db.characters.add(c);
  touchProject(projectId);
  return c;
}

export async function addElement(table: 'places' | 'things' | 'gallery', projectId: string, name: string) {
  const order = await nextOrder(table, (c) => c.projectId === projectId);
  const base = { id: uid(), projectId, name, group: '', description: '', images: [], order, createdAt: Date.now() };
  if (table === 'places') await db.places.add({ ...base, nation: '', region: '', city: '' } as Place);
  else await db[table].add(base as Thing);
  touchProject(projectId);
  return base.id;
}

/** Guarda el contenido de una escena y registra las palabras escritas hoy. */
export async function saveSceneContent(scene: Scene, html: string) {
  const words = wordsOfHtml(html);
  const fresh = await db.scenes.get(scene.id);
  const prev = fresh?.words ?? 0;
  await db.scenes.update(scene.id, { content: html, words, updatedAt: Date.now() });
  const delta = words - prev;
  if (delta !== 0) {
    const date = todayStr();
    const id = `${scene.projectId}|${date}`;
    const st = await db.stats.get(id);
    if (st) await db.stats.update(id, { words: st.words + delta });
    else await db.stats.add({ id, projectId: scene.projectId, date, words: delta });
  }
  touchProject(scene.projectId);
}

export async function deleteScene(id: string) {
  await db.transaction('rw', db.scenes, db.snapshots, async () => {
    await db.scenes.delete(id);
    await db.snapshots.where('sceneId').equals(id).delete();
  });
}

export async function deleteChapter(id: string) {
  const scenes = await db.scenes.where('chapterId').equals(id).toArray();
  for (const s of scenes) await deleteScene(s.id);
  await db.chapters.delete(id);
}

/** Elimina referencias a un elemento (personaje, lugar, objeto, hilo) de todas las escenas. */
export async function removeReferences(projectId: string, field: 'characterIds' | 'locationIds' | 'objectIds' | 'strandIds', id: string) {
  const scenes = await db.scenes.where('projectId').equals(projectId).toArray();
  for (const s of scenes) {
    const patch: Partial<Scene> = {};
    if (s[field].includes(id)) (patch as any)[field] = s[field].filter((x) => x !== id);
    if (field === 'characterIds' && s.povId === id) patch.povId = '';
    if (Object.keys(patch).length) await db.scenes.update(s.id, patch);
  }
  if (field === 'characterIds') {
    await db.relations.where('projectId').equals(projectId).filter((r) => r.source === id || r.target === id).delete();
  }
}

export async function deleteProject(projectId: string) {
  await db.transaction('rw', [db.projects, ...PROJECT_TABLES.map((t) => db[t])], async () => {
    for (const t of PROJECT_TABLES) await (db[t] as any).where('projectId').equals(projectId).delete();
    await db.projects.delete(projectId);
  });
}

export async function orderedManuscript(projectId: string) {
  const [parts, chapters, scenes] = await Promise.all([
    db.parts.where('projectId').equals(projectId).sortBy('order'),
    db.chapters.where('projectId').equals(projectId).toArray(),
    db.scenes.where('projectId').equals(projectId).toArray(),
  ]);
  return sortManuscript(parts, chapters, scenes);
}

export function sortManuscript<P extends { id: string; order: number }, C extends Chapter, S extends Scene>(parts: P[], chapters: C[], scenes: S[]) {
  const partOrder = new Map(parts.map((p) => [p.id, p.order]));
  const chs = [...chapters].sort((a, b) => {
    const pa = a.partId ? partOrder.get(a.partId) ?? 1e9 : -1;
    const pb = b.partId ? partOrder.get(b.partId) ?? 1e9 : -1;
    return pa - pb || a.order - b.order;
  });
  return chs.map((c) => ({ chapter: c, scenes: scenes.filter((s) => s.chapterId === c.id).sort((a, b) => a.order - b.order) }));
}

export async function reorder(table: 'chapters' | 'scenes' | 'characters' | 'places' | 'things' | 'gallery' | 'strands' | 'parts' | 'research', ids: string[]) {
  await db.transaction('rw', db[table] as any, async () => {
    for (let i = 0; i < ids.length; i++) await (db[table] as any).update(ids[i], { order: i });
  });
}

export function moveInArray<T>(arr: T[], from: number, to: number) {
  const a = [...arr];
  const [x] = a.splice(from, 1);
  a.splice(to, 0, x);
  return a;
}
