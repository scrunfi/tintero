import JSZip from 'jszip';
import { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, PageBreak } from 'docx';
import { db, type Character, type CompileSettings, type Project } from '../db';
import { orderedManuscript } from './data';
import { CHARACTER_SECTIONS } from './constants';
import { compiledToMobi } from './mobi';
import { saveFile, safeName, stripHtml, toRoman, numberToWords, cap, escapeHtml } from './util';

export interface CompiledChapter { id: string; part?: string; heading: string; scenes: { title: string; html: string }[] }
/** Página de cortesía: dedicatoria, epígrafe, agradecimientos… */
export interface MatterPage { key: string; title: string; html: string; cls: 'dedication' | 'epigraph' | 'matter' }
export interface Compiled { project: Project; chapters: CompiledChapter[]; beforeTitle: MatterPage[]; front: MatterPage[]; back: MatterPage[] }

const textToParas = (t: string) => t.trim().split(/\n{2,}/).map((p) => `<p>${escapeHtml(p.trim()).replace(/\n/g, '<br>')}</p>`).join('');

/** Páginas alrededor de la novela según lo escrito en el proyecto (las vacías no se incluyen). */
export function matterPages(p: Project) {
  const m = p.matter || {};
  const beforeTitle: MatterPage[] = [], front: MatterPage[] = [], back: MatterPage[] = [];
  const page = (key: string, title: string, text: string | undefined, cls: MatterPage['cls'] = 'matter'): MatterPage | null =>
    text?.trim() ? { key, title, html: textToParas(text), cls } : null;
  const other = page('otros', p.author ? `Otros libros de ${p.author}` : 'Otros libros', m.otherBooks);
  const ded = page('dedicatoria', '', m.dedication, 'dedication');
  const epi = page('epigrafe', '', m.epigraph, 'epigraph');
  const note = page('nota', m.authorNoteTitle?.trim() || 'Nota del autor', m.authorNote);
  const ack = page('agradecimientos', 'Agradecimientos', m.acknowledgments);
  const about = page('sobre', m.aboutAuthorTitle?.trim() || 'Sobre el autor', m.aboutAuthor);
  if (other && !m.otherBooksAtEnd) beforeTitle.push(other);
  if (ded) front.push(ded);
  if (epi) front.push(epi);
  if (note && !m.authorNoteAtEnd) front.push(note);
  // Los agradecimientos van al final salvo que se pidan al principio.
  if (ack && m.acknowledgmentsAtEnd === false) front.push(ack);
  if (note && m.authorNoteAtEnd) back.push(note);
  if (ack && m.acknowledgmentsAtEnd !== false) back.push(ack);
  if (about) back.push(about);
  if (other && m.otherBooksAtEnd) back.push(other);
  return { beforeTitle, front, back };
}

export function cleanHtml(html: string): string {
  if (!html) return '';
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  doc.querySelectorAll('span[data-comment]').forEach((el) => el.replaceWith(...Array.from(el.childNodes)));
  return doc.body.firstElementChild!.innerHTML;
}

function chapterLabel(n: number, s: CompileSettings) {
  switch (s.chapterNumbering) {
    case 'arabic': return `${s.chapterPrefix} ${n}`.trim();
    case 'roman': return `${s.chapterPrefix} ${toRoman(n)}`.trim();
    case 'words': return `${s.chapterPrefix} ${numberToWords(n)}`.trim();
    default: return '';
  }
}

