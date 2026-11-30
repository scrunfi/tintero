import { Extension, type Editor } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import type { Node as PMNode } from '@tiptap/pm/model';

/** Revisión de estilo: marca en el texto adverbios en -mente, palabras débiles, repeticiones cercanas y frases largas. */

export interface StyleOptions { enabled: boolean; adverbs: boolean; weak: boolean; repeats: boolean; long: boolean }
export interface StyleCounts { adverbs: number; weak: number; repeats: number; long: number }

export const LONG_SENTENCE = 40;
export const REPEAT_WINDOW = 40;

const NOT_ADVERBS = new Set('mente demente clemente inclemente vehemente lamente comente aumente fomente cimente alimente atormente experimente implemente complemente documente incremente sedimente fragmente segmente argumente fermente tormente miente simiente desmiente caliente pendiente reglamente ornamente cemente consciente subconsciente orientemente'.split(' '));

const WEAK = [
  'muy', 'bastante', 'demasiado', 'demasiada', 'de repente', 'de pronto', 'entonces', 'cosa', 'cosas', 'algo', 'un poco',
  'empezó a', 'empezaba a', 'comenzó a', 'comenzaba a', 'se puso a', 'pareció', 'parecía', 'sintió', 'sentía',
  'pudo ver', 'pudo oír', 'pudo sentir', 'podía ver', 'podía oír', 'podía sentir', 'en ese momento', 'de alguna manera', 'de algún modo',
];
const WEAK_RE = new RegExp(`(?<![\\p{L}\\p{N}])(?:${WEAK.map((w) => w.replace(/ /g, '\\s+')).join('|')})(?![\\p{L}\\p{N}])`, 'giu');

export const STOP_WORDS = new Set('a al algo algún alguna algunas alguno algunos ante antes aquel aquella aquello así aun aunque bajo bien cada casi como con contra cual cuando de del desde donde dos durante e el él ella ellas ellos en entre era eran es esa esas ese eso esos esta estaba estaban estar este esto estos fue fueron ha había habían han hasta hay la las le les lo los más me mi mí mis mismo mucho muy nada ni no nos nosotros nuestra nuestro o os otra otro para pero poco por porque que qué quien se sea ser si sí sido sin sobre son su sus también tan tanto te ten tenía ti tiene todo todos tu tú tus un una uno unos y ya yo cómo dónde cuál sino tras según hacia mientras había hubo estaba estaban esto eso aquí allí ahora luego donde dijo para pues cuando entonces siempre nunca otra otros otras todas toda nada solo sólo tenía tienen estar estoy está están'.split(' '));

const WORD_RE = /[\p{L}\p{N}]+(?:['’][\p{L}]+)?/gu;
const SENT_RE = /[^.!?…]+[.!?…]*[»"”)]*/g;

const key = new PluginKey<{ deco: DecorationSet; counts: StyleCounts }>('styleCheck');
const ZERO: StyleCounts = { adverbs: 0, weak: 0, repeats: 0, long: 0 };

function analyze(doc: PMNode, o: StyleOptions) {
  const counts: StyleCounts = { ...ZERO };
  if (!o.enabled) return { deco: DecorationSet.empty, counts };
  const decos: Decoration[] = [];
  const seen = new Map<string, { idx: number; from: number; to: number; marked: boolean }>();
  let gw = 0; // índice global de palabra

  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    let text = '';
    const map: number[] = [];
    node.forEach((child, offset) => {
      if (child.isText) {
        const t = child.text!;
        for (let i = 0; i < t.length; i++) map.push(pos + 1 + offset + i);
        text += t;
      } else {
        map.push(pos + 1 + offset);
        text += ' ';
      }
    });
    if (!text.trim()) return false;
    const range = (i: number, len: number) => ({ from: map[i], to: map[i + len - 1] + 1 });
    const taken = new Set<number>();

    if (o.long) {
      for (const m of text.matchAll(SENT_RE)) {
        const lead = m[0].length - m[0].trimStart().length;
        const s = m[0].trim();
        if (!s) continue;
        const n = (s.match(WORD_RE) ?? []).length;
        if (n > LONG_SENTENCE) {
          const r = range(m.index! + lead, s.length);
          decos.push(Decoration.inline(r.from, r.to, { class: 'st-long', title: `Frase larga: ${n} palabras` }));
          counts.long++;
        }
      }
    }

    for (const m of text.matchAll(WORD_RE)) {
      const w = m[0];
      const lw = w.toLowerCase();
      const r = range(m.index!, w.length);
      if (o.adverbs && lw.length >= 8 && lw.endsWith('mente') && !NOT_ADVERBS.has(lw)) {
        decos.push(Decoration.inline(r.from, r.to, { class: 'st-adv', title: 'Adverbio en -mente: ¿hace falta o lo dice mejor el verbo?' }));
        counts.adverbs++;
        taken.add(m.index!);
      }
      gw++;
      if (o.repeats && lw.length >= 4 && !STOP_WORDS.has(lw) && !/^\d+$/.test(lw) && w[0] === lw[0]) {
        const prev = seen.get(lw);
        if (prev && gw - prev.idx <= REPEAT_WINDOW) {
          const title = `«${lw}» se repite a menos de ${REPEAT_WINDOW} palabras`;
          if (!prev.marked) { decos.push(Decoration.inline(prev.from, prev.to, { class: 'st-rep', title })); counts.repeats++; }
          decos.push(Decoration.inline(r.from, r.to, { class: 'st-rep', title }));
          counts.repeats++;
          seen.set(lw, { idx: gw, ...r, marked: true });
        } else seen.set(lw, { idx: gw, ...r, marked: false });
      }
    }

    if (o.weak) {
      for (const m of text.matchAll(WEAK_RE)) {
        if (taken.has(m.index!)) continue;
        const r = range(m.index!, m[0].length);
        decos.push(Decoration.inline(r.from, r.to, { class: 'st-weak', title: 'Palabra débil o muletilla' }));
        counts.weak++;
      }
    }
    return false;
  });
  return { deco: DecorationSet.create(doc, decos), counts };
}

export const StyleCheck = Extension.create<{ get: () => StyleOptions }>({
  name: 'styleCheck',
  addOptions() { return { get: () => ({ enabled: false, adverbs: true, weak: true, repeats: true, long: true }) }; },
  addProseMirrorPlugins() {
    const get = this.options.get;
    return [
      new Plugin({
        key,
        state: {
          init: (_, state) => analyze(state.doc, get()),
          apply: (tr, old, _o, state) => (tr.docChanged || tr.getMeta(key) ? analyze(state.doc, get()) : old),
        },
        props: { decorations: (state) => key.getState(state)?.deco },
      }),
    ];
  },
});

export const refreshStyleCheck = (editor: Editor) => editor.view.dispatch(editor.state.tr.setMeta(key, true));
export const styleCounts = (editor: Editor | null): StyleCounts => (editor && !editor.isDestroyed ? key.getState(editor.state)?.counts ?? ZERO : ZERO);
