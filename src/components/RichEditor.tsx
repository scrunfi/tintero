import { useEffect, useMemo, useRef, useState } from 'react';
import { useEditor, EditorContent, type Editor } from '@tiptap/react';
import { Mark, Extension, InputRule, mergeAttributes, textInputRule } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TextAlign from '@tiptap/extension-text-align';
import Highlight from '@tiptap/extension-highlight';
import Placeholder from '@tiptap/extension-placeholder';
import Focus from '@tiptap/extension-focus';
import { debounce, uid, countWords } from '../lib/util';
import { PromptModal } from './ui';
import { StyleCheck, refreshStyleCheck, type StyleOptions } from './styleCheck';
import { looksLikeMarkdown, markdownToHtml, hasCodeBlocks, convertMarkdownInHtml } from '../lib/markdown';

/** Contenido listo para el editor: el Markdown antiguo pegado como bloque de código se traduce al formato de la app. */
const prepare = (html: string) => (hasCodeBlocks(html) ? convertMarkdownInHtml(html) : html || '');

/** Marca de comentario en línea (como las anotaciones de Scrivener). */
export const CommentMark = Mark.create({
  name: 'comment',
  inclusive: false,
  addAttributes() {
    return {
      cid: { default: null, parseHTML: (el) => el.getAttribute('data-cid'), renderHTML: (a) => ({ 'data-cid': a.cid }) },
      text: { default: '', parseHTML: (el) => el.getAttribute('data-comment'), renderHTML: (a) => ({ 'data-comment': a.text, title: a.text }) },
    };
  },
  parseHTML() { return [{ tag: 'span[data-comment]' }]; },
  renderHTML({ HTMLAttributes }) { return ['span', mergeAttributes(HTMLAttributes, { class: 'comment-mark' }), 0]; },
});

/** Tipografía española: -- → raya, << >> → comillas angulares, ... → puntos suspensivos. */
const SpanishTypography = Extension.create({
  name: 'spanishTypography',
  addInputRules() {
    return [
      textInputRule({ find: /--$/, replace: '—' }),
      textInputRule({ find: /<<$/, replace: '«' }),
      textInputRule({ find: />>$/, replace: '»' }),
      textInputRule({ find: /\.\.\.$/, replace: '…' }),
    ];
  },
});

/**
 * Comillas tipográficas españolas al escribir: " abre « (tras espacio, inicio o signo de apertura)
 * y cierra » en otro caso; ' se convierte en apóstrofo ’. Retroceso justo después lo deshace.
 */