export async function compile(projectId: string, s: CompileSettings, chapterIds?: string[]): Promise<Compiled> {
  const project = (await db.projects.get(projectId))!;
  const parts = await db.parts.where('projectId').equals(projectId).toArray();
  const partName = new Map(parts.map((p) => [p.id, p.title]));
  const ms = await orderedManuscript(projectId);
  const chapters: CompiledChapter[] = [];
  let n = 0;
  let lastPart: string | null = null;
  for (const { chapter, scenes } of ms) {
    if (chapterIds && !chapterIds.includes(chapter.id)) continue;
    const sc = scenes.filter((x) => !s.onlyIncluded || x.include);
    n++;
    const label = chapterLabel(n, s);
    const generic = /^cap[ií]tulo\s+[\wáéíóú]+$/i.test(chapter.title.trim());
    const title = generic && label ? '' : chapter.title;
    const heading = s.chapterTitles ? (label ? `${label}${title ? '. ' + title : ''}` : chapter.title) : label;
    let part: string | undefined;
    if (s.includeParts && chapter.partId && chapter.partId !== lastPart) part = partName.get(chapter.partId);
    lastPart = chapter.partId;
    chapters.push({ id: chapter.id, part, heading, scenes: sc.map((x) => ({ title: x.title, html: cleanHtml(x.content) })) });
  }
  return { project, chapters, ...matterPages(project) };
}

function matterHtml(m: MatterPage) {
  return `<section class="matter ${m.cls}">${m.title ? `<h2>${escapeHtml(m.title)}</h2>` : ''}${m.html}</section>`;
}

export function compiledToHtmlBody(c: Compiled, s: CompileSettings) {
  const p = c.project;
  let out = c.beforeTitle.map(matterHtml).join('');
  if (s.titlePage) {
    out += `<section class="title-page"><h1 class="book-title">${escapeHtml(p.title)}</h1>${p.subtitle ? `<p class="subtitle">${escapeHtml(p.subtitle)}</p>` : ''}${p.author ? `<p class="author">${escapeHtml(p.author)}</p>` : ''}</section>`;
  }
  out += c.front.map(matterHtml).join('');
  for (const ch of c.chapters) {
    if (ch.part) out += `<section class="part"><h1 class="part-title">${escapeHtml(ch.part)}</h1></section>`;
    out += `<section class="chapter">${ch.heading ? `<h2>${escapeHtml(ch.heading)}</h2>` : ''}`;
    ch.scenes.forEach((sc, i) => {
      if (i > 0 && s.sceneSeparator) out += `<p class="sep">${escapeHtml(s.sceneSeparator)}</p>`;
      if (s.sceneTitles && sc.title) out += `<h3>${escapeHtml(sc.title)}</h3>`;
      out += sc.html;
    });
    out += `</section>`;
  }
  out += c.back.map(matterHtml).join('');
  return out;
}

function bookCss(s: CompileSettings) {
  return `body{font-family:'${s.font}',Georgia,serif;font-size:${s.fontSize}pt;line-height:${s.lineHeight};color:#111;max-width:42em;margin:0 auto;padding:2em}
p{margin:0;text-indent:1.5em;text-align:justify}h2+p,h3+p,.sep+p,blockquote p{text-indent:0}
h1,h2,h3{font-weight:600;text-align:center}h2{margin:3em 0 1.5em;font-size:1.5em}h3{font-size:1.1em;margin:1.5em 0 .8em}
.sep{text-align:center;text-indent:0;margin:1.2em 0}.title-page{text-align:center;padding-top:30vh}
.book-title{font-size:2.4em;margin-bottom:.3em}.subtitle{text-indent:0;text-align:center;font-style:italic;font-size:1.2em}.author{text-indent:0;text-align:center;margin-top:2em;font-size:1.2em}
.part{text-align:center;padding-top:30vh}.matter{margin:3em 0}.matter.dedication,.matter.epigraph{padding-top:20vh}.dedication p{text-align:right;text-indent:0;font-style:italic}.epigraph p{text-align:right;text-indent:0;font-size:.95em;margin-left:40%}.part-title{font-size:2em}blockquote{margin:1em 2em;font-style:italic}
mark{background:none}
@media print{body{padding:0;max-width:none}.chapter,.part,.title-page,.matter{page-break-before:always}body>section:first-child{page-break-before:avoid}@page{margin:2.5cm 2.2cm}}`;
}

