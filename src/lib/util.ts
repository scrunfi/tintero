export const uid = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

export function stripHtml(html: string): string {
  if (!html) return '';
  const div = document.createElement('div');
  div.innerHTML = html.replace(/<\/(p|h[1-6]|li|blockquote|div)>/gi, '</$1>\n').replace(/<br\s*\/?>/gi, '\n');
  return (div.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
}

export function countWords(text: string): number {
  if (!text) return 0;
  const m = text.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu);
  return m ? m.length : 0;
}

export const wordsOfHtml = (html: string) => countWords(stripHtml(html));

export const todayStr = (d = new Date()) => {
  const z = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
};

export const fmtNum = (n: number) => n.toLocaleString('es-ES');

export const fmtDate = (ts: number | string) =>
  new Date(ts).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' });

export const fmtDay = (s: string) =>
  s ? new Date(s + (s.length === 10 ? 'T00:00' : '')).toLocaleDateString('es-ES', { dateStyle: 'long' }) : '';

export function debounce<T extends (...a: any[]) => void>(fn: T, ms: number) {
  let t: ReturnType<typeof setTimeout> | undefined;
  let lastArgs: any[] | null = null;
  const d = (...a: any[]) => {
    lastArgs = a;
    clearTimeout(t);
    t = setTimeout(() => { lastArgs = null; fn(...a); }, ms);
  };
  d.flush = () => { if (lastArgs) { clearTimeout(t); const a = lastArgs; lastArgs = null; fn(...a); } };
  return d as T & { flush: () => void };
}

export function download(filename: string, data: Blob | string, mime = 'text/plain;charset=utf-8') {
  const blob = typeof data === 'string' ? new Blob([data], { type: mime }) : data;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Firefox puede tardar en recoger el archivo (p. ej. si pregunta qué hacer con él): no liberarlo antes.
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/** Aviso breve abajo a la derecha. */
export function notify(msg: string, error = false) {
  document.querySelectorAll('.save-toast').forEach((n) => n.remove());
  const d = document.createElement('div');
  d.className = 'pwa-toast save-toast' + (error ? ' danger' : '');
  d.setAttribute('role', 'status');
  d.textContent = msg;
  document.body.appendChild(d);
  setTimeout(() => d.remove(), error ? 12000 : 7000);
}

/**
 * Guarda un archivo pidiendo antes dónde («Guardar como», en Chrome y Edge). El diálogo se abre
 * en el mismo clic, antes de preparar el archivo, así el navegador no lo trata como una descarga
 * automática (que puede bloquear en silencio). En otros navegadores, descarga normal.
 * Devuelve false si se cancela el diálogo.
 */
export async function saveFile(filename: string, produce: () => Promise<Blob | string> | Blob | string, mime = 'text/plain;charset=utf-8'): Promise<boolean> {
  try {
    const picker = (window as any).showSaveFilePicker;
    if (typeof picker === 'function' && window.isSecureContext && window.top === window) {
      let handle: any = null;
      try {
        handle = await picker({ suggestedName: filename });
      } catch (e: any) {
        if (e?.name === 'AbortError') return false;
      }
      if (handle) {
        notify(`Preparando «${filename}»…`);
        const data = await produce();
        const w = await handle.createWritable();
        await w.write(typeof data === 'string' ? new Blob([data], { type: mime }) : data);
        await w.close();
        notify(`✓ Guardado «${handle.name || filename}».`);
        return true;
      }
    }
    notify(`Preparando «${filename}»…`);
    download(filename, await produce(), mime);
    notify(`✓ Descargado «${filename}». Lo encontrarás en la carpeta de descargas del navegador.`);
    return true;
  } catch (e: any) {
    notify(`No se pudo guardar «${filename}»: ${e?.message || e}`, true);
    return false;
  }
}

export const safeName =(s: string) =>
  (s || 'sin-titulo').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_') || 'sin-titulo';

export function readFileAsDataURL(file: File): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}

export async function resizeImage(file: File, max = 1400): Promise<string> {
  const data = await readFileAsDataURL(file);
  if (!file.type.startsWith('image/') || file.type === 'image/svg+xml' || file.type === 'image/gif') return data;
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      if (scale === 1) return res(data);
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      res(c.toDataURL('image/jpeg', 0.88));
    };
    img.onerror = () => res(data);
    img.src = data;
  });
}

export function toRoman(n: number): string {
  const map: [number, string][] = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let s = '';
  for (const [v, r] of map) while (n >= v) { s += r; n -= v; }
  return s;
}

const UNITS = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
const TENS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
export function numberToWords(n: number): string {
  if (n < 30) return UNITS[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ' y ' + UNITS[n % 10] : '');
  if (n === 100) return 'cien';
  if (n < 200) return 'ciento ' + numberToWords(n - 100);
  return String(n);
}

export const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

export function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

export const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
