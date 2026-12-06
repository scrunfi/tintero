import { db, touchProject, type Chapter, type Character, type ImageItem, type Place, type Thing } from '../db';
import { reorder } from './data';
import { uid } from './util';

const copyName = (s: string) => `${s || 'Sin título'} (copia)`;
const cloneImages = (x: { images: ImageItem[] }): ImageItem[] => x.images.map((im) => ({ ...im, id: uid() }));

/** Duplica un capítulo con todas sus escenas (y sus instantáneas). La copia queda justo después del original. */
export async function duplicateChapter(chapterId: string): Promise<string> {
  const ch = await db.chapters.get(chapterId);
  if (!ch) throw new Error('Capítulo no encontrado');
  const now = Date.now();
  const copy: Chapter = { ...ch, id: uid(), title: copyName(ch.title), createdAt: now, order: ch.order + 0.5 };
  const scenes = await db.scenes.where('chapterId').equals(ch.id).toArray();
  await db.transaction('rw', db.chapters, db.scenes, db.snapshots, async () => {
    await db.chapters.add(copy);
    for (const s of scenes) {
      const nid = uid();
      await db.scenes.add({ ...s, id: nid, chapterId: copy.id, keywords: [...(s.keywords || [])], createdAt: now, updatedAt: now });
      const snaps = await db.snapshots.where('sceneId').equals(s.id).toArray();
      for (const sn of snaps) await db.snapshots.add({ ...sn, id: uid(), sceneId: nid });
    }
  });
  // Reordenar solo los capítulos de la misma parte, con la copia tras el original.
  const siblings = (await db.chapters.where('projectId').equals(ch.projectId).toArray())
    .filter((c) => (c.partId ?? null) === (ch.partId ?? null))
    .sort((a, b) => a.order - b.order);
  await reorder('chapters', siblings.map((c) => c.id));
  touchProject(ch.projectId);
  return copy.id;
}

export async function duplicateCharacter(id: string): Promise<string> {
  const c = await db.characters.get(id);
  if (!c) throw new Error('Personaje no encontrado');
  const copy: Character = { ...structuredClone(c), id: uid(), name: copyName(c.name), images: cloneImages(c), order: c.order + 0.5, createdAt: Date.now() };
  await db.characters.add(copy);
  const list = (await db.characters.where('projectId').equals(c.projectId).toArray()).filter((x) => x.kind === c.kind).sort((a, b) => a.order - b.order);
  await reorder('characters', list.map((x) => x.id));
  touchProject(c.projectId);
  return copy.id;
}

export async function duplicateElement(table: 'places' | 'things' | 'gallery', id: string): Promise<string> {
  const t: any = db[table];
  const el: Place | Thing | undefined = await t.get(id);
  if (!el) throw new Error('Elemento no encontrado');
  const copy = { ...structuredClone(el), id: uid(), name: copyName(el.name), images: cloneImages(el), order: el.order + 0.5, createdAt: Date.now() };
  await t.add(copy);
  const list: { id: string; order: number }[] = (await t.where('projectId').equals(el.projectId).toArray()).sort((a: any, b: any) => a.order - b.order);
  await reorder(table, list.map((x) => x.id));
  touchProject(el.projectId);
  return copy.id;
}
