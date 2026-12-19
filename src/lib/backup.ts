import { db, PROJECT_TABLES, type Project } from '../db';
import { saveFile, safeName, uid, todayStr } from './util';

export interface ProjectBundle {
  format: 'tintero';
  version: 1;
  exportedAt: number;
  project: Project;
  tables: Record<string, any[]>;
}

export async function bundleProject(projectId: string): Promise<ProjectBundle> {
  const project = await db.projects.get(projectId);
  if (!project) throw new Error('Proyecto no encontrado');
  const tables: Record<string, any[]> = {};
  for (const t of PROJECT_TABLES) tables[t] = await (db[t] as any).where('projectId').equals(projectId).toArray();
  return { format: 'tintero', version: 1, exportedAt: Date.now(), project, tables };
}

export async function exportProjectFile(projectId: string) {
  const title = (await db.projects.get(projectId))?.title || '';
  await saveFile(`${safeName(title)}_${todayStr()}.tintero.json`, async () => JSON.stringify(await bundleProject(projectId)), 'application/json');
}

export async function exportAllFile() {
  await saveFile(`tintero_copia_completa_${todayStr()}.json`, async () => {
    const projects = await db.projects.toArray();
    const bundles = [];
    for (const p of projects) bundles.push(await bundleProject(p.id));
    const ideas = await db.ideas.toArray();
    return JSON.stringify({ format: 'tintero-all', version: 1, bundles, ideas });
  }, 'application/json');
}

/** Importa un proyecto como copia nueva, regenerando todos los identificadores. */
export async function importBundle(bundle: ProjectBundle, asCopy = true): Promise<string> {
  if (bundle?.format !== 'tintero') throw new Error('El archivo no es un proyecto de Tintero válido.');
  let json = JSON.stringify(bundle);
  if (asCopy) {
    const ids = new Set<string>([bundle.project.id]);
    for (const rows of Object.values(bundle.tables)) for (const r of rows) if (r.id && !String(r.id).includes('|')) ids.add(r.id);
    for (const old of ids) json = json.split(`"${old}"`).join(`"${uid()}"`);
  }
  const b: ProjectBundle = JSON.parse(json);
  const pid = b.project.id;
  if (b.tables.stats) b.tables.stats = b.tables.stats.map((s) => ({ ...s, projectId: pid, id: `${pid}|${s.date}` }));
  if (asCopy && (await db.projects.get(pid)) == null) {
    // ok
  }
  await db.transaction('rw', [db.projects, ...PROJECT_TABLES.map((t) => db[t])], async () => {
    await db.projects.put({ ...b.project, updatedAt: Date.now() });
    for (const t of PROJECT_TABLES) if (b.tables[t]?.length) await (db[t] as any).bulkPut(b.tables[t]);
  });
  return pid;
}

export async function importFile(file: File): Promise<string[]> {
  const data = JSON.parse(await file.text());
  if (data.format === 'tintero-all') {
    const ids = [];
    for (const b of data.bundles) ids.push(await importBundle(b));
    // Las ideas conservan su id: importar dos veces la misma copia no las duplica.
    if (Array.isArray(data.ideas) && data.ideas.length) {
      const have = new Set((await db.ideas.toCollection().primaryKeys()) as string[]);
      await db.ideas.bulkAdd(data.ideas.filter((i: any) => i?.id && !have.has(i.id)).map((i: any) => ({ ...i, projectId: undefined })));
    }
    return ids;
  }
  return [await importBundle(data)];
}

/* ---------- Copia automática a un archivo local (File System Access API) ---------- */

export const fsSupported = () => typeof (window as any).showSaveFilePicker === 'function';

export async function chooseAutoBackupFile() {
  const handle = await (window as any).showSaveFilePicker({
    suggestedName: 'tintero_copia_automatica.json',
    types: [{ description: 'Copia de Tintero', accept: { 'application/json': ['.json'] } }],
  });
  await db.kv.put({ key: 'autoBackupHandle', value: handle });
  await runAutoBackup(true);
  return handle;
}

export async function runAutoBackup(interactive = false): Promise<boolean> {
  const rec = await db.kv.get('autoBackupHandle');
  const handle: any = rec?.value;
  if (!handle) return false;
  try {
    let perm = await handle.queryPermission({ mode: 'readwrite' });
    if (perm !== 'granted' && interactive) perm = await handle.requestPermission({ mode: 'readwrite' });
    if (perm !== 'granted') return false;
    const projects = await db.projects.toArray();
    const bundles = [];
    for (const p of projects) bundles.push(await bundleProject(p.id));
    const w = await handle.createWritable();
    await w.write(JSON.stringify({ format: 'tintero-all', version: 1, savedAt: Date.now(), bundles }));
    await w.close();
    await db.kv.put({ key: 'autoBackupLast', value: Date.now() });
    return true;
  } catch {
    return false;
  }
}

export async function clearAutoBackup() {
  await db.kv.delete('autoBackupHandle');
}
