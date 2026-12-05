import JSZip from 'jszip';
import { db, touchProject, type Chapter } from '../db';
import { blankScene, newProject, nextOrder } from './data';
import { escapeHtml, uid, wordsOfHtml, countWords } from './util';

/** Párrafo leído de un documento de Word u OpenDocument. */
export interface DraftPara {
  text: string;
  html: string;
  heading: boolean;
  bold: boolean;
  pageBreakBefore: boolean;
  /** Primer párrafo de un archivo (cuando se importan varios). */
  fileStart?: string;
}

export type ChapterRule = 'heading' | 'pattern' | 'bold' | 'pagebreak' | 'files' | 'none';
export type SceneRule = 'separator' | 'blank' | 'none';

export const CHAPTER_RULES: { id: ChapterRule; name: string; hint: string }[] = [
  { id: 'heading', name: 'Estilo de título', hint: 'Párrafos con estilo «Título 1», «Título 2»… (Heading)' },
  { id: 'pattern', name: 'Líneas «Capítulo 1»', hint: 'Líneas como «Capítulo 1», «CAPÍTULO III», «Chapter 2», «12» o «IV»' },
  { id: 'bold', name: 'Líneas en negrita', hint: 'Líneas cortas escritas enteras en negrita' },
  { id: 'pagebreak', name: 'Saltos de página', hint: 'Cada salto de página empieza un capítulo' },
  { id: 'files', name: 'Un archivo por capítulo', hint: 'Cada archivo seleccionado es un capítulo' },
  { id: 'none', name: 'Sin capítulos', hint: 'Todo en un único capítulo' },
];

export const SCENE_RULES: { id: SceneRule; name: string; hint: string }[] = [
  { id: 'separator', name: 'Separadores', hint: 'Líneas como «* * *», «***», «#», «§» o «---»' },
  { id: 'blank', name: 'Líneas en blanco', hint: 'Dos o más líneas vacías seguidas' },
  { id: 'none', name: 'Sin escenas', hint: 'Cada capítulo, una sola escena' },
];

const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const isOn = (el: Element | null | undefined) => {
  if (!el) return false;
  const v = el.getAttributeNS(W, 'val') ?? el.getAttribute('w:val');
  return v == null || !/^(0|false|off|none)$/i.test(v);
};
const kids = (el: Element, name: string) => Array.from(el.childNodes).filter((n): n is Element => n.nodeType === 1 && (n as Element).localName === name);
const kid = (el: Element | null | undefined, name: string) => (el ? kids(el, name)[0] : undefined);

function wrap(text: string, f: { b?: boolean; i?: boolean; u?: boolean }) {
  let h = escapeHtml(text);
  if (f.u) h = `<u>${h}</u>`;
  if (f.i) h = `<em>${h}</em>`;
  if (f.b) h = `<strong>${h}</strong>`;
  return h;
}

/* ----------------------------------- DOCX ----------------------------------- */

