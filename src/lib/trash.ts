import { db, touchProject, type ResearchItem, type TrashEntry } from '../db';
import { addChapter, deleteProject, removeReferences } from './data';
import { uid } from './util';

/** Días que se conservan los elementos en la papelera. */
export const TRASH_DAYS = 30;

export const TRASH_KINDS: Record<TrashEntry['kind'], string> = {
  chapter: 'Capítulo', scene: 'Escena', character: 'Personaje', place: 'Lugar', thing: 'Objeto', gallery: 'Galería',
  strand: 'Hilo narrativo', part: 'Parte', event: 'Acontecimiento', relation: 'Relación', research: 'Investigación',
};

async function store(e: Omit<TrashEntry, 'id' | 'deletedAt'>) {
  await db.trash.add({ ...e, id: uid(), deletedAt: Date.now() });
  touchProject(e.projectId);
}

/* ----------------------------------- Mover a la papelera ----------------------------------- */

export async function trashScene(id: string) {
  const scene = await db.scenes.get(id);
  if (!scene) return;
  const snapshots = await db.snapshots.where('sceneId').equals(id).toArray();
  await store({ projectId: scene.projectId, kind: 'scene', title: scene.title || 'Sin título', rows: { scenes: [scene], snapshots } });
  await db.transaction('rw', db.scenes, db.snapshots, async () => {
    await db.scenes.delete(id);
    await db.snapshots.where('sceneId').equals(id).delete();
  });
}

export async function trashChapter(id: string) {
  const chapter = await db.chapters.get(id);
  if (!chapter) return;
  const scenes = await db.scenes.where('chapterId').equals(id).toArray();
  const ids = scenes.map((s) => s.id);
  const snapshots = ids.length ? await db.snapshots.where('sceneId').anyOf(ids).toArray() : [];
  await store({ projectId: chapter.projectId, kind: 'chapter', title: chapter.title || 'Sin título', rows: { chapters: [chapter], scenes, snapshots } });
  await db.transaction('rw', db.chapters, db.scenes, db.snapshots, async () => {
    if (ids.length) {
      await db.snapshots.where('sceneId').anyOf(ids).delete();
      await db.scenes.bulkDelete(ids);
    }
    await db.chapters.delete(id);
  });
}

type RefField = 'characterIds' | 'locationIds' | 'objectIds' | 'strandIds';

async function sceneRefs(projectId: string, field: RefField, id: string) {
  const scenes = await db.scenes.where('projectId').equals(projectId).toArray();
  const refs: NonNullable<TrashEntry['refs']> = [];
  for (const s of scenes) {
    if ((s[field] || []).includes(id)) refs.push({ table: 'scenes', id: s.id, field });
    if (field === 'characterIds' && s.povId === id) refs.push({ table: 'scenes', id: s.id, field: 'povId' });
  }
  return refs;
}

export async function trashCharacter(id: string) {
  const c = await db.characters.get(id);
  if (!c) return;
  const relations = await db.relations.where('projectId').equals(c.projectId).filter((r) => r.source === id || r.target === id).toArray();
  const refs = await sceneRefs(c.projectId, 'characterIds', id);
  await store({ projectId: c.projectId, kind: 'character', title: c.name || 'Sin nombre', rows: { characters: [c], relations }, refs });
  await removeReferences(c.projectId, 'characterIds', id);
  await db.characters.delete(id);
}

export async function trashElement(table: 'places' | 'things' | 'gallery', id: string) {
  const el = await db[table].get(id);
  if (!el) return;
  if (table === 'gallery') {
    await store({ projectId: el.projectId, kind: 'gallery', title: el.name || 'Sin título', rows: { gallery: [el] } });
    await db.gallery.delete(id);
    return;
  }
  const field = table === 'places' ? 'locationIds' : 'objectIds';
  const refs = await sceneRefs(el.projectId, field, id);
  await store({ projectId: el.projectId, kind: table === 'places' ? 'place' : 'thing', title: el.name || 'Sin nombre', rows: { [table]: [el] }, refs });
  await removeReferences(el.projectId, field, id);
  await db[table].delete(id);
}

export async function trashStrand(id: string) {
  const st = await db.strands.get(id);
  if (!st) return;
  const refs = await sceneRefs(st.projectId, 'strandIds', id);
  await store({ projectId: st.projectId, kind: 'strand', title: st.name || 'Sin nombre', rows: { strands: [st] }, refs });
  await removeReferences(st.projectId, 'strandIds', id);
  await db.strands.delete(id);
}

export async function trashPart(id: string) {
  const part = await db.parts.get(id);
  if (!part) return;
  const chapters = await db.chapters.where('projectId').equals(part.projectId).filter((c) => c.partId === id).toArray();
  await store({ projectId: part.projectId, kind: 'part', title: part.title || 'Sin título', rows: { parts: [part] }, refs: chapters.map((c) => ({ table: 'chapters', id: c.id, field: 'partId' })) });
  for (const c of chapters) await db.chapters.update(c.id, { partId: null });
  await db.parts.delete(id);
}

export async function trashEvent(id: string) {
  const ev = await db.events.get(id);
  if (!ev) return;
  await store({ projectId: ev.projectId, kind: 'event', title: ev.title || 'Sin título', rows: { events: [ev] } });
  await db.events.delete(id);
}