export function fullHtml(c: Compiled, s: CompileSettings) {
  return `<!doctype html><html lang="${c.project.language || 'es'}"><head><meta charset="utf-8"><title>${escapeHtml(c.project.title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Literata:ital,wght@0,400;0,600;1,400&family=EB+Garamond:ital@0;1&family=Courier+Prime&family=Atkinson+Hyperlegible:ital,wght@0,400;0,700;1,400&family=Roboto+Mono&display=swap" rel="stylesheet">
<style>${bookCss(s)}</style></head><body>${compiledToHtmlBody(c, s)}</body></html>`;
}

export function printHtml(html: string) {
  const iframe = document.createElement('iframe');
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(iframe);
  const d = iframe.contentDocument!;
  d.open(); d.write(html); d.close();
  const go = () => { iframe.contentWindow!.focus(); iframe.contentWindow!.print(); setTimeout(() => iframe.remove(), 60000); };
  setTimeout(go, 900);
}

/* ------------------------------ Texto / Markdown ------------------------------ */

function htmlToMarkdown(html: string) {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const inline = (n: Node): string => {
    if (n.nodeType === 3) return n.textContent || '';
    const el = n as HTMLElement;
    const inner = Array.from(el.childNodes).map(inline).join('');
    switch (el.tagName) {
      case 'STRONG': case 'B': return inner.trim() ? `**${inner}**` : inner;
      case 'EM': case 'I': return inner.trim() ? `*${inner}*` : inner;
      case 'S': return `~~${inner}~~`;
      case 'BR': return '  \n';
      default: return inner;
    }
  };
  const blocks: string[] = [];
  const walk = (el: Element) => {
    for (const ch of Array.from(el.children)) {
      const t = ch.tagName;
      if (t === 'P') blocks.push(inline(ch));
      else if (/^H[1-6]$/.test(t)) blocks.push('#'.repeat(+t[1] + 1) + ' ' + inline(ch));
      else if (t === 'BLOCKQUOTE') blocks.push(Array.from(ch.children).map((c) => '> ' + inline(c)).join('\n'));
      else if (t === 'UL') blocks.push(Array.from(ch.children).map((li) => '- ' + inline(li)).join('\n'));
      else if (t === 'OL') blocks.push(Array.from(ch.children).map((li, i) => `${i + 1}. ` + inline(li)).join('\n'));
      else if (t === 'HR') blocks.push('---');
      else blocks.push(inline(ch));
    }
  };
  walk(doc.body.firstElementChild!);
  return blocks.join('\n\n');
}

export function compiledToMarkdown(c: Compiled, s: CompileSettings) {
  const p = c.project;
  const mm = (m: MatterPage) => `${m.title ? `\n## ${m.title}\n\n` : '\n'}${htmlToMarkdown(m.html)}\n\n`;
  let out = c.beforeTitle.map(mm).join('') + `# ${p.title}\n\n${p.subtitle ? `*${p.subtitle}*\n\n` : ''}${p.author ? `${p.author}\n\n` : ''}`;
  out += c.front.map(mm).join('');
  for (const ch of c.chapters) {
    if (ch.part) out += `\n# ${ch.part}\n\n`;
    if (ch.heading) out += `\n## ${ch.heading}\n\n`;
    ch.scenes.forEach((sc, i) => {
      if (i > 0 && s.sceneSeparator) out += `\n${s.sceneSeparator}\n\n`;
      if (s.sceneTitles && sc.title) out += `### ${sc.title}\n\n`;
      out += htmlToMarkdown(sc.html) + '\n\n';
    });
  }
  out += c.back.map(mm).join('');
  return out;
}

export function compiledToText(c: Compiled, s: CompileSettings) {
  const p = c.project;
  const mt = (m: MatterPage) => `${m.title ? `\n\n${m.title}\n\n` : '\n\n'}${stripHtml(m.html)}\n`;
  let out = c.beforeTitle.map(mt).join('') + `${p.title.toUpperCase()}\n${p.subtitle ? p.subtitle + '\n' : ''}${p.author ? '\n' + p.author + '\n' : ''}\n\n`;
  out += c.front.map(mt).join('');
  for (const ch of c.chapters) {
    if (ch.part) out += `\n\n${ch.part.toUpperCase()}\n\n`;
    if (ch.heading) out += `\n\n${ch.heading}\n\n`;
    ch.scenes.forEach((sc, i) => {
      if (i > 0 && s.sceneSeparator) out += `\n${s.sceneSeparator}\n\n`;
      if (s.sceneTitles && sc.title) out += `${sc.title}\n\n`;
      out += stripHtml(sc.html) + '\n';
    });
  }
  out += c.back.map(mt).join('');
  return out;
}