async function parseDocx(buf: ArrayBuffer): Promise<DraftPara[]> {
  const zip = await JSZip.loadAsync(buf);
  const docXml = await zip.file('word/document.xml')?.async('string');
  if (!docXml) throw new Error('No parece un documento de Word (.docx) válido.');
  const stylesXml = (await zip.file('word/styles.xml')?.async('string')) ?? '';
  const parser = new DOMParser();
  // Estilos de párrafo que son títulos: por nombre o por nivel de esquema.
  const headingStyles = new Set<string>();
  const boldStyles = new Set<string>();
  if (stylesXml) {
    const sd = parser.parseFromString(stylesXml, 'application/xml');
    for (const st of Array.from(sd.getElementsByTagNameNS(W, 'style'))) {
      const id = st.getAttributeNS(W, 'styleId') ?? st.getAttribute('w:styleId') ?? '';
      const name = (kid(st, 'name')?.getAttributeNS(W, 'val') ?? kid(st, 'name')?.getAttribute('w:val') ?? '').toLowerCase();
      const outline = kid(kid(st, 'pPr'), 'outlineLvl');
      if (/^(heading|t[ií]tulo|title)\s*\d*$/.test(name) || /^(heading|ttulo|titulo|title)\d*$/i.test(id) || outline) headingStyles.add(id);
      if (isOn(kid(kid(st, 'rPr'), 'b')) && kid(kid(st, 'rPr'), 'b')) boldStyles.add(id);
    }
  }
  const doc = parser.parseFromString(docXml, 'application/xml');
  const body = doc.getElementsByTagNameNS(W, 'body')[0];
  if (!body) throw new Error('El documento está vacío.');
  const paras: Element[] = [];
  const collect = (el: Element) => {
    for (const ch of Array.from(el.children)) {
      if (ch.localName === 'p') paras.push(ch);
      else if (['tbl', 'tr', 'tc', 'sdt', 'sdtContent', 'customXml'].includes(ch.localName)) collect(ch);
    }
  };
  collect(body);
  const out: DraftPara[] = [];
  let breakPending = false;
  for (const p of paras) {
    const pPr = kid(p, 'pPr');
    const styleId = kid(pPr, 'pStyle')?.getAttributeNS(W, 'val') ?? kid(pPr, 'pStyle')?.getAttribute('w:val') ?? '';
    const heading = headingStyles.has(styleId) || !!kid(pPr, 'outlineLvl');
    let pageBreakBefore = breakPending || isOn(kid(pPr, 'pageBreakBefore')) && !!kid(pPr, 'pageBreakBefore');
    breakPending = !!kid(pPr, 'sectPr'); // un salto de sección termina el párrafo: lo siguiente empieza página
    let text = '';
    let html = '';
    let boldChars = 0, chars = 0;
    const runs: Element[] = [];
    const walk = (el: Element) => {
      for (const ch of Array.from(el.children)) {
        if (ch.localName === 'r') runs.push(ch);
        else if (['hyperlink', 'ins', 'smartTag', 'fldSimple', 'sdt', 'sdtContent', 'customXml'].includes(ch.localName)) walk(ch);
      }
    };
    walk(p);
    for (const r of runs) {
      const rPr = kid(r, 'rPr');
      const f = {
        b: kid(rPr, 'b') ? isOn(kid(rPr, 'b')) : boldStyles.has(styleId),
        i: !!kid(rPr, 'i') && isOn(kid(rPr, 'i')),
        u: !!kid(rPr, 'u') && (kid(rPr, 'u')!.getAttributeNS(W, 'val') ?? 'single') !== 'none',
      };
      for (const c of Array.from(r.children)) {
        if (c.localName === 't') {
          const t = c.textContent ?? '';
          text += t; html += wrap(t, f);
          const n = t.replace(/\s/g, '').length;
          chars += n; if (f.b) boldChars += n;
        } else if (c.localName === 'tab') { text += '\t'; html += ' '; }
        else if (c.localName === 'br') {
          const type = c.getAttributeNS(W, 'type') ?? c.getAttribute('w:type');
          if (type === 'page') {
            if (text.trim()) breakPending = true; // salto al final del párrafo
            else pageBreakBefore = true; // salto al principio
          } else { text += '\n'; html += '<br>'; }
        }
      }
    }
    out.push({ text: text.trim(), html: html.trim(), heading: heading && !!text.trim(), bold: chars > 0 && boldChars === chars, pageBreakBefore });
  }
  return out;
}

/* ----------------------------------- ODT ----------------------------------- */

