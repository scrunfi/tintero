/* ------------------------------------ MOBI ------------------------------------
 * Generador de libros .mobi (Mobipocket 6, el formato clásico de Kindle) hecho en el
 * propio navegador. Estructura del archivo (base de datos Palm «BOOK/MOBI»):
 *   registro 0      → cabeceras PalmDOC + MOBI + EXTH (metadatos) y título
 *   registros 1..n  → el texto en HTML de Mobipocket, en trozos de 4096 bytes (UTF-8)
 *   imágenes        → la portada en JPEG
 *   FLIS, FCIS, EOF → registros finales que esperan los lectores Kindle
 * Los enlaces internos (índice) usan «filepos»: la posición en bytes dentro del texto.
 */
import type { CompileSettings } from '../db';
import type { Compiled, MatterPage } from './export';
import { escapeHtml } from './util';

const RECORD_SIZE = 4096;
const enc = new TextEncoder();

/* ----------------------------- HTML simplificado ----------------------------- */

const KEEP = new Set(['p', 'br', 'b', 'strong', 'i', 'em', 'u', 'sub', 'sup', 'blockquote', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'code']);
const RENAME: Record<string, string> = { s: 'strike', del: 'strike', strike: 'strike', pre: 'blockquote', div: 'p' };

/** El lector de Kindle no entiende CSS: deja solo etiquetas básicas y pasa la alineación a «align». */
function simplify(html: string): string {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const walk = (n: Node): string => {
    if (n.nodeType === Node.TEXT_NODE) return escapeHtml(n.textContent || '');
    if (n.nodeType !== Node.ELEMENT_NODE) return '';
    const el = n as HTMLElement;
    const inner = Array.from(el.childNodes).map(walk).join('');
    const tag = el.tagName.toLowerCase();
    const out = RENAME[tag] ?? (KEEP.has(tag) ? tag : '');
    if (!out) return inner;
    if (out === 'br' || out === 'hr') return `<${out}/>`;
    const align = el.style?.textAlign;
    const attr = align && ['center', 'right', 'justify'].includes(align) ? ` align="${align}"` : '';
    return `<${out}${attr}>${inner}</${out}>`;
  };
  return Array.from(doc.body.firstElementChild!.childNodes).map(walk).join('');
}

/* --------------------------- Texto del libro (HTML) --------------------------- */

const BREAK = '<mbp:pagebreak/>';
// Marcas internas: \u0001n\u0001 = destino n · \u0002n\u0002 = enlace al destino n (10 dígitos)
const target = (n: number) => `\u0001${n}\u0001`;
const link = (n: number) => `filepos=\u0002${n}\u0002`;

function bookHtml(c: Compiled, s: CompileSettings, hasCover: boolean) {
  const p = c.project;
  const toc: { id: number; title: string }[] = [];
  let next = 2; // 0 = índice, 1 = inicio de la lectura
  const parts: string[] = [];
  const page = (body: string) => parts.push(BREAK + body);
  const matter = (m: MatterPage) => {
    const id = next++;
    if (m.title) toc.push({ id, title: m.title });
    const align = m.cls === 'matter' ? '' : ' align="right"';
    const html = m.cls === 'dedication' ? m.html.replace(/<p>/g, `<p${align}><i>`).replace(/<\/p>/g, '</i></p>') : m.html.replace(/<p>/g, `<p${align}>`);
    page(`${target(id)}${m.cls !== 'matter' ? '<br/><br/><br/><br/>' : ''}${m.title ? `<h2 align="center">${escapeHtml(m.title)}</h2>` : ''}${simplify(html)}`);
  };

  if (hasCover) parts.push('<p align="center"><img recindex="00001"/></p>');
  c.beforeTitle.forEach(matter);
  if (s.titlePage) {
    page(`<br/><br/><br/><br/><h1 align="center">${escapeHtml(p.title)}</h1>${p.subtitle ? `<p align="center"><i>${escapeHtml(p.subtitle)}</i></p>` : ''}${p.author ? `<br/><br/><p align="center">${escapeHtml(p.author)}</p>` : ''}`);
  }
  c.front.forEach(matter);
  const tocAt = parts.length;
  let first = true;
  c.chapters.forEach((ch, i) => {
    let body = '';
    if (ch.part) {
      const id = next++;
      toc.push({ id, title: ch.part });
      page(`${target(id)}<br/><br/><br/><br/><h1 align="center">${escapeHtml(ch.part)}</h1>`);
    }
    const id = next++;
    const title = ch.heading || `Capítulo ${i + 1}`;
    toc.push({ id, title });
    body += (first ? target(1) : '') + target(id);
    first = false;
    if (ch.heading) body += `<h2 align="center">${escapeHtml(ch.heading)}</h2>`;
    ch.scenes.forEach((sc, j) => {
      if (j > 0 && s.sceneSeparator) body += `<p align="center">${escapeHtml(s.sceneSeparator)}</p>`;
      if (s.sceneTitles && sc.title) body += `<h3 align="center">${escapeHtml(sc.title)}</h3>`;
      body += simplify(sc.html);
    });
    page(body);
  });
  c.back.forEach(matter);
  if (first) parts.push(target(1));

  const tocHtml = `${BREAK}${target(0)}<h2 align="center">Índice</h2>${toc.map((t) => `<p><a ${link(t.id)}>${escapeHtml(t.title)}</a></p>`).join('')}`;
  parts.splice(tocAt, 0, tocHtml);

  const guide = `<guide><reference type="toc" title="Índice" ${link(0)}/><reference type="text" title="Comienzo" ${link(1)}/></guide>`;
  const raw = `<html><head>${guide}</head><body>${parts.join('')}${BREAK}</body></html>`;

  // Sustituir marcas por posiciones en bytes
  const tokens = raw.split(/(\u0001\d+\u0001|\u0002\d+\u0002)/);
  const pos = new Map<number, number>();
  let len = 0;
  for (const t of tokens) {
    if (t.startsWith('\u0001')) pos.set(+t.slice(1, -1), len);
    else if (t.startsWith('\u0002')) len += 10;
    else len += enc.encode(t).length;
  }
  const html = tokens.map((t) => t.startsWith('\u0001') ? '' : t.startsWith('\u0002') ? String(pos.get(+t.slice(1, -1)) ?? 0).padStart(10, '0') : t).join('');
  return enc.encode(html);
}

