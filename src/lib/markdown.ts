/**
 * Conversión de texto en Markdown al formato del editor (HTML de TipTap).
 * Pensado para prosa: cada línea con texto es un párrafo, *x* es cursiva, **x** negrita, etc.
 */

const L = '\\p{L}\\p{N}'; // letras y números (incluye acentos)

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** ¿Parece Markdown? Solo se fija en marcas inequívocas (no en guiones, que pueden ser diálogo). */
export function looksLikeMarkdown(text: string): boolean {
  return (
    /\*\*[^*\n]+\*\*/.test(text) ||
    new RegExp(`(^|[^*${L}])\\*(?![\\s*])[^*\\n]+?(?<!\\s)\\*(?![*${L}])`, 'mu').test(text) ||
    new RegExp(`(^|[^_${L}])__?(?![\\s_])[^_\\n]+?(?<!\\s)__?(?![_${L}])`, 'mu').test(text) ||
    /~~[^~\n]+~~/.test(text) ||
    /^#{1,6}\s+\S/m.test(text) ||
    /^>\s?\S/m.test(text) ||
    /^\s*([*_])(\s*\1){2,}\s*$/m.test(text) ||
    /^```/m.test(text)
  );
}

/** Marcas en línea sobre texto YA escapado. */
function inline(s: string): string {
  const keep: string[] = [];
  const hold = (h: string) => `\u0000${keep.push(h) - 1}\u0000`;
  s = s.replace(/\\([\\`*_~#>\[\]()-])/g, (_, c) => hold(c)); // escapes \*
  s = s.replace(/`([^`]+)`/g, (_, c) => hold(c)); // `código` → texto normal
  s = s.replace(/!?\[([^\]]+)\]\(([^)\s]+)[^)]*\)/g, '$1'); // [enlace](url) → enlace
  s = s.replace(/(\*\*\*|___)(?!\s)(.+?)(?<!\s)\1/g, '<strong><em>$2</em></strong>');
  s = s.replace(/\*\*(?!\s)(.+?)(?<!\s)\*\*/g, '<strong>$1</strong>');
  s = s.replace(new RegExp(`(^|[^_${L}])__(?!\\s)(.+?)(?<!\\s)__(?![_${L}])`, 'gu'), '$1<strong>$2</strong>');
  s = s.replace(new RegExp(`(^|[^*${L}])\\*(?![\\s*])(.+?)(?<![\\s*])\\*(?![*${L}])`, 'gu'), '$1<em>$2</em>');
  s = s.replace(new RegExp(`(^|[^_${L}])_(?![\\s_])(.+?)(?<![\\s_])_(?![_${L}])`, 'gu'), '$1<em>$2</em>');
  s = s.replace(/~~(?!\s)(.+?)(?<!\s)~~/g, '<s>$1</s>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => keep[+i]);
}

/** Convierte un texto Markdown completo en HTML del editor. */
export function markdownToHtml(md: string): string {
  const lines = md.replace(/\r\n?/g, '\n').replace(/ /g, ' ').split('\n');
  const out: string[] = [];
  let i = 0;
  const isHr = (l: string) => /^\s*([-*_])(\s*\1){2,}\s*$/.test(l);
  const ul = /^\s*[-*+]\s+(.*)$/;
  const ol = /^\s*\d+[.)]\s+(.*)$/;
  while (i < lines.length) {
    const line = lines[i];
    const t = line.trim();
    if (!t || /^```/.test(t)) { i++; continue; } // las vallas ``` se ignoran: su contenido se trata como texto
    if (isHr(t)) { out.push('<hr>'); i++; continue; }
    const h = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(t);
    if (h) { out.push(`<h${h[1].length <= 2 ? 2 : 3}>${inline(esc(h[2]))}</h${h[1].length <= 2 ? 2 : 3}>`); i++; continue; }
    if (/^>/.test(t)) {
      const q: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) q.push(lines[i++].replace(/^\s*>\s?/, ''));
      out.push(`<blockquote>${markdownToHtml(q.join('\n')) || '<p></p>'}</blockquote>`);
      continue;
    }
    if (ul.test(line) || ol.test(line)) {
      const re = ul.test(line) ? ul : ol;
      const tag = re === ul ? 'ul' : 'ol';
      const items: string[] = [];
      while (i < lines.length && re.test(lines[i])) items.push(`<li><p>${inline(esc(re.exec(lines[i++])![1].trim()))}</p></li>`);
      out.push(`<${tag}>${items.join('')}</${tag}>`);
      continue;
    }
    out.push(`<p>${inline(esc(t))}</p>`);
    i++;
  }
  return out.join('');
}

/** ¿El HTML guardado contiene bloques de código (Markdown pegado como código)? */
export function hasCodeBlocks(html: string): boolean {
  return /<pre[\s>]|<code[\s>]/i.test(html || '');
}

/**
 * Traduce el Markdown que haya dentro de un HTML ya guardado:
 * bloques de código → párrafos con formato; `código` → texto normal; *x* / **x** → cursiva / negrita.
 */
export function convertMarkdownInHtml(html: string): string {
  if (!html) return html;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const body = doc.body;
  const frag = (h: string) => { const t = doc.createElement('template'); t.innerHTML = h; return t.content; };

  // 1. Bloques de código: su texto es Markdown en bruto.
  body.querySelectorAll('pre').forEach((pre) => pre.replaceWith(frag(markdownToHtml(pre.textContent || ''))));
  // 2. Código en línea: se queda como texto normal.
  body.querySelectorAll('code').forEach((c) => c.replaceWith(doc.createTextNode(c.textContent || '')));
  body.normalize();

  // 3. Párrafos de texto plano que empiezan con marcas de bloque (# título, > cita, ***).
  [...body.children].forEach((el) => {
    if (el.tagName !== 'P' || el.children.length) return;
    const t = el.textContent || '';
    if (/^\s*(#{1,6}\s|>|([*_-])(\s*\2){2,}\s*$)/.test(t)) el.replaceWith(frag(markdownToHtml(t)));
  });

  // 4. Marcas en línea dentro de cada nodo de texto.
  const nodes: Text[] = [];
  const collect = (n: Node) => n.childNodes.forEach((c) => (c.nodeType === 3 ? nodes.push(c as Text) : collect(c)));
  collect(body);
  for (const n of nodes) {
    const text = n.data;
    if (!/[*_~`\\]/.test(text)) continue;
    const escaped = esc(text);
    const conv = inline(escaped);
    if (conv !== escaped) n.replaceWith(frag(conv));
  }
  return body.innerHTML;
}

/**
 * Repara las escenas guardadas con Markdown pegado como bloque de código.
 * Devuelve cuántas escenas se han convertido.
 */
export async function fixMarkdownScenes(): Promise<number> {
  const { db } = await import('../db');
  const { wordsOfHtml } = await import('./util');
  const bad = await db.scenes.filter((s) => hasCodeBlocks(s.content) || hasCodeBlocks(s.notes)).toArray();
  for (const s of bad) {
    const content = hasCodeBlocks(s.content) ? convertMarkdownInHtml(s.content) : s.content;
    const notes = hasCodeBlocks(s.notes) ? convertMarkdownInHtml(s.notes) : s.notes;
    await db.scenes.update(s.id, { content, notes, words: wordsOfHtml(content), updatedAt: Date.now() });
  }
  return bad.length;
}