async function parseOdt(buf: ArrayBuffer): Promise<DraftPara[]> {
  const zip = await JSZip.loadAsync(buf);
  const xml = await zip.file('content.xml')?.async('string');
  if (!xml) throw new Error('No parece un documento OpenDocument (.odt) válido.');
  const stylesXml = (await zip.file('styles.xml')?.async('string')) ?? '';
  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, 'application/xml');
  type St = { bold?: boolean; italic?: boolean; underline?: boolean; breakBefore?: boolean; heading?: boolean; parent?: string };
  const styles = new Map<string, St>();
  const readStyles = (d: Document) => {
    for (const st of Array.from(d.getElementsByTagName('style:style'))) {
      const tp = st.getElementsByTagName('style:text-properties')[0];
      const pp = st.getElementsByTagName('style:paragraph-properties')[0];
      const name = st.getAttribute('style:name') ?? '';
      styles.set(name, {
        bold: tp ? /bold|[6-9]00/.test(tp.getAttribute('fo:font-weight') ?? '') : undefined,
        italic: tp ? (tp.getAttribute('fo:font-style') ?? '') === 'italic' : undefined,
        underline: tp ? !!tp.getAttribute('style:text-underline-style') && tp.getAttribute('style:text-underline-style') !== 'none' : undefined,
        breakBefore: pp?.getAttribute('fo:break-before') === 'page',
        heading: /^(heading|t[ií]tulo)/i.test(name) || st.getAttribute('style:default-outline-level') != null,
        parent: st.getAttribute('style:parent-style-name') ?? undefined,
      });
    }
  };
  if (stylesXml) readStyles(parser.parseFromString(stylesXml, 'application/xml'));
  readStyles(doc);
  const prop = (name: string | null, k: keyof St): boolean => {
    for (let i = 0, n = name; n && i < 10; i++) {
      const s = styles.get(n);
      if (!s) return false;
      if (s[k] !== undefined && k !== 'parent') return !!s[k];
      n = s.parent ?? null;
    }
    return false;
  };
  const body = doc.getElementsByTagName('office:text')[0];
  if (!body) throw new Error('El documento está vacío.');
  const out: DraftPara[] = [];
  const blocks: Element[] = [];
  const collect = (el: Element) => {
    for (const ch of Array.from(el.children)) {
      if (ch.tagName === 'text:p' || ch.tagName === 'text:h') blocks.push(ch);
      else if (['text:section', 'text:list', 'text:list-item', 'table:table', 'table:table-row', 'table:table-cell'].includes(ch.tagName)) collect(ch);
    }
  };
  collect(body);
  for (const b of blocks) {
    const pStyle = b.getAttribute('text:style-name');
    const base = { b: prop(pStyle, 'bold'), i: prop(pStyle, 'italic'), u: prop(pStyle, 'underline') };
    let text = '', html = '', chars = 0, boldChars = 0;
    const walk = (n: Node, f: { b: boolean; i: boolean; u: boolean }) => {
      if (n.nodeType === 3) {
        const t = n.textContent ?? '';
        text += t; html += wrap(t, f);
        const c = t.replace(/\s/g, '').length; chars += c; if (f.b) boldChars += c;
        return;
      }
      const el = n as Element;
      if (el.tagName === 'text:s') { const c = +(el.getAttribute('text:c') ?? 1); text += ' '.repeat(c); html += ' '.repeat(c); return; }
      if (el.tagName === 'text:tab') { text += '\t'; html += ' '; return; }
      if (el.tagName === 'text:line-break') { text += '\n'; html += '<br>'; return; }
      if (['text:note', 'office:annotation', 'text:bookmark', 'text:bookmark-start', 'text:bookmark-end'].includes(el.tagName)) return;
      let g = f;
      if (el.tagName === 'text:span') {
        const sn = el.getAttribute('text:style-name');
        const s = sn ? styles.get(sn) : undefined;
        g = { b: s?.bold ?? f.b, i: s?.italic ?? f.i, u: s?.underline ?? f.u };
      }
      for (const c of Array.from(el.childNodes)) walk(c, g);
    };
    for (const c of Array.from(b.childNodes)) walk(c, base);
    out.push({
      text: text.trim(), html: html.trim(),
      heading: (b.tagName === 'text:h' || prop(pStyle, 'heading')) && !!text.trim(),
      bold: chars > 0 && boldChars === chars,
      pageBreakBefore: prop(pStyle, 'breakBefore'),
    });
  }
  return out;
}

/** Lee uno o varios archivos .docx / .odt (en el orden dado). */
export async function readDraftFiles(files: File[]): Promise<DraftPara[]> {
  const all: DraftPara[] = [];
  for (const f of files) {
    const buf = await f.arrayBuffer();
    const name = f.name.toLowerCase();
    let paras: DraftPara[];
    if (name.endsWith('.docx')) paras = await parseDocx(buf);
    else if (name.endsWith('.odt')) paras = await parseOdt(buf);
    else throw new Error(`«${f.name}»: solo se pueden importar archivos .docx u .odt. Desde Google Docs, Pages o Scrivener, expórtalo antes a Word.`);
    const first = paras.findIndex((p) => p.text);
    if (first >= 0) paras[first].fileStart = f.name.replace(/\.(docx|odt)$/i, '');
    else paras.push({ text: '', html: '', heading: false, bold: false, pageBreakBefore: false, fileStart: f.name.replace(/\.(docx|odt)$/i, '') });
    all.push(...paras);
  }
  return all;
}

/* ------------------------------ Estructura ------------------------------ */

export interface DraftScene { title: string; html: string; words: number }
export interface DraftChapter { title: string; scenes: DraftScene[] }

