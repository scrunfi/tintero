import { db, touchProject, type Project, type Scene, type Version } from '../db';
import { addChapter, saveSceneContent } from './data';
import { uid } from './util';

/**
 * Tablas que forman parte de una versión del proyecto. Quedan fuera el historial
 * (instantáneas, estadísticas, sprints) y la investigación, que puede incluir
 * imágenes y archivos pesados.
 */
export const VERSIONED_TABLES = ['strands', 'characters', 'places', 'things', 'relations', 'parts', 'chapters', 'scenes', 'events'] as const;
type VTable = (typeof VERSIONED_TABLES)[number];

export const VERSION_TABLE_NAMES: Record<VTable, [string, string]> = {
  scenes: ['escena', 'escenas'], chapters: ['capítulo', 'capítulos'], parts: ['parte', 'partes'],
  characters: ['personaje', 'personajes'], places: ['lugar', 'lugares'], things: ['objeto', 'objetos'],
  relations: ['relación', 'relaciones'], strands: ['hilo narrativo', 'hilos narrativos'], events: ['acontecimiento', 'acontecimientos'],
};

export interface ProjectState { project: Project; tables: Record<string, any[]> }

export async function currentState(pid: string): Promise<ProjectState> {
  const project = await db.projects.get(pid);
  if (!project) throw new Error('Proyecto no encontrado');
  const tables: Record<string, any[]> = {};
  for (const t of VERSIONED_TABLES) tables[t] = await (db[t] as any).where('projectId').equals(pid).toArray();
  return { project, tables };
}

export async function createVersion(pid: string, title: string, note = '', auto = false): Promise<Version> {
  const { project, tables } = await currentState(pid);
  const words = (tables.scenes as Scene[]).reduce((a, s) => a + (s.words || 0), 0);
  const v: Version = { id: uid(), projectId: pid, title: title.trim() || 'Versión sin nombre', note, createdAt: Date.now(), words, auto, project, tables };
  await db.versions.add(v);
  return v;
}

/** Sustituye el proyecto entero por la versión. Antes guarda automáticamente el estado actual. */
export async function restoreVersion(v: Version) {
  const pid = v.projectId;
  await createVersion(pid, `Antes de restaurar «${v.title}»`, '', true);
  const tables = VERSIONED_TABLES.map((t) => db[t]);
  await db.transaction('rw', [db.projects, ...tables], async () => {
    for (const t of VERSIONED_TABLES) {
      const tbl: any = db[t];
      await tbl.where('projectId').equals(pid).delete();
      const rows = v.tables[t] ?? [];
      if (rows.length) await tbl.bulkPut(rows);
    }
    const cur = await db.projects.get(pid);
    await db.projects.put({ ...v.project, id: pid, deletedAt: cur?.deletedAt, updatedAt: Date.now() });
  });
}

/** Recupera una sola escena de una versión. Si aún existe, guarda antes una instantánea del texto actual. */
export async function restoreSceneFromVersion(v: Version, sceneId: string) {
  const old: Scene | undefined = v.tables.scenes?.find((s) => s.id === sceneId);
  if (!old) return;
  const cur = await db.scenes.get(sceneId);
  if (cur) {
    await db.snapshots.add({ id: uid(), projectId: cur.projectId, sceneId, title: `Antes de recuperar de «${v.title}»`, content: cur.content, words: cur.words, createdAt: Date.now() });
    await saveSceneContent(cur, old.content);
    if (old.title !== cur.title) await db.scenes.update(sceneId, { title: old.title });
    return;
  }
  const scene: Scene = JSON.parse(JSON.stringify(old));
  if (!(await db.chapters.get(scene.chapterId))) {
    const chs = await db.chapters.where('projectId').equals(v.projectId).sortBy('order');
    const target = chs.length ? chs[chs.length - 1] : await addChapter(v.projectId, 'Escenas recuperadas');
    scene.chapterId = target.id;
    scene.order = await db.scenes.where('chapterId').equals(target.id).count();
  }
  const ids = async (t: 'characters' | 'places' | 'things' | 'strands') => new Set((await db[t].where('projectId').equals(v.projectId).primaryKeys()) as string[]);
  const [chars, places, things, strands] = await Promise.all([ids('characters'), ids('places'), ids('things'), ids('strands')]);
  scene.characterIds = (scene.characterIds || []).filter((x) => chars.has(x));
  scene.locationIds = (scene.locationIds || []).filter((x) => places.has(x));
  scene.objectIds = (scene.objectIds || []).filter((x) => things.has(x));
  scene.strandIds = (scene.strandIds || []).filter((x) => strands.has(x));
  if (scene.povId && !chars.has(scene.povId)) scene.povId = '';
  scene.updatedAt = Date.now();
  await db.scenes.put(scene);
  touchProject(v.projectId);
}

/* ---------------------------------- Comparación ---------------------------------- */

export interface TableDiff { added: any[]; removed: any[]; modified: { a: any; b: any }[] }

const same = (x: any, y: any) => {
  const { updatedAt: _1, ...a } = x;
  const { updatedAt: _2, ...b } = y;
  return JSON.stringify(a) === JSON.stringify(b);
};

/** Diferencias de la versión A (antigua) a la B (nueva), tabla por tabla. */
export function diffStates(a: ProjectState, b: ProjectState): Record<VTable, TableDiff> {
  const out = {} as Record<VTable, TableDiff>;
  for (const t of VERSIONED_TABLES) {
    const A = new Map<string, any>((a.tables[t] ?? []).map((r) => [r.id, r]));
    const B = new Map<string, any>((b.tables[t] ?? []).map((r) => [r.id, r]));
    const d: TableDiff = { added: [], removed: [], modified: [] };
    for (const [id, r] of B) {
      const o = A.get(id);
      if (!o) d.added.push(r);
      else if (t === 'scenes' ? o.content !== r.content || o.title !== r.title : !same(o, r)) d.modified.push({ a: o, b: r });
    }
    for (const [id, r] of A) if (!B.has(id)) d.removed.push(r);
    out[t] = d;
  }
  return out;
}
