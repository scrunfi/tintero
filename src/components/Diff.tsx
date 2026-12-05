import { useMemo, useRef, useState } from 'react';
import { countWords, fmtNum } from '../lib/util';

type Op = { t: string; k: 0 | 1 | 2 };

/**
 * Comparación palabra a palabra (LCS) entre dos textos planos.
 * Recorta antes el principio y el final comunes, así que en revisiones normales
 * (cambios en algunas frases) funciona también con textos largos.
 */
function diffOps(a: string, b: string): Op[] | null {
  const A = a.split(/(\s+)/);
  const B = b.split(/(\s+)/);
  let pre = 0;
  while (pre < A.length && pre < B.length && A[pre] === B[pre]) pre++;
  let suf = 0;
  while (suf < A.length - pre && suf < B.length - pre && A[A.length - 1 - suf] === B[B.length - 1 - suf]) suf++;
  const a2 = A.slice(pre, A.length - suf);
  const b2 = B.slice(pre, B.length - suf);
  if (a2.length * b2.length > 4_000_000) return null;
  const n = a2.length, m = b2.length;
  const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = a2[i] === b2[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out: Op[] = [{ t: A.slice(0, pre).join(''), k: 0 }];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (a2[i] === b2[j]) { out.push({ t: a2[i], k: 0 }); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) out.push({ t: a2[i++], k: 1 });
    else out.push({ t: b2[j++], k: 2 });
  }
  while (i < n) out.push({ t: a2[i++], k: 1 });
  while (j < m) out.push({ t: b2[j++], k: 2 });
  out.push({ t: A.slice(A.length - suf).join(''), k: 0 });
  // Unir tramos seguidos del mismo tipo (los espacios entre dos palabras borradas cuentan como borrados)
  const merged: Op[] = [];
  for (let x = 0; x < out.length; x++) {
    const o = out[x];
    if (!o.t) continue;
    const last = merged[merged.length - 1];
    const isSpace = o.k === 0 && /^\s+$/.test(o.t) && !o.t.includes('\n');
    const nextK = out.slice(x + 1).find((y) => y.t)?.k;
    if (isSpace && last && last.k !== 0 && nextK === last.k) { last.t += o.t; continue; }
    if (last && last.k === o.k) last.t += o.t;
    else merged.push({ ...o });
  }
  return merged;
}

/** Párrafos que no aparecen tal cual en el otro texto. */
function changedParagraphs(a: string, b: string) {
  const pa = a.split(/\n+/).map((x) => x.trim()).filter(Boolean);
  const pb = b.split(/\n+/).map((x) => x.trim()).filter(Boolean);
  const sa = new Set(pa), sb = new Set(pb);
  return Math.max(pa.filter((x) => !sb.has(x)).length, pb.filter((x) => !sa.has(x)).length);
}

export default function Diff({ a, b, oldLabel = 'la instantánea', newLabel = 'el texto actual' }: { a: string; b: string; oldLabel?: string; newLabel?: string }) {
  const ops = useMemo(() => diffOps(a, b), [a, b]);
  const [mode, setMode] = useState<'merged' | 'side'>('merged');
  const [cur, setCur] = useState(-1);
  const box = useRef<HTMLDivElement>(null);
  if (!ops) {
    return <p className="muted">El texto es demasiado largo para compararlo palabra a palabra. Diferencia: {countWords(b) - countWords(a)} palabras.</p>;
  }
  const added = ops.filter((o) => o.k === 2).reduce((n, o) => n + countWords(o.t), 0);
  const removed = ops.filter((o) => o.k === 1).reduce((n, o) => n + countWords(o.t), 0);
  const paras = changedParagraphs(a, b);
  // Cada cambio (un grupo de borrado/añadido seguidos) recibe un índice para navegar.
  const changeIdx: number[] = [];
  let nChanges = 0;
  ops.forEach((o, i) => { changeIdx[i] = o.k === 0 ? -1 : (i > 0 && ops[i - 1].k !== 0 ? changeIdx[i - 1] : nChanges++); });
  const go = (d: number) => {
    if (!nChanges) return;
    const n = (cur + d + nChanges) % nChanges;
    setCur(n);
    const el = box.current?.querySelector(`[data-ch="${n}"]`) as HTMLElement | null;
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };
  const mark = (o: Op, i: number) => {
    const c = changeIdx[i];
    const cls = c === cur ? 'diff-cur' : undefined;
    return o.k === 0 ? <span key={i}>{o.t}</span> : o.k === 1 ? <del key={i} data-ch={c} className={cls}>{o.t}</del> : <ins key={i} data-ch={c} className={cls}>{o.t}</ins>;
  };
  return (
    <div className="diff-wrap">
      <div className="diff-bar">
        <span className="diff-stat"><ins>+{fmtNum(added)}</ins> palabras añadidas · <del>−{fmtNum(removed)}</del> eliminadas · {fmtNum(paras)} párrafo{paras === 1 ? '' : 's'} cambiado{paras === 1 ? '' : 's'}</span>
        <span className="grow" />
        {nChanges > 0 && <span className="row tight">
          <button className="btn small" onClick={() => go(-1)} title="Diferencia anterior">↑</button>
          <span className="small muted nowrap">{cur >= 0 ? cur + 1 : '–'} / {nChanges}</span>
          <button className="btn small" onClick={() => go(1)} title="Diferencia siguiente">↓</button>
        </span>}
        <div className="seg">
          <button className={mode === 'merged' ? 'on' : ''} onClick={() => setMode('merged')}>Combinada</button>
          <button className={mode === 'side' ? 'on' : ''} onClick={() => setMode('side')}>Lado a lado</button>
        </div>
      </div>
      {nChanges === 0 && <p className="muted small">Los dos textos son idénticos.</p>}
      {mode === 'merged' ? (
        <div className="diff" ref={box}>
          <p className="small muted"><del>Tachado</del>: solo en {oldLabel} · <ins>Resaltado</ins>: añadido en {newLabel}</p>
          {ops.map(mark)}
        </div>
      ) : (
        <div className="diff-side" ref={box}>
          <div className="diff"><p className="small muted">{oldLabel}</p>{ops.map((o, i) => (o.k === 2 ? null : mark(o, i)))}</div>
          <div className="diff"><p className="small muted">{newLabel}</p>{ops.map((o, i) => (o.k === 1 ? null : mark(o, i)))}</div>
        </div>
      )}
    </div>
  );
}
