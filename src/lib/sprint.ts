import { useSyncExternalStore } from 'react';
import { db } from '../db';
import { uid } from './util';

/** Sprint de escritura (tipo Pomodoro). El estado se guarda en localStorage para sobrevivir a recargas. */

export interface SprintState {
  phase: 'idle' | 'run' | 'done' | 'break';
  projectId: string;
  start: number;
  minutes: number;
  goal: number;
  startWords: number;
  words: number;
}

const KEY = 'tintero.sprint';
const IDLE: SprintState = { phase: 'idle', projectId: '', start: 0, minutes: 0, goal: 0, startWords: 0, words: 0 };

function load(): SprintState {
  try { return { ...IDLE, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return IDLE; }
}

let state = load();
const listeners = new Set<() => void>();
function setState(s: SprintState) {
  state = s;
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* */ }
  listeners.forEach((l) => l());
}
export const useSprint = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => state);

export async function projectWords(projectId: string) {
  let n = 0;
  await db.scenes.where('projectId').equals(projectId).each((s) => { n += s.words || 0; });
  return n;
}

export async function startSprint(projectId: string, minutes: number, goal: number) {
  setState({ phase: 'run', projectId, start: Date.now(), minutes, goal, startWords: await projectWords(projectId), words: 0 });
}

export function startBreak(minutes = 5) {
  setState({ ...state, phase: 'break', start: Date.now(), minutes });
}

export const closeSprint = () => setState(IDLE);

let finishing = false;
/** Termina el sprint (al acabar el tiempo o antes, si se pide) y lo guarda en el historial. */
export async function finishSprint() {
  if (state.phase !== 'run' || finishing) return;
  finishing = true;
  try {
    // Dar tiempo a que el editor guarde las últimas pulsaciones.
    await new Promise((r) => setTimeout(r, 1200));
    const s = state;
    const words = (await projectWords(s.projectId)) - s.startWords;
    const minutes = Math.max(1, Math.round((Math.min(Date.now(), s.start + s.minutes * 60000) - s.start) / 60000));
    await db.sprints.add({ id: uid(), projectId: s.projectId, start: s.start, minutes, goal: s.goal, words });
    setState({ ...s, phase: 'done', words, minutes });
    chime();
  } finally {
    finishing = false;
  }
}

export function chime() {
  try {
    const ctx = new AudioContext();
    [660, 880, 1320].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      o.type = 'sine';
      const t = ctx.currentTime + i * 0.18;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.65);
    });
    setTimeout(() => ctx.close(), 1500);
  } catch { /* sin audio */ }
}

export const fmtClock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
