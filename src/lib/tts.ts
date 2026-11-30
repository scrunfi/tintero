import { useEffect, useState } from 'react';

/** Lectura en voz alta con la síntesis de voz del navegador. */

export const ttsSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

export function useVoices() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => (ttsSupported() ? speechSynthesis.getVoices() : []));
  useEffect(() => {
    if (!ttsSupported()) return;
    const up = () => setVoices(speechSynthesis.getVoices());
    up();
    speechSynthesis.addEventListener('voiceschanged', up);
    return () => speechSynthesis.removeEventListener('voiceschanged', up);
  }, []);
  return voices;
}

export const spanishVoices = (voices: SpeechSynthesisVoice[]) => {
  const es = voices.filter((v) => v.lang.toLowerCase().startsWith('es'));
  // Primero las de España y las de mejor calidad («Natural», «Online», Google)
  const score = (v: SpeechSynthesisVoice) => (/natural|online|neural/i.test(v.name) ? 0 : /google/i.test(v.name) ? 1 : 2) * 2 + (v.lang === 'es-ES' ? 0 : 1);
  return es.sort((a, b) => score(a) - score(b));
};

function pickVoice(name: string) {
  const voices = speechSynthesis.getVoices();
  return voices.find((v) => v.name === name) ?? spanishVoices(voices)[0] ?? null;
}

/** Divide un párrafo en trozos cortos: Chrome corta las locuciones muy largas. */
function chunks(text: string, max = 220): string[] {
  const sentences = text.match(/[^.!?…;:]+[.!?…;:]*[»"”)]*\s*/g) ?? [text];
  const out: string[] = [];
  let cur = '';
  for (const s of sentences) {
    if (cur && (cur + s).length > max) { out.push(cur); cur = ''; }
    if (s.length > max) {
      for (const w of s.split(/(?<=,)\s+/)) {
        if (cur && (cur + w).length > max) { out.push(cur); cur = ''; }
        cur += w + ' ';
      }
    } else cur += s;
  }
  if (cur.trim()) out.push(cur);
  return out.map((x) => x.trim()).filter(Boolean);
}

let session = 0;

export interface ReadOptions { voice: string; rate: number; onBlock: (i: number) => void; onEnd: () => void }

/** Lee los bloques en orden desde `start`. Devuelve una función para detener. */
export function readBlocks(blocks: string[], start: number, opts: ReadOptions) {
  speechSynthesis.cancel();
  const my = ++session;
  const voice = pickVoice(opts.voice);
  let i = start;
  const next = () => {
    if (my !== session) return;
    while (i < blocks.length && !blocks[i].trim()) i++;
    if (i >= blocks.length) { opts.onEnd(); return; }
    const idx = i++;
    opts.onBlock(idx);
    const parts = chunks(blocks[idx]);
    let k = 0;
    const speakPart = () => {
      if (my !== session) return;
      if (k >= parts.length) { next(); return; }
      const u = new SpeechSynthesisUtterance(parts[k++]);
      if (voice) u.voice = voice;
      u.lang = voice?.lang ?? 'es-ES';
      u.rate = opts.rate;
      u.onend = speakPart;
      u.onerror = (e) => { if (e.error !== 'interrupted' && e.error !== 'canceled') speakPart(); };
      speechSynthesis.speak(u);
    };
    speakPart();
  };
  next();
  return () => { session++; speechSynthesis.cancel(); };
}

export function stopReading() { session++; if (ttsSupported()) speechSynthesis.cancel(); }

export function previewVoice(name: string, rate: number) {
  stopReading();
  const u = new SpeechSynthesisUtterance('La lluvia golpeaba los cristales mientras ella releía la carta por tercera vez.');
  const v = pickVoice(name);
  if (v) u.voice = v;
  u.lang = v?.lang ?? 'es-ES';
  u.rate = rate;
  speechSynthesis.speak(u);
}
