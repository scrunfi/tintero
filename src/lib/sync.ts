import { createClient, type Session } from '@supabase/supabase-js';
import Dexie from 'dexie';
import { useSyncExternalStore } from 'react';
import { db, PROJECT_TABLES } from '../db';
import { stripHtml, uid as newId } from './util';
import { fixMarkdownScenes } from './markdown';

/* La clave publicable es pública por diseño: la seguridad la da RLS (cada usuario solo ve sus filas). */
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://zndbyhmhkzianefdulpe.supabase.co';
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_pTh_juzHPd4Yl2Fftf2i3w_EPzetifE';

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

const TABLES = ['projects', ...PROJECT_TABLES, 'trash', 'ideas'] as const;
type SyncTable = (typeof TABLES)[number];
const POLL_MS = 20000;
const CHUNK_BYTES = 1_500_000;

/* ------------------------------- Estado observable ------------------------------- */

export interface SyncState {
  session: Session | null;
  status: 'off' | 'syncing' | 'ok' | 'offline' | 'error';
  message: string;
  lastSync: number | null;
  pending: number;
  recovery: boolean;
}

let state: SyncState = { session: null, status: 'off', message: '', lastSync: null, pending: 0, recovery: false };
const listeners = new Set<() => void>();
const setState = (p: Partial<SyncState>) => { state = { ...state, ...p }; listeners.forEach((l) => l()); };
export const useSync = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state);

/* ------------------------- Registro de cambios locales ------------------------- */

let linkedUser: string | null = null;
const k = (tbl: string, id: string) => `${tbl}::${id}`;

async function markDirty(tbl: string, id: string) {
  if (!linkedUser || !id) return;
  await db.pending.put({ key: k(tbl, id), tbl, id, ts: Date.now() + Math.random() });
  schedulePush();
}

for (const t of TABLES) {
  const table: any = db[t];
  table.hook('creating', function (pk: any, obj: any, trans: any) {
    if (trans?.__remote) return;
    const id = obj?.id ?? pk;
    trans.on('complete', () => markDirty(t, id));
  });
  table.hook('updating', function (_mods: any, pk: any, _obj: any, trans: any) {
    if (trans?.__remote) return;
    trans.on('complete', () => markDirty(t, pk));
  });
  table.hook('deleting', function (pk: any, _obj: any, trans: any) {
    if (trans?.__remote) return;
    trans.on('complete', () => markDirty(t, pk));
  });
}

/* ---------------------------- Protección ante conflictos ----------------------------
 * Para cada escena se recuerda la marca de tiempo (data.updatedAt) de la última versión
 * que este dispositivo bajó o subió: su «base». Si al ir a subir un cambio la nube tiene
 * una versión distinta de esa base, otro dispositivo la editó entretanto. Antes de
 * sobrescribirla, su texto se guarda como instantánea de la escena para no perderlo.
 */

const baseKey = (id: string) => `base:scenes:${id}`;

async function rememberBases(rows: { id: string; upd: number }[]) {
  if (rows.length) await db.kv.bulkPut(rows.map((r) => ({ key: baseKey(r.id), value: r.upd })));
}

async function protectConflicts(ids: string[]) {
  if (!ids.length) return;
  const bases = await db.kv.bulkGet(ids.map(baseKey));
  const known = new Map<string, number>();
  ids.forEach((id, i) => { const v = bases[i]?.value; if (typeof v === 'number') known.set(id, v); });
  const check = [...known.keys()];
  for (let i = 0; i < check.length; i += 100) {
    const chunk = check.slice(i, i + 100);
    const { data, error } = await supabase.from('records').select('id,upd:data->updatedAt')
      .eq('tbl', 'scenes').eq('deleted', false).in('id', chunk);
    if (error || !data) return;
    const changed = data.filter((r: any) => r.upd != null && Number(r.upd) !== known.get(r.id)).map((r: any) => r.id as string);
    if (!changed.length) continue;
    const { data: remote, error: e2 } = await supabase.from('records').select('id,data').eq('tbl', 'scenes').in('id', changed);
    if (e2 || !remote) return;
    for (const r of remote as any[]) {
      const local = await db.scenes.get(r.id);
      if (!local || !r.data || stripHtml(local.content || '') === stripHtml(r.data.content || '')) continue;
      await db.snapshots.add({
        id: newId(), projectId: local.projectId, sceneId: local.id,
        title: 'Texto de otro dispositivo (conflicto)', content: r.data.content || '', words: r.data.words || 0, createdAt: Date.now(),
      });
    }
  }
}

/* ------------------------------------ Subida ------------------------------------ */

let pushTimer: ReturnType<typeof setTimeout> | undefined;
function schedulePush() {
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => syncNow(), 2500);
  refreshPendingCount();
}

async function refreshPendingCount() { setState({ pending: await db.pending.count() }); }