const SmartQuotes = Extension.create<{ get: () => boolean }>({
  name: 'smartQuotes',
  addOptions() { return { get: () => false }; },
  addInputRules() {
    const get = this.options.get;
    const opensAfter = /[\s([{«“‘—– ]/;
    return [
      new InputRule({
        find: /"$/,
        handler: ({ state, range }) => {
          if (!get()) return null;
          const before = state.doc.textBetween(Math.max(range.from - 1, 0), range.from, '\n', '\n');
          state.tr.insertText(!before || opensAfter.test(before) ? '«' : '»', range.from, range.to);
        },
      }),
      new InputRule({
        find: /'$/,
        handler: ({ state, range }) => {
          if (!get()) return null;
          state.tr.insertText('’', range.from, range.to);
        },
      }),
    ];
  },
});

export interface CommentInfo { cid: string; text: string; excerpt: string; from: number }

export function listComments(editor: Editor | null): CommentInfo[] {
  if (!editor) return [];
  const map = new Map<string, CommentInfo>();
  editor.state.doc.descendants((node, pos) => {
    if (!node.isText) return;
    for (const m of node.marks) {
      if (m.type.name !== 'comment') continue;
      const cid = m.attrs.cid as string;
      const e = map.get(cid);
      if (e) e.excerpt += node.text;
      else map.set(cid, { cid, text: m.attrs.text, excerpt: node.text || '', from: pos });
    }
  });
  return [...map.values()];
}

export function removeComment(editor: Editor, cid: string) {
  const type = editor.schema.marks.comment;
  const tr = editor.state.tr;
  editor.state.doc.descendants((node, pos) => {
    if (node.isText && node.marks.some((m) => m.type === type && m.attrs.cid === cid)) {
      const mark = node.marks.find((m) => m.type === type && m.attrs.cid === cid)!;
      tr.removeMark(pos, pos + node.nodeSize, mark);
    }
  });
  editor.view.dispatch(tr);
}

export function updateComment(editor: Editor, cid: string, text: string) {
  const type = editor.schema.marks.comment;
  const tr = editor.state.tr;
  editor.state.doc.descendants((node, pos) => {
    if (node.isText) {
      const mark = node.marks.find((m) => m.type === type && m.attrs.cid === cid);
      if (mark) { tr.removeMark(pos, pos + node.nodeSize, mark); tr.addMark(pos, pos + node.nodeSize, type.create({ cid, text })); }
    }
  });
  editor.view.dispatch(tr);
}

interface Props {
  value: string;
  onSave: (html: string) => void;
  placeholder?: string;
  toolbar?: 'full' | 'basic' | 'none';
  spellcheck?: boolean;
  className?: string;
  typewriter?: boolean;
  paragraphFocus?: boolean;
  onEditor?: (e: Editor) => void;
  onWords?: (n: number) => void;
  onChangeTick?: () => void;
  readOnly?: boolean;
  extraTools?: React.ReactNode;
  autofocus?: boolean;
  styleCheck?: StyleOptions;
  /** Comillas tipográficas automáticas (« » y ’). */
  smartQuotes?: boolean;
}

export default function RichEditor({ value, onSave, placeholder = 'Escribe aquí…', toolbar = 'basic', spellcheck = true, className = '', typewriter, paragraphFocus, onEditor, onWords, onChangeTick, readOnly, extraTools, autofocus, styleCheck, smartQuotes }: Props) {
  const quotesRef = useRef(!!smartQuotes);
  quotesRef.current = !!smartQuotes;
  const styleRef = useRef(styleCheck);
  styleRef.current = styleCheck;
  const saveRef = useRef(onSave);
  saveRef.current = onSave;
  const wordsRef = useRef(onWords);
  wordsRef.current = onWords;
  const tickRef = useRef(onChangeTick);
  tickRef.current = onChangeTick;
  const twRef = useRef(typewriter);
  twRef.current = typewriter;
  const lastSaved = useRef(value);
  const [commenting, setCommenting] = useState(false);
  const saver = useMemo(() => debounce((html: string) => { lastSaved.current = html; saveRef.current(html); }, 700), []);

  const editorRef = useRef<Editor | null>(null);
  const editor = useEditor({
    extensions: [
      // Sin bloques de código ni código en línea: en una novela solo cambiaban la fuente y bloqueaban los estilos.
      StarterKit.configure({ codeBlock: false, code: false }),
      Underline,
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Highlight.configure({ multicolor: true }),
      Placeholder.configure({ placeholder }),
      Focus.configure({ className: 'has-focus', mode: 'shallowest' }),
      CommentMark,
      SpanishTypography,
      SmartQuotes.configure({ get: () => quotesRef.current }),
      StyleCheck.configure({ get: () => styleRef.current ?? { enabled: false, adverbs: false, weak: false, repeats: false, long: false } }),
    ],
    content: prepare(value),
    editable: !readOnly,
    autofocus: autofocus ? 'end' : false,
    editorProps: {
      attributes: { spellcheck: spellcheck ? 'true' : 'false', class: 'prose' },
      // Pegar Markdown: se traduce al formato de la app (cursivas, negritas, títulos…) con la fuente del editor.
      handlePaste: (_view, event) => {
        const ed = editorRef.current;
        const text = event.clipboardData?.getData('text/plain') || '';
        const html = event.clipboardData?.getData('text/html') || '';
        if (!ed || !text.trim()) return false;
        if (!looksLikeMarkdown(text) && !/<pre[\s>]|<code[\s>]/i.test(html)) return false;
        event.preventDefault();
        ed.chain().focus().insertContent(markdownToHtml(text)).run();
        return true;
      },
    },
    onUpdate: ({ editor }) => {
      const html = editor.isEmpty ? '' : editor.getHTML();
      saver(html);
      wordsRef.current?.(countWords(editor.getText()));
      tickRef.current?.();
      if (twRef.current) centerCaret(editor);
    },
    onSelectionUpdate: ({ editor }) => { if (twRef.current) centerCaret(editor); },
    onBlur: () => saver.flush(),
    onCreate: ({ editor }) => {
      editorRef.current = editor;
      wordsRef.current?.(countWords(editor.getText()));
      onEditor?.(editor);
      // Si el contenido guardado traía Markdown en bloques de código, guardar ya la versión traducida.
      if (!readOnly && hasCodeBlocks(value)) saver(editor.isEmpty ? '' : editor.getHTML());
    },
  });

  // Aplicar cambios externos (p. ej. buscar y reemplazar, restaurar instantánea)
  useEffect(() => {
    if (!editor) return;
    if (value !== lastSaved.current && value !== editor.getHTML()) {
      editor.commands.setContent(prepare(value), false);
      lastSaved.current = value;
      wordsRef.current?.(countWords(editor.getText()));
    }
  }, [value, editor]);

  useEffect(() => {
    editor?.view.dom.setAttribute('spellcheck', spellcheck ? 'true' : 'false');
  }, [spellcheck, editor]);

  const styleKey = JSON.stringify(styleCheck ?? null);
  useEffect(() => { if (editor && !editor.isDestroyed) { refreshStyleCheck(editor); tickRef.current?.(); } }, [styleKey, editor]);

  useEffect(() => () => saver.flush(), [saver]);

  if (!editor) return null;
  const b = (label: string, title: string, active: boolean, fn: () => void, cls = '') => (
    <button type="button" className={'tb' + (active ? ' on' : '') + ' ' + cls} title={title} onMouseDown={(e) => e.preventDefault()} onClick={fn}>{label}</button>
  );
  const c = () => editor.chain().focus();

  return (
    <div className={`rich ${className} ${paragraphFocus ? 'para-focus' : ''}`}>
      {toolbar !== 'none' && !readOnly && (
        <div className="toolbar">
          {b('B', 'Negrita (Ctrl+B)', editor.isActive('bold'), () => c().toggleBold().run(), 'b')}
          {b('I', 'Cursiva (Ctrl+I)', editor.isActive('italic'), () => c().toggleItalic().run(), 'i')}
          {b('U', 'Subrayado (Ctrl+U)', editor.isActive('underline'), () => c().toggleUnderline().run(), 'u')}
          {b('S', 'Tachado', editor.isActive('strike'), () => c().toggleStrike().run(), 's')}
          {b('▍', 'Resaltar', editor.isActive('highlight'), () => c().toggleHighlight({ color: '#fff3a3' }).run())}
          {toolbar === 'full' && (
            <>
              <span className="sep" />
              {b('T₁', 'Título', editor.isActive('heading', { level: 2 }), () => c().toggleHeading({ level: 2 }).run())}
              {b('T₂', 'Subtítulo', editor.isActive('heading', { level: 3 }), () => c().toggleHeading({ level: 3 }).run())}
              <span className="sep" />
              {b('⯇', 'Alinear a la izquierda', editor.isActive({ textAlign: 'left' }), () => c().setTextAlign('left').run())}
              {b('≡', 'Centrar', editor.isActive({ textAlign: 'center' }), () => c().setTextAlign('center').run())}
              {b('⯈', 'Alinear a la derecha', editor.isActive({ textAlign: 'right' }), () => c().setTextAlign('right').run())}
              {b('☰', 'Justificar', editor.isActive({ textAlign: 'justify' }), () => c().setTextAlign('justify').run())}
              <span className="sep" />
              {b('•', 'Lista', editor.isActive('bulletList'), () => c().toggleBulletList().run())}
              {b('1.', 'Lista numerada', editor.isActive('orderedList'), () => c().toggleOrderedList().run())}
              {b('❝', 'Cita', editor.isActive('blockquote'), () => c().toggleBlockquote().run())}
              {b('―', 'Separador', false, () => c().setHorizontalRule().run())}
              <span className="sep" />
              {b('—', 'Insertar raya de diálogo (o escribe --)', false, () => c().insertContent('—').run())}
              {b('«»', 'Comillas angulares (o escribe << >>)', false, () => {
                const { from, to } = editor.state.selection;
                const t = editor.state.doc.textBetween(from, to);
                c().insertContent(`«${t}»`).run();
              })}
              {b('M↓', 'Convertir el Markdown del texto (*cursiva*, **negrita**, # títulos…) al formato de la app', false, () => {
                const html = editor.getHTML();
                const conv = convertMarkdownInHtml(html);
                if (conv === html) return alert('No se ha encontrado Markdown que convertir en este texto.');
                c().setContent(conv, true).run();
              })}
              {b('💬', 'Añadir comentario al texto seleccionado', editor.isActive('comment'), () => {
                if (editor.state.selection.empty) return alert('Selecciona primero el texto que quieres comentar.');
                setCommenting(true);
              })}
            </>
          )}
          <span className="sep" />
          {b('↶', 'Deshacer (Ctrl+Z)', false, () => c().undo().run())}
          {b('↷', 'Rehacer (Ctrl+Y)', false, () => c().redo().run())}
          {extraTools}
        </div>
      )}
      <EditorContent editor={editor} className="editor-content" />
      {commenting && (
        <PromptModal title="Nuevo comentario" label="Comentario" okText="Añadir" onClose={() => setCommenting(false)}
          onSubmit={(t) => editor.chain().focus().setMark('comment', { cid: uid(), text: t }).run()} />
      )}
    </div>
  );
}

function centerCaret(editor: Editor) {
  requestAnimationFrame(() => {
    try {
      const { from } = editor.state.selection;
      const coords = editor.view.coordsAtPos(from);
      const scroller = editor.view.dom.closest('.scroll-y') as HTMLElement | null;
      if (!scroller) return;
      const r = scroller.getBoundingClientRect();
      const target = r.top + r.height / 2;
      scroller.scrollBy({ top: coords.top - target, behavior: 'smooth' });
    } catch { /* ignore */ }
  });
}