const CHAPTER_LINE = /^(cap[ií]tulo|chapter|cap\.)\s+([\p{L}\p{N}]+)\b.{0,80}$|^([IVXLCDM]+|\d{1,3})\.?$/iu;
const SEPARATOR = /^\s*(?:(?:\*\s*){1,5}|#{1,3}|§|(?:[-~—_·•=]\s*){3,}|(?:\*\s+){2}\*)\s*$/;
const isShort = (t: string) => t.length > 0 && t.length <= 100 && !t.includes('\n');

function isChapterStart(p: DraftPara, rule: ChapterRule) {
  switch (rule) {
    case 'heading': return p.heading;
    case 'pattern': return isShort(p.text) && CHAPTER_LINE.test(p.text);
    case 'bold': return p.bold && isShort(p.text) && !SEPARATOR.test(p.text);
    case 'pagebreak': return p.pageBreakBefore;
    case 'files': return !!p.fileStart;
    default: return false;
  }
}

/** Divide los párrafos en capítulos y escenas según las reglas elegidas. */
export function buildStructure(paras: DraftPara[], chRule: ChapterRule, scRule: SceneRule): DraftChapter[] {
  const chapters: { title: string; paras: DraftPara[] }[] = [];
  let cur: { title: string; paras: DraftPara[] } | null = null;
  for (const p of paras) {
    if (isChapterStart(p, chRule)) {
      // En los saltos de página y archivos, el título es la primera línea si es corta; si no, se numera.
      if (chRule === 'pagebreak' || chRule === 'files') {
        cur = { title: '', paras: [] };
        chapters.push(cur);
        if (p.text) cur.paras.push(p);
        if (chRule === 'files') cur.title = p.fileStart || '';
        continue;
      }
      cur = { title: p.text, paras: [] };
      chapters.push(cur);
      continue;
    }
    if (!cur) {
      if (!p.text) continue;
      cur = { title: '', paras: [] };
      chapters.push(cur);
    }
    cur.paras.push(p);
  }
  // Título a partir de la primera línea corta (saltos de página) o numeración.
  chapters.forEach((c, i) => {
    if (chRule === 'pagebreak' || (!c.title && chRule !== 'files')) {
      const first = c.paras.find((p) => p.text);
      if (first && isShort(first.text) && first.text.length <= 80 && !/[.,;:]$/.test(first.text) && !/^[—–\-«"“¿¡]/.test(first.text) && (first.heading || first.bold || CHAPTER_LINE.test(first.text) || chRule === 'pagebreak')) {
        c.title = first.text;
        c.paras.splice(c.paras.indexOf(first), 1);
      }
    }
    if (!c.title) c.title = `Capítulo ${i + 1}`;
  });

  return chapters.map((c) => {
    const scenes: DraftParaGroup[] = [[]];
    let blanks = 0;
    for (const p of c.paras) {
      if (!p.text) {
        blanks++;
        continue;
      }
      const sepLine = SEPARATOR.test(p.text);
      const brk = (scRule === 'separator' && sepLine) || (scRule === 'blank' && blanks >= 2);
      blanks = 0;
      if (brk && scenes[scenes.length - 1].length) scenes.push([]);
      if (scRule === 'separator' && sepLine) continue;
      scenes[scenes.length - 1].push(p);
    }
    const list = scenes.filter((s, i) => s.length || i === 0).map((s, i) => {
      const html = s.map((p) => (p.heading ? `<h3>${p.html}</h3>` : `<p>${p.html}</p>`)).join('');
      return { title: `Escena ${i + 1}`, html, words: wordsOfHtml(html) };
    });
    return { title: c.title, scenes: list };
  }).filter((c) => c.scenes.some((s) => s.words) || c.title);
}
type DraftParaGroup = DraftPara[];

export function summarize(chs: DraftChapter[]) {
  return { chapters: chs.length, scenes: chs.reduce((a, c) => a + c.scenes.length, 0), words: chs.reduce((a, c) => a + c.scenes.reduce((b, s) => b + s.words, 0), 0) };
}

/** Regla de capítulos más probable para este documento. */
export function guessRules(paras: DraftPara[], multipleFiles: boolean): { ch: ChapterRule; sc: SceneRule } {
  const count = (r: ChapterRule) => paras.filter((p) => isChapterStart(p, r)).length;
  let ch: ChapterRule = 'none';
  if (count('heading') >= 2) ch = 'heading';
  else if (count('pattern') >= 2) ch = 'pattern';
  else if (multipleFiles) ch = 'files';
  else if (count('bold') >= 2 && count('bold') <= paras.length / 5) ch = 'bold';
  else if (count('pagebreak') >= 1) ch = 'pagebreak';
  let sc: SceneRule = 'none';
  if (paras.some((p) => SEPARATOR.test(p.text) && p.text)) sc = 'separator';
  else {
    let b = 0, found = false;
    for (const p of paras) { if (!p.text) b++; else { if (b >= 2) found = true; b = 0; } }
    if (found) sc = 'blank';
  }
  return { ch, sc };
}

/** Crea los capítulos y escenas: en un proyecto nuevo (title) o al final de uno existente (projectId). */
export async function importDraft(chs: DraftChapter[], target: { projectId: string } | { title: string }): Promise<string> {
  let projectId: string;
  if ('title' in target) {
    const p = newProject({ title: target.title });
    await db.projects.add(p);
    projectId = p.id;
  } else projectId = target.projectId;
  let order = await nextOrder('chapters', (c) => c.projectId === projectId);
  await db.transaction('rw', db.chapters, db.scenes, async () => {
    for (const c of chs) {
      const ch: Chapter = { id: uid(), projectId, partId: null, title: c.title, reason: '', notes: '', order: order++, createdAt: Date.now() };
      await db.chapters.add(ch);
      for (const [i, s] of c.scenes.entries()) {
        const sc = blankScene(projectId, ch.id, s.title, i);
        sc.content = s.html;
        sc.words = s.words || countWords(s.html.replace(/<[^>]+>/g, ' '));
        await db.scenes.add(sc);
      }
    }
  });
  touchProject(projectId);
  return projectId;
}