/* --------------------------------- Portada --------------------------------- */

/** Pasa la portada a JPEG (lo que mejor leen todos los Kindle) y la ajusta de tamaño y peso. */
async function coverJpeg(dataUrl: string): Promise<Uint8Array | null> {
  try {
    const img = new Image();
    img.src = dataUrl;
    await img.decode();
    const scale = Math.min(1, 1600 / img.naturalHeight, 1200 / img.naturalWidth);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const q of [0.9, 0.8, 0.7, 0.6, 0.5, 0.4]) {
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', q));
      if (blob && (blob.size <= 120_000 || q === 0.4)) return new Uint8Array(await blob.arrayBuffer());
    }
  } catch { /* portada ilegible: el libro sale sin ella */ }
  return null;
}

/* ------------------------------ Escritura binaria ------------------------------ */

class Bytes {
  private parts: number[] = [];
  u8(n: number) { this.parts.push(n & 0xff); return this; }
  u16(n: number) { return this.u8(n >>> 8).u8(n); }
  u32(n: number) { return this.u16(n >>> 16).u16(n & 0xffff); }
  raw(b: ArrayLike<number>) { for (let i = 0; i < b.length; i++) this.parts.push(b[i]); return this; }
  str(s: string) { return this.raw(enc.encode(s)); }
  zeros(n: number) { for (let i = 0; i < n; i++) this.parts.push(0); return this; }
  get length() { return this.parts.length; }
  out() { return Uint8Array.from(this.parts); }
}

/** Trozos de 4096 bytes. Si un carácter queda partido, se añaden sus bytes restantes y
 *  un byte final con cuántos son («multibyte trailing entry», bandera 1 de la cabecera). */
function textRecords(text: Uint8Array): Uint8Array[] {
  const recs: Uint8Array[] = [];
  for (let pos = 0; pos < text.length; pos += RECORD_SIZE) {
    const end = Math.min(pos + RECORD_SIZE, text.length);
    let extra = 0;
    if (end < text.length) {
      // Retroceder hasta el inicio del último carácter del trozo
      let start = end - 1;
      while (start > pos && (text[start] & 0xc0) === 0x80) start--;
      const lead = text[start];
      const need = lead >= 0xf0 ? 4 : lead >= 0xe0 ? 3 : lead >= 0xc0 ? 2 : 1;
      extra = Math.max(0, start + need - end);
    }
    const r = new Uint8Array(end - pos + extra + 1);
    r.set(text.subarray(pos, end + extra));
    r[r.length - 1] = extra;
    recs.push(r);
  }
  return recs;
}

function exth(items: [number, Uint8Array][]) {
  const body = new Bytes();
  for (const [type, data] of items) body.u32(type).u32(data.length + 8).raw(data);
  const len = 12 + body.length;
  const b = new Bytes().str('EXTH').u32(len).u32(items.length).raw(body.out());
  b.zeros((4 - (len % 4)) % 4);
  return b.out();
}

const u32b = (n: number) => new Bytes().u32(n).out();
const LOCALES: Record<string, number> = { es: 10, en: 9, fr: 12, de: 7, it: 16, pt: 22, ca: 3 };