/* ------------------------------------ DOCX ------------------------------------ */

function inlineRuns(node: Node, fmt: { b?: boolean; i?: boolean; u?: boolean; s?: boolean } = {}, size?: number, font?: string): TextRun[] {
  if (node.nodeType === 3) {
    const text = node.textContent || '';
    return text ? [new TextRun({ text, bold: fmt.b, italics: fmt.i, underline: fmt.u ? {} : undefined, strike: fmt.s, size, font })] : [];
  }
  const el = node as HTMLElement;
  if (el.tagName === 'BR') return [new TextRun({ break: 1 })];
  const f = { ...fmt };
  if (['STRONG', 'B'].includes(el.tagName)) f.b = true;
  if (['EM', 'I'].includes(el.tagName)) f.i = true;
  if (el.tagName === 'U') f.u = true;
  if (el.tagName === 'S') f.s = true;
  return Array.from(el.childNodes).flatMap((c) => inlineRuns(c, f, size, font));
}

function alignOf(el: Element) {
  const a = (el as HTMLElement).style?.textAlign;
  return a === 'center' ? AlignmentType.CENTER : a === 'right' ? AlignmentType.RIGHT : a === 'justify' ? AlignmentType.JUSTIFIED : undefined;
}

function htmlToDocx(html: string, s: CompileSettings, firstIndent = true): Paragraph[] {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const size = s.fontSize * 2;
  const out: Paragraph[] = [];
  let first = true;
  const spacing = { line: Math.round(240 * s.lineHeight), after: 0 };
  const block = (el: Element, extra: any = {}) => {
    out.push(new Paragraph({
      children: inlineRuns(el, {}, size, s.font),
      alignment: alignOf(el) ?? AlignmentType.JUSTIFIED,
      indent: first && !firstIndent ? undefined : { firstLine: 425 },
      spacing,
      ...extra,
    }));
    first = false;
  };
  for (const el of Array.from(doc.body.firstElementChild!.children)) {
    const t = el.tagName;
    if (t === 'P') block(el);
    else if (/^H[1-6]$/.test(t)) out.push(new Paragraph({ children: inlineRuns(el, { b: true }, size + 4, s.font), alignment: AlignmentType.CENTER, spacing: { before: 240, after: 240 } }));
    else if (t === 'BLOCKQUOTE') Array.from(el.children).forEach((c) => block(c, { indent: { left: 720, right: 720 } }));
    else if (t === 'UL' || t === 'OL') Array.from(el.children).forEach((li, i) => out.push(new Paragraph({ children: [new TextRun({ text: t === 'UL' ? '• ' : `${i + 1}. `, size, font: s.font }), ...inlineRuns(li, {}, size, s.font)], indent: { left: 540 }, spacing })));
    else block(el);
  }
  return out;
}