async function push(uid: string): Promise<string[]> {
  const items = await db.pending.toArray();
  const errors: string[] = [];
  if (!items.length) return errors;
  try {
    const sceneIds = [];
    for (const it of items) if (it.tbl === 'scenes' && (await db.scenes.get(it.id))) sceneIds.push(it.id);
    await protectConflicts(sceneIds);
  } catch { /* la comprobación nunca debe impedir la subida */ }
  const rows: { item: (typeof items)[number]; row: any; size: number }[] = [];
  for (const item of items) {
    const obj = await (db as any)[item.tbl].get(item.id);
    const row = obj
      ? { user_id: uid, tbl: item.tbl, id: item.id, project_id: item.tbl === 'projects' ? obj.id : obj.projectId ?? null, data: obj, deleted: false }
      : { user_id: uid, tbl: item.tbl, id: item.id, project_id: null, data: null, deleted: true };
    rows.push({ item, row, size: obj ? JSON.stringify(obj).length : 100 });
  }
  // Agrupar en lotes de tamaño razonable
  const batches: (typeof rows)[] = [];
  let cur: typeof rows = [];
  let size = 0;
  for (const r of rows) {
    if (cur.length && (size + r.size > CHUNK_BYTES || cur.length >= 200)) { batches.push(cur); cur = []; size = 0; }
    cur.push(r); size += r.size;
  }
  if (cur.length) batches.push(cur);
  for (const b of batches) {
    const { error } = await supabase.from('records').upsert(b.map((x) => x.row), { onConflict: 'user_id,tbl,id' });
    if (error) { errors.push(error.message); continue; }
    await rememberBases(b.filter((x) => x.row.tbl === 'scenes' && x.row.data).map((x) => ({ id: x.row.id, upd: x.row.data.updatedAt })));
    for (const { item } of b) {
      const now = await db.pending.get(item.key);
      if (now && now.ts === item.ts) await db.pending.delete(item.key);
    }
  }
  return errors;
}

/* ------------------------------------ Bajada ------------------------------------ */

/* El cursor incremental solo vale para las tablas que este dispositivo ya conocía al avanzarlo:
 * una versión antigua de la app se salta las filas de tablas que aún no existían (p. ej. «ideas»)
 * pero mueve el cursor igualmente. Por eso se guarda qué tablas cubre y, si aparece una nueva,
 * se descarga entera esa tabla antes de seguir con la sincronización normal. */
async function catchUpNewTables(uid: string) {
  const key = 'syncTables:' + uid;
  const known = (await db.kv.get(key))?.value as string[] | undefined;
  const fresh = TABLES.filter((t) => !known?.includes(t));
  if (fresh.length) await pull(uid, true, fresh);
  await db.kv.put({ key, value: [...TABLES] });
}

async function pull(uid: string, full: boolean, only?: readonly string[]): Promise<Set<string>> {
  const seen = new Set<string>();
  const cursorKey = 'syncCursor:' + uid;
  const saved = full ? null : ((await db.kv.get(cursorKey))?.value as string | undefined);
  let since = saved ? new Date(new Date(saved).getTime() - 10000).toISOString() : '1970-01-01T00:00:00Z';
  let newest = saved ?? since;
  for (;;) {
    let q = supabase.from('records').select('tbl,id,data,deleted,updated_at').gt('updated_at', since);
    if (only) q = q.in('tbl', [...only]);
    const { data, error } = await q.order('updated_at', { ascending: true }).limit(150);
    if (error) throw error;
    if (!data?.length) break;
    const pendingKeys = new Set((await db.pending.toArray()).map((p) => p.key));
    const bases: { id: string; upd: number }[] = [];
    await db.transaction('rw', TABLES.map((t) => db[t]), async () => {
      (Dexie.currentTransaction as any).__remote = true;
      for (const r of data) {
        if (!(TABLES as readonly string[]).includes(r.tbl)) continue;
        const key = k(r.tbl, r.id);
        seen.add(key);
        if (pendingKeys.has(key)) continue; // el cambio local, aún sin subir, tiene prioridad
        const table: any = db[r.tbl as SyncTable];
        if (r.deleted) await table.delete(r.id);
        else {
          await table.put(r.data);
          if (r.tbl === 'scenes' && typeof r.data?.updatedAt === 'number') bases.push({ id: r.id, upd: r.data.updatedAt });
        }
      }
    });
    await rememberBases(bases);
    since = data[data.length - 1].updated_at;
    if (since > newest) newest = since;
    if (data.length < 150) break;
  }
  if (!only) await db.kv.put({ key: cursorKey, value: newest });
  return seen;
}

/* ---------------------------------- Orquestación ---------------------------------- */

let running: Promise<void> | null = null;
let again = false;

export function syncNow(): Promise<void> {
  if (running) { again = true; return running; }
  running = (async () => {
    do {
      again = false;
      await syncOnce();
    } while (again);
  })().finally(() => { running = null; });
  return running;
}

