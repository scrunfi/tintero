import { countWords } from '../lib/util';

/**
 * Comparación palabra a palabra (LCS) entre dos textos planos.
 * Recorta antes el principio y el final comunes, así que en revisiones normales
 * (cambios en algunas frases) funciona también con textos largos.
 */
export default function Diff({ a, b, oldLabel = 'la instantánea', newLabel = 'el texto actual' }: { a: string; b: string; oldLabel?: string; newLabel?: string }) {
  const A = a.split(/(\s+)/);
  const B = b.split(/(\s+)/);
  let pre = 0;
  while (pre < A.length && pre < B.length && A[pre] === B[pre]) pre++;
  let suf = 0;
  while (suf < A.length - pre && suf < B.length - pre && A[A.length - 1 - suf] === B[B.length - 1 - suf]) suf++;
  const a2 = A.slice(pre, A.length - suf);
  const b2 = B.slice(pre, B.length - suf);
  if (a2.length * b2.length > 4_000_000) {
    return <p className="muted">El texto es demasiado largo para compararlo palabra a palabra. Diferencia: {countWords(b) - countWords(a)} palabras.</p>;
  }
  const n = a2.length, m = b2.length;
  const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = a2[i] === b2[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out: { t: string; k: 0 | 1 | 2 }[] = [{ t: A.slice(0, pre).join(''), k: 0 }];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (a2[i] === b2[j]) { out.push({ t: a2[i], k: 0 }); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) out.push({ t: a2[i++], k: 1 });
    else out.push({ t: b2[j++], k: 2 });
  }
  while (i < n) out.push({ t: a2[i++], k: 1 });
  while (j < m) out.push({ t: b2[j++], k: 2 });
  out.push({ t: A.slice(A.length - suf).join(''), k: 0 });
  return (
    <div className="diff">
      <p className="small muted"><del>Tachado</del>: solo en {oldLabel} · <ins>Subrayado</ins>: añadido en {newLabel}</p>
      {out.map((x, k) => (x.k === 0 ? <span key={k}>{x.t}</span> : x.k === 1 ? <del key={k}>{x.t}</del> : <ins key={k}>{x.t}</ins>))}
    </div>
  );
}