export async function compiledToDocx(c: Compiled, s: CompileSettings): Promise<Blob> {
  const p = c.project;
  const children: Paragraph[] = [];
  const size = s.fontSize * 2;
  let started = false;
  const matterDocx = (m: MatterPage) => {
    if (started) children.push(new Paragraph({ children: [new PageBreak()] }));
    started = true;
    if (m.cls !== 'matter') children.push(new Paragraph({ spacing: { before: 3000 } }));
    if (m.title) children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 1200, after: 600 }, children: [new TextRun({ text: m.title, size: 34, bold: true, font: s.font })] }));
    const doc = new DOMParser().parseFromString(`<div>${m.html}</div>`, 'text/html');
    for (const el of Array.from(doc.body.firstElementChild!.children)) {
      children.push(new Paragraph({
        children: inlineRuns(el, { i: m.cls === 'dedication' }, m.cls === 'epigraph' ? size - 2 : size, s.font),
        alignment: m.cls === 'matter' ? AlignmentType.JUSTIFIED : AlignmentType.RIGHT,
        indent: m.cls === 'epigraph' ? { left: 3600 } : m.cls === 'matter' ? { firstLine: 425 } : undefined,
        spacing: { line: Math.round(240 * s.lineHeight), after: m.cls === 'matter' ? 0 : 120 },
      }));
    }
  };
  c.beforeTitle.forEach(matterDocx);
  if (s.titlePage) {
    if (started) children.push(new Paragraph({ children: [new PageBreak()] }));
    started = true;
    children.push(new Paragraph({ spacing: { before: 4000 } }));
    children.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: p.title, bold: true, size: 56, font: s.font })] }));
    if (p.subtitle) children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 200 }, children: [new TextRun({ text: p.subtitle, italics: true, size: 32, font: s.font })] }));
    if (p.author) children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 800 }, children: [new TextRun({ text: p.author, size: 28, font: s.font })] }));
  }
  c.front.forEach(matterDocx);
  let firstBlock = !started;
  for (const ch of c.chapters) {
    if (ch.part) {
      children.push(new Paragraph({ children: firstBlock ? [] : [new PageBreak()] }));
      children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, alignment: AlignmentType.CENTER, spacing: { before: 3000 }, children: [new TextRun({ text: ch.part, size: 44, bold: true, font: s.font })] }));
      firstBlock = false;
    }
    children.push(new Paragraph({ children: firstBlock ? [] : [new PageBreak()] }));
    firstBlock = false;
    if (ch.heading) children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, alignment: AlignmentType.CENTER, spacing: { before: 1200, after: 600 }, children: [new TextRun({ text: ch.heading, size: 34, bold: true, font: s.font })] }));
    ch.scenes.forEach((sc, i) => {
      if (i > 0 && s.sceneSeparator) children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 240, after: 240 }, children: [new TextRun({ text: s.sceneSeparator, size, font: s.font })] }));
      if (s.sceneTitles && sc.title) children.push(new Paragraph({ heading: HeadingLevel.HEADING_3, alignment: AlignmentType.CENTER, spacing: { before: 240, after: 240 }, children: [new TextRun({ text: sc.title, size: size + 2, bold: true, font: s.font })] }));
      children.push(...htmlToDocx(sc.html, s, false));
    });
  }
  started = true;
  c.back.forEach(matterDocx);
  const doc = new Document({
    creator: p.author || 'Tintero',
    title: p.title,
    sections: [{ properties: { page: { margin: { top: 1418, bottom: 1418, left: 1247, right: 1247 } } }, children }],
  });
  return Packer.toBlob(doc);
}

/* ------------------------------------ EPUB ------------------------------------ */

function toXhtml(html: string) {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const ser = new XMLSerializer();
  return Array.from(doc.body.firstElementChild!.childNodes).map((n) => ser.serializeToString(n).replace(/ xmlns="http:\/\/www\.w3\.org\/1999\/xhtml"/g, '')).join('\n');
}

const xhtmlPage = (title: string, body: string, lang: string) => `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${lang}" lang="${lang}">
<head><meta charset="utf-8"/><title>${escapeHtml(title)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head>
<body>${body}</body></html>`;