export async function trashRelation(id: string) {
  const r = await db.relations.get(id);
  if (!r) return;
  const [a, b] = await Promise.all([db.characters.get(r.source), db.characters.get(r.target)]);
  await store({ projectId: r.projectId, kind: 'relation', title: `${a?.name ?? '?'} — ${b?.name ?? '?'}${r.label ? ` (${r.label})` : ''}`, rows: { relations: [r] } });
  await db.relations.delete(id);
}

export async function trashResearch(ids: string[]) {
  const items = (await db.research.bulkGet(ids)).filter((x): x is ResearchItem => !!x);
  if (!items.length) return;
  const root = items.find((x) => !ids.includes(x.parentId ?? '')) ?? items[0];
  await store({ projectId: root.projectId, kind: 'research', title: root.title || 'Sin título', rows: { research: items } });
  await db.research.bulkDelete(ids);
}

/** Los proyectos no se copian: se marcan como borrados y se ocultan. */
export async function trashProject(id: string) {
  await db.projects.update(id, { deletedAt: Date.now() });
}

export async function restoreProject(id: string) {
  await db.projects.update(id, { deletedAt: undefined, updatedAt: Date.now() });
}

/* ------------------------------------- Restaurar ------------------------------------- */

const MAIN_TABLE: Record<TrashEntry['kind'], string> = {
  chapter: 'chapters', scene: 'scenes', character: 'characters', place: 'places', thing: 'things', gallery: 'gallery',
  strand: 'strands', part: 'parts', event: 'events', relation: 'relations', research: 'research',
};

export async function restoreEntry(e: TrashEntry) {
  const pid = e.projectId;
  const rows: Record<string, any[]> = JSON.parse(JSON.stringify(e.rows));

  // Escenas cuyo capítulo ya no existe: se mueven al último capítulo (o a uno nuevo).
  if (rows.scenes?.length) {
    const restoredChapters = new Set((rows.chapters ?? []).map((c) => c.id));
    const existing = new Set((await db.chapters.where('projectId').equals(pid).primaryKeys()) as string[]);
    const orphans = rows.scenes.filter((s) => !restoredChapters.has(s.chapterId) && !existing.has(s.chapterId));
    if (orphans.length) {
      const chs = await db.chapters.where('projectId').equals(pid).sortBy('order');
      const target = chs.length ? chs[chs.length - 1] : await addChapter(pid, 'Escenas recuperadas');
      const n = await db.scenes.where('chapterId').equals(target.id).count();
      orphans.forEach((s, i) => { s.chapterId = target.id; s.order = n + i; });
    }
  }
  if (rows.chapters?.length) {
    const parts = new Set((await db.parts.where('projectId').equals(pid).primaryKeys()) as string[]);
    for (const c of rows.chapters) if (c.partId && !parts.has(c.partId)) c.partId = null;
  }
  if (rows.research?.length) {
    const restored = new Set(rows.research.map((r) => r.id));
    const existing = new Set((await db.research.where('projectId').equals(pid).primaryKeys()) as string[]);
    for (const r of rows.research) if (r.parentId && !restored.has(r.parentId) && !existing.has(r.parentId)) r.parentId = null;
  }
  if (rows.relations?.length) {
    const chars = new Set([...(await db.characters.where('projectId').equals(pid).primaryKeys()) as string[], ...(rows.characters ?? []).map((c) => c.id)]);
    rows.relations = rows.relations.filter((r) => chars.has(r.source) && chars.has(r.target));
    if (!rows.relations.length && e.kind === 'relation') throw new Error('No se puede restaurar la relación porque uno de los personajes ya no existe.');
  }

  const tables = Object.keys(rows).filter((t) => rows[t]?.length);
  await db.transaction('rw', [...tables.map((t) => (db as any)[t]), db.scenes, db.chapters, db.trash], async () => {
    for (const t of tables) await (db as any)[t].bulkPut(rows[t]);
    const restoredId = rows[MAIN_TABLE[e.kind]]?.[0]?.id;
    for (const r of e.refs ?? []) {
      const tbl: any = db[r.table];
      const row = await tbl.get(r.id);
      if (!row) continue;
      if (r.field === 'povId') { if (!row.povId) await tbl.update(r.id, { povId: restoredId }); }
      else if (r.field === 'partId') { if (!row.partId) await tbl.update(r.id, { partId: restoredId }); }
      else if (!(row[r.field] || []).includes(restoredId)) await tbl.update(r.id, { [r.field]: [...(row[r.field] || []), restoredId] });
    }
    await db.trash.delete(e.id);
  });
  touchProject(pid);
}

/* ------------------------------------- Vaciar ------------------------------------- */

export const purgeEntry = (id: string) => db.trash.delete(id);

export async function emptyProjectTrash(pid: string) {
  await db.trash.where('projectId').equals(pid).delete();
}

export async function purgeProject(id: string) {
  await deleteProject(id);
  await db.trash.where('projectId').equals(id).delete();
}

/** Borra definitivamente lo que lleva más de TRASH_DAYS días en la papelera. */
export async function purgeOld() {
  const limit = Date.now() - TRASH_DAYS * 86400000;
  await db.trash.where('deletedAt').below(limit).delete();
  const old = await db.projects.filter((p) => !!p.deletedAt && p.deletedAt < limit).toArray();
  for (const p of old) await purgeProject(p.id);
}

export const daysLeft = (deletedAt: number) => Math.max(0, Math.ceil((deletedAt + TRASH_DAYS * 86400000 - Date.now()) / 86400000));