async function syncOnce() {
  const uid = state.session?.user.id;
  if (!uid) return;
  if (!navigator.onLine) { setState({ status: 'offline', message: 'Sin conexión. Los cambios se subirán al volver a estar en línea.' }); return; }
  setState({ status: 'syncing', message: '' });
  try {
    const linked = (await db.kv.get('syncUser'))?.value as string | undefined;
    if (linked !== uid) {
      // Primera vez en este dispositivo con esta cuenta: traer todo y luego subir lo que solo existe aquí.
      await db.pending.clear();
      linkedUser = uid;
      const seen = await pull(uid, true);
      for (const t of TABLES) {
        const keys = (await (db as any)[t].toCollection().primaryKeys()) as string[];
        const missing = keys.filter((id) => !seen.has(k(t, id)));
        if (missing.length) await db.pending.bulkPut(missing.map((id) => ({ key: k(t, id), tbl: t, id, ts: Date.now() + Math.random() })));
      }
      await db.kv.put({ key: 'syncUser', value: uid });
      await db.kv.put({ key: 'syncTables:' + uid, value: [...TABLES] });
    }
    linkedUser = uid;
    await catchUpNewTables(uid);
    const errors = await push(uid);
    await pull(uid, false);
    // Escenas que llegaron con Markdown pegado como código: traducirlas y subir la versión corregida.
    if (await fixMarkdownScenes().catch(() => 0)) errors.push(...(await push(uid)));
    await refreshPendingCount();
    if (errors.length) setState({ status: 'error', message: `Algunos cambios no se pudieron subir: ${errors[0]}`, lastSync: Date.now() });
    else setState({ status: 'ok', message: '', lastSync: Date.now() });
  } catch (e: any) {
    setState({ status: navigator.onLine ? 'error' : 'offline', message: e?.message || String(e) });
  }
}

/* ---------------------------------- Autenticación ---------------------------------- */

const redirectTo = () => location.origin + location.pathname;

export async function signIn(email: string, password: string) {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(traducir(error.message));
}

export async function signUp(email: string, password: string): Promise<boolean> {
  const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo() } });
  if (error) throw new Error(traducir(error.message));
  return !!data.session;
}

export async function resetPassword(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: redirectTo() });
  if (error) throw new Error(traducir(error.message));
}

export async function setNewPassword(password: string) {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw new Error(traducir(error.message));
  setState({ recovery: false });
}

export async function signOut(wipeLocal: boolean) {
  await syncNow().catch(() => {});
  await supabase.auth.signOut();
  linkedUser = null;
  await db.kv.delete('syncUser');
  await db.pending.clear();
  if (wipeLocal) {
    await db.transaction('rw', TABLES.map((t) => db[t]), async () => {
      (Dexie.currentTransaction as any).__remote = true;
      for (const t of TABLES) await (db as any)[t].clear();
    });
  }
}

function traducir(msg: string) {
  const m: Record<string, string> = {
    'Invalid login credentials': 'Correo o contraseña incorrectos.',
    'Email not confirmed': 'Aún no has confirmado tu correo. Revisa tu bandeja de entrada.',
    'User already registered': 'Ya existe una cuenta con ese correo.',
    'Password should be at least 6 characters.': 'La contraseña debe tener al menos 6 caracteres.',
    'Signups not allowed for this instance': 'El registro de nuevas cuentas está desactivado.',
  };
  for (const [en, es] of Object.entries(m)) if (msg.includes(en)) return es;
  if (/rate limit/i.test(msg)) return 'Demasiados intentos. Espera unos minutos y vuelve a probar.';
  return msg;
}

/* ------------------------------------ Arranque ------------------------------------ */

let poll: ReturnType<typeof setInterval> | undefined;

export function startSync() {
  supabase.auth.getSession().then(({ data }) => onSession(data.session));
  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') setState({ recovery: true });
    onSession(session);
  });
  window.addEventListener('online', () => {
    // Si la app se abrió sin red con el token caducado, la sesión puede no haberse cargado aún.
    if (!state.session) supabase.auth.getSession().then(({ data }) => onSession(data.session));
    else syncNow();
  });
  window.addEventListener('offline', () => state.session && setState({ status: 'offline' }));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncNow(); else pushNowIfPending(); });
  window.addEventListener('pagehide', () => pushNowIfPending());
}

function pushNowIfPending() { if (state.session && state.pending) syncNow(); }

async function onSession(session: Session | null) {
  const prev = state.session?.user.id;
  setState({ session });
  if (session) {
    if (prev !== session.user.id) {
      // Limpia ?code= de la URL tras confirmar el correo
      if (location.search.includes('code=')) history.replaceState(null, '', location.pathname + location.hash);
      const linked = (await db.kv.get('syncUser'))?.value;
      if (linked === session.user.id) linkedUser = session.user.id;
      syncNow();
      clearInterval(poll);
      poll = setInterval(() => document.visibilityState === 'visible' && syncNow(), POLL_MS);
    }
  } else {
    clearInterval(poll);
    linkedUser = null;
    setState({ status: 'off', message: '', pending: 0 });
  }
}