export async function compiledToEpub(c: Compiled, s: CompileSettings): Promise<Blob> {
  const p = c.project;
  const lang = p.language || 'es';
  const bookId = 'urn:uuid:' + (crypto.randomUUID?.() ?? p.id);
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
  zip.folder('META-INF')!.file('container.xml', `<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`);
  const o = zip.folder('OEBPS')!;
  const matterEpub = (m: MatterPage, i: number, where: string) => {
    const file = `${where}${i + 1}-${m.key}.xhtml`;
    o.file(file, xhtmlPage(m.title || cap(m.key), `<section class="${m.cls}">${m.title ? `<h2>${escapeHtml(m.title)}</h2>` : ''}${toXhtml(m.html)}</section>`, lang));
    manifest.push(`<item id="${where}${i}" href="${file}" media-type="application/xhtml+xml"/>`);
    spine.push(`<itemref idref="${where}${i}"/>`);
    if (m.title) nav.push({ file, title: m.title });
  };
  o.file('style.css', `.dedication,.epigraph{margin-top:30%}.dedication p,.epigraph p{text-align:right;text-indent:0}.dedication p{font-style:italic}.epigraph p{margin-left:35%;font-size:.95em}body{font-family:serif;line-height:${s.lineHeight}}p{margin:0;text-indent:1.5em;text-align:justify}h1,h2,h3{text-align:center}h2{margin:2em 0 1em}.sep{text-align:center;text-indent:0;margin:1em 0}h2+p,.sep+p,h3+p{text-indent:0}.tp{text-align:center;margin-top:30%}.tp p{text-indent:0;text-align:center}`);
  const manifest: string[] = [];
  const spine: string[] = [];
  const nav: { file: string; title: string }[] = [];
  let cover = '';
  if (p.cover) {
    const m = p.cover.match(/^data:(image\/[\w+]+);base64,(.*)$/);
    if (m) {
      const ext = m[1].split('/')[1].replace('jpeg', 'jpg').replace('svg+xml', 'svg');
      o.file(`cover.${ext}`, m[2], { base64: true });
      manifest.push(`<item id="cover-img" href="cover.${ext}" media-type="${m[1]}" properties="cover-image"/>`);
      o.file('cover.xhtml', xhtmlPage('Portada', `<div style="text-align:center"><img src="cover.${ext}" alt="Portada" style="max-width:100%;max-height:100%"/></div>`, lang));
      manifest.push(`<item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"/>`);
      spine.push(`<itemref idref="cover"/>`);
      cover = `<meta name="cover" content="cover-img"/>`;
    }
  }
  c.beforeTitle.forEach((m, i) => matterEpub(m, i, 'pre'));
  if (s.titlePage) {
    o.file('titulo.xhtml', xhtmlPage(p.title, `<div class="tp"><h1>${escapeHtml(p.title)}</h1>${p.subtitle ? `<p><em>${escapeHtml(p.subtitle)}</em></p>` : ''}${p.author ? `<p>${escapeHtml(p.author)}</p>` : ''}</div>`, lang));
    manifest.push(`<item id="titulo" href="titulo.xhtml" media-type="application/xhtml+xml"/>`);
    spine.push(`<itemref idref="titulo"/>`);
  }
  c.front.forEach((m, i) => matterEpub(m, i, 'front'));
  c.chapters.forEach((ch, i) => {
    const file = `cap${String(i + 1).padStart(3, '0')}.xhtml`;
    let body = '';
    if (ch.part) body += `<h1>${escapeHtml(ch.part)}</h1>`;
    if (ch.heading) body += `<h2>${escapeHtml(ch.heading)}</h2>`;
    ch.scenes.forEach((sc, j) => {
      if (j > 0 && s.sceneSeparator) body += `<p class="sep">${escapeHtml(s.sceneSeparator)}</p>`;
      if (s.sceneTitles && sc.title) body += `<h3>${escapeHtml(sc.title)}</h3>`;
      body += toXhtml(sc.html);
    });
    o.file(file, xhtmlPage(ch.heading || `Capítulo ${i + 1}`, body, lang));
    manifest.push(`<item id="c${i}" href="${file}" media-type="application/xhtml+xml"/>`);
    spine.push(`<itemref idref="c${i}"/>`);
    nav.push({ file, title: ch.heading || `Capítulo ${i + 1}` });
  });
  c.back.forEach((m, i) => matterEpub(m, i, 'back'));
  o.file('nav.xhtml', xhtmlPage('Índice', `<nav epub:type="toc" id="toc"><h1>Índice</h1><ol>${nav.map((n) => `<li><a href="${n.file}">${escapeHtml(n.title)}</a></li>`).join('')}</ol></nav>`, lang));
  o.file('toc.ncx', `<?xml version="1.0" encoding="UTF-8"?><ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="${bookId}"/></head><docTitle><text>${escapeHtml(p.title)}</text></docTitle><navMap>${nav.map((n, i) => `<navPoint id="n${i}" playOrder="${i + 1}"><navLabel><text>${escapeHtml(n.title)}</text></navLabel><content src="${n.file}"/></navPoint>`).join('')}</navMap></ncx>`);
  o.file('content.opf', `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="${lang}">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="bookid">${bookId}</dc:identifier><dc:title>${escapeHtml(p.title)}</dc:title><dc:language>${lang}</dc:language>
${p.author ? `<dc:creator>${escapeHtml(p.author)}</dc:creator>` : ''}<meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</meta>${cover}
</metadata>
<manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/><item id="css" href="style.css" media-type="text/css"/>${manifest.join('')}</manifest>
<spine toc="ncx">${spine.join('')}</spine></package>`);
  return zip.generateAsync({ type: 'blob', mimeType: 'application/epub+zip' });
}