export async function compiledToMobi(c: Compiled, s: CompileSettings): Promise<Blob> {
  const p = c.project;
  const cover = p.cover ? await coverJpeg(p.cover) : null;
  const text = bookHtml(c, s, !!cover);
  const texts = textRecords(text);

  const records: Uint8Array[] = [new Uint8Array(0)]; // el 0 se rellena al final
  records.push(...texts);
  const firstNonBook = records.length;
  let firstImage = 0xffffffff;
  if (cover) { firstImage = records.length; records.push(cover); }
  const lastContent = records.length - 1;
  const flis = records.length;
  records.push(Uint8Array.from([0x46, 0x4c, 0x49, 0x53, 0, 0, 0, 8, 0, 0x41, 0, 0, 0, 0, 0, 0, 0xff, 0xff, 0xff, 0xff, 0, 1, 0, 3, 0, 0, 0, 3, 0, 0, 0, 1, 0xff, 0xff, 0xff, 0xff]));
  const fcis = records.length;
  records.push(new Bytes().str('FCIS').raw([0, 0, 0, 0x14, 0, 0, 0, 0x10, 0, 0, 0, 1, 0, 0, 0, 0]).u32(text.length)
    .raw([0, 0, 0, 0, 0, 0, 0, 0x20, 0, 0, 0, 8, 0, 1, 0, 1, 0, 0, 0, 0]).out());
  records.push(Uint8Array.from([0xe9, 0x8e, 0x0d, 0x0a]));

  // Metadatos
  const lang = (p.language || 'es').slice(0, 2).toLowerCase();
  const meta: [number, Uint8Array][] = [];
  if (p.author) meta.push([100, enc.encode(p.author)]);
  meta.push([106, enc.encode(new Date().toISOString())]);
  meta.push([503, enc.encode(p.title)]);
  meta.push([524, enc.encode(lang)]);
  meta.push([501, enc.encode('EBOK')]);
  if (cover) meta.push([201, u32b(0)], [202, u32b(0)], [203, u32b(0)]);
  const exthBytes = exth(meta);
  const title = enc.encode(p.title || 'Sin título');

  const MOBI_LEN = 232;
  const r0 = new Bytes();
  // PalmDOC
  r0.u16(1).u16(0).u32(text.length).u16(texts.length).u16(RECORD_SIZE).u16(0).u16(0);
  // MOBI
  r0.str('MOBI').u32(MOBI_LEN).u32(2).u32(65001).u32((Math.random() * 0xffffffff) >>> 0).u32(6);
  for (let i = 0; i < 10; i++) r0.u32(0xffffffff); // índices ortográfico, inflexión, nombres, claves y extra 0–5
  r0.u32(firstNonBook);
  r0.u32(16 + MOBI_LEN + exthBytes.length).u32(title.length); // nombre completo
  r0.u32(LOCALES[lang] ?? 0).u32(0).u32(0).u32(6); // idioma, entrada, salida, versión mínima
  r0.u32(firstImage);
  r0.u32(0).u32(0).u32(0).u32(0); // huffman
  r0.u32(0x50); // hay EXTH
  r0.zeros(32);
  r0.u32(0xffffffff).u32(0).u32(0).u32(0); // sin DRM
  r0.zeros(12);
  r0.u16(1).u16(lastContent).u32(1);
  r0.u32(fcis).u32(1).u32(flis).u32(1);
  r0.zeros(8);
  r0.u32(0xffffffff).u32(0).u32(0xffffffff).u32(0xffffffff);
  r0.u32(1); // bandera de bytes extra: caracteres partidos entre registros
  r0.u32(0xffffffff); // sin INDX
  r0.raw(exthBytes).raw(title).zeros(2);
  r0.zeros((4 - (r0.length % 4)) % 4);
  records[0] = r0.out();

  // Cabecera de la base de datos Palm
  const n = records.length;
  const head = new Bytes();
  const name = (p.title || 'Libro').normalize('NFD').replace(/[^\x20-\x7e]/g, '').replace(/[^A-Za-z0-9]+/g, '_').slice(0, 31);
  const nameBytes = enc.encode(name);
  head.raw(nameBytes).zeros(32 - nameBytes.length);
  const now = Math.floor(Date.now() / 1000);
  head.u16(0).u16(0).u32(now).u32(now).u32(0).u32(0).u32(0).u32(0);
  head.str('BOOK').str('MOBI').u32(2 * n - 1).u32(0).u16(n);
  let offset = 78 + 8 * n + 2;
  for (let i = 0; i < n; i++) {
    head.u32(offset).u8(0).u8((2 * i) >>> 16).u16((2 * i) & 0xffff);
    offset += records[i].length;
  }
  head.zeros(2);
  return new Blob([head.out(), ...records], { type: 'application/x-mobipocket-ebook' });
}