/* ------------------------ Biblia de la novela (fichas) ------------------------ */

/** Etapas de un personaje (de joven, de anciano…) para la biblia del proyecto. */
function stagesHtml(c: Character, sections: { key: string; title: string; questions: string[] }[], custom: Record<string, string[]> | undefined) {
  return (c.stages || []).map((st) => {
    let h = `<h4>Etapa: ${escapeHtml(st.name)}${st.when ? ` — <small>${escapeHtml(st.when)}</small>` : ''}</h4>${st.summary?.trim() ? `<p><em>${escapeHtml(st.summary)}</em></p>` : ''}`;
    for (const s of sections) {
      const d = st.sections[s.key];
      if (!d) continue;
      if (d.mode === 'free') { if (stripHtml(d.free)) h += `<h5>${s.title}</h5>${d.free}`; continue; }
      const qs = custom?.[s.key] ?? s.questions;
      const ans = qs.map((q, i) => (d.answers[i]?.trim() ? `<p><strong>${escapeHtml(q)}</strong><br/>${escapeHtml(d.answers[i])}</p>` : '')).join('');
      if (ans) h += `<h5>${s.title}</h5>${ans}`;
    }
    return h + (stripHtml(st.description) ? st.description : '');
  }).join('');
}

export async function buildBibleHtml(projectId: string) {
  const p = (await db.projects.get(projectId))!;
  const gallery = await db.gallery.where('projectId').equals(projectId).sortBy('order');
  const [chars, places, things, strands] = await Promise.all([
    db.characters.where('projectId').equals(projectId).sortBy('order'),
    db.places.where('projectId').equals(projectId).sortBy('order'),
    db.things.where('projectId').equals(projectId).sortBy('order'),
    db.strands.where('projectId').equals(projectId).sortBy('order'),
  ]);
  const ms = await orderedManuscript(projectId);
  const sec = (t: string, h: string) => (stripHtml(h) ? `<h3>${t}</h3>${h}` : '');
  let b = `<h1>${escapeHtml(p.title)}</h1><p><em>Biblia del proyecto</em></p>`;
  b += `<h2>Arquitectura</h2>${sec('Premisa', p.premise)}${sec('Fábula', p.fabula)}${sec('Ambientación', p.setting)}${sec('Reglas del mundo', p.worldRules || '')}`;
  if (strands.length) b += `<h3>Hilos narrativos</h3>` + strands.map((s) => `<h4>${escapeHtml(s.name)}</h4>${s.description}`).join('');
  const sections = [...CHARACTER_SECTIONS, ...(p.extraSections || []).map((x) => ({ ...x, hint: '' }))];
  b += `<h2>Personajes principales</h2>`;
  for (const c of chars.filter((c) => c.kind === 'main')) {
    b += `<h3>${escapeHtml(c.name)}${c.role ? ` — <small>${escapeHtml(c.role)}</small>` : ''}</h3>${c.summary ? `<p>${escapeHtml(c.summary)}</p>` : ''}`;
    for (const s of sections) {
      const d = c.sections[s.key];
      if (!d) continue;
      const qs = p.customQuestions?.[s.key] ?? s.questions;
      if (d.mode === 'free' && stripHtml(d.free)) b += `<h4>${s.title}</h4>${d.free}`;
      else {
        const ans = qs.map((q, i) => (d.answers[i]?.trim() ? `<p><strong>${escapeHtml(q)}</strong><br/>${escapeHtml(d.answers[i])}</p>` : '')).join('');
        if (ans) b += `<h4>${s.title}</h4>${ans}`;
      }
    }
    b += stagesHtml(c, sections, p.customQuestions);
  }
  b += `<h2>Personajes secundarios</h2>` + chars.filter((c) => c.kind === 'secondary').map((c) => `<h3>${escapeHtml(c.name)}</h3>${c.description}${stagesHtml(c, [], p.customQuestions)}`).join('');
  b += `<h2>Lugares</h2>` + places.map((l) => `<h3>${escapeHtml(l.name)}</h3><p><em>${[l.city, l.region, l.nation].filter(Boolean).map(escapeHtml).join(', ')}</em></p>${l.description}`).join('');
  b += `<h2>Objetos</h2>` + things.map((o) => `<h3>${escapeHtml(o.name)}</h3>${o.description}`).join('');
  if (gallery.length) b += `<h2>Galería</h2>` + gallery.map((g) => `<h3>${escapeHtml(g.name || 'Sin título')}</h3>${g.group ? `<p><em>${escapeHtml(g.group)}</em></p>` : ''}${g.description}`).join('');
  b += `<h2>Escaleta</h2>` + ms.map(({ chapter, scenes }) => `<h3>${escapeHtml(chapter.title)}</h3>${stripHtml(chapter.reason) ? `<p><em>Motivo:</em> ${escapeHtml(stripHtml(chapter.reason))}</p>` : ''}${stripHtml(chapter.change || '') ? `<p><em>Qué cambia:</em> ${escapeHtml(stripHtml(chapter.change || ''))}</p>` : ''}<ul>${scenes.map((s) => `<li><strong>${escapeHtml(s.title)}</strong>${s.synopsis ? ' — ' + escapeHtml(s.synopsis) : ''}</li>`).join('')}</ul>`).join('');
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${escapeHtml(p.title)} — Biblia</title><style>body{font-family:Georgia,serif;max-width:46em;margin:0 auto;padding:2em;line-height:1.5}h1{font-size:2em}h2{border-bottom:1px solid #999;margin-top:2em;page-break-before:always}h1+p+h2{page-break-before:avoid}h4{margin-bottom:.3em}</style></head><body>${b}</body></html>`;
}

export async function exportManuscript(projectId: string, format: 'docx' | 'epub' | 'mobi' | 'pdf' | 'html' | 'md' | 'txt', s: CompileSettings, chapterIds?: string[]) {
  if (format === 'pdf') return printHtml(fullHtml(await compile(projectId, s, chapterIds), s));
  // El diálogo «Guardar como» se abre antes de compilar, aún dentro del clic.
  const name = safeName((await db.projects.get(projectId))?.title || '');
  const mime = { html: 'text/html;charset=utf-8', md: 'text/markdown;charset=utf-8' }[format as string];
  await saveFile(`${name}.${format}`, async () => {
    const c = await compile(projectId, s, chapterIds);
    switch (format) {
      case 'docx': return compiledToDocx(c, s);
      case 'epub': return compiledToEpub(c, s);
      case 'mobi': return compiledToMobi(c, s);
      case 'html': return fullHtml(c, s);
      case 'md': return compiledToMarkdown(c, s);
      default: return compiledToText(c, s);
    }
  }, mime);
}

export { cap };
