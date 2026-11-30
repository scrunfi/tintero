import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useChapters, useCharacters, useParts, usePid, usePlaces, useScenes, useStrands, useThings } from '../hooks';
import { sortManuscript } from '../lib/data';
import { POV_MODES, STATUS } from '../lib/constants';
import { countWords, fmtNum, stripHtml } from '../lib/util';

type Tab = 'tension' | 'longitud' | 'personajes' | 'lugares' | 'objetos' | 'hilos' | 'pdv' | 'estado' | 'texto';

const STOP = new Set('a al algo algún alguna algunas alguno algunos ante antes aquel aquella aquello así aun aunque bajo bien cada casi como con contra cual cuando de del desde donde dos durante e el él ella ellas ellos en entre era eran es esa esas ese eso esos esta estaba estaban estar este esto estos fue fueron ha había habían han hasta hay la las le les lo los más me mi mí mis mismo mucho muy nada ni no nos nosotros nuestra nuestro o os otra otro para pero poco por porque que qué quien se sea ser si sí sido sin sobre son su sus también tan tanto te ten tenía ti tiene todo todos tu tú tus un una uno unos y ya yo eso esa ese les qué cómo dónde cuál sino tras según hacia mientras'.split(' '));

export default function Analysis() {
  const pid = usePid();
  const chapters = useChapters(pid);
  const parts = useParts(pid);
  const scenes = useScenes(pid);
  const chars = useCharacters(pid);
  const places = usePlaces(pid);
  const things = useThings(pid);
  const strands = useStrands(pid);
  const [tab, setTab] = useState<Tab>('longitud');
  const ms = sortManuscript(parts, chapters, scenes);

  const TABS: [Tab, string][] = [['longitud', 'Longitud'], ['tension', 'Tensión'], ['personajes', 'Personajes'], ['lugares', 'Lugares'], ['objetos', 'Objetos'], ['hilos', 'Hilos narrativos'], ['pdv', 'Punto de vista'], ['estado', 'Estado'], ['texto', 'Estadísticas del texto']];

  return (
    <div className="page scroll-y">
      <div className="page-inner wide">
        <h1>Análisis</h1>
        <div className="tabs scrollable">{TABS.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
        {ms.length === 0 && <p className="muted">Todavía no hay capítulos que analizar.</p>}
        {tab === 'longitud' && <Lengths ms={ms} pid={pid} />}
        {tab === 'tension' && <Tension ms={ms} pid={pid} />}
        {tab === 'personajes' && <Matrix ms={ms} rows={chars.map((c) => ({ id: c.id, name: c.name }))} has={(s, id) => s.characterIds.includes(id) || s.povId === id} hint="Escenas de cada capítulo en las que aparece cada personaje (incluye punto de vista)." />}
        {tab === 'lugares' && <Matrix ms={ms} rows={places.map((c) => ({ id: c.id, name: c.name }))} has={(s, id) => s.locationIds.includes(id)} hint="Escenas de cada capítulo ambientadas en cada lugar." />}
        {tab === 'objetos' && <Matrix ms={ms} rows={things.map((c) => ({ id: c.id, name: c.name }))} has={(s, id) => s.objectIds.includes(id)} hint="Escenas de cada capítulo en las que aparece cada objeto." />}
        {tab === 'hilos' && <Matrix ms={ms} rows={strands.map((c) => ({ id: c.id, name: c.name }))} has={(s, id) => s.strandIds.includes(id)} hint="Presencia de cada hilo narrativo a lo largo de los capítulos. Detecta hilos abandonados durante muchos capítulos." />}
        {tab === 'pdv' && <Pov ms={ms} chars={chars} />}
        {tab === 'estado' && <StatusTab ms={ms} />}
        {tab === 'texto' && <TextStats scenes={ms.flatMap((x) => x.scenes)} />}
      </div>
    </div>
  );
}

type MS = ReturnType<typeof sortManuscript>;

function Bars({ data, unit }: { data: { label: string; value: number; to?: string; sub?: string }[]; unit: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="bars">
      {data.map((d, i) => (
        <div key={i} className="bar-row" title={`${d.label}: ${fmtNum(d.value)} ${unit}`}>
          <div className="bar-label">{d.to ? <Link to={d.to}>{d.label}</Link> : d.label}</div>
          <div className="bar-track"><div className="bar-fill" style={{ width: `${(d.value / max) * 100}%` }} /></div>
          <div className="bar-val">{fmtNum(d.value)}{d.sub && <span className="muted small"> {d.sub}</span>}</div>
        </div>
      ))}
    </div>
  );
}

function Lengths({ ms, pid }: { ms: MS; pid: string }) {
  const data = ms.map(({ chapter, scenes }) => ({ label: chapter.title, value: scenes.reduce((a, s) => a + s.words, 0), to: `/p/${pid}/capitulos/${chapter.id}`, sub: `· ${scenes.length} esc.` }));
  const total = data.reduce((a, d) => a + d.value, 0);
  const avg = data.length ? Math.round(total / data.length) : 0;
  const sc = ms.flatMap((x) => x.scenes);
  return (
    <>
      <div className="cards">
        <div className="card stat"><div className="stat-n">{fmtNum(total)}</div><div className="muted">palabras</div></div>
        <div className="card stat"><div className="stat-n">{fmtNum(avg)}</div><div className="muted">media por capítulo</div></div>
        <div className="card stat"><div className="stat-n">{fmtNum(sc.length ? Math.round(total / sc.length) : 0)}</div><div className="muted">media por escena</div></div>
        <div className="card stat"><div className="stat-n">{Math.ceil(total / 250)} min</div><div className="muted">tiempo de lectura estimado · ≈{Math.ceil(total / 300)} págs.</div></div>
      </div>
      <h3>Palabras por capítulo</h3>
      <Bars data={data} unit="palabras" />
    </>
  );
}

function Matrix({ ms, rows, has, hint }: { ms: MS; rows: { id: string; name: string }[]; has: (s: any, id: string) => boolean; hint: string }) {
  if (!rows.length) return <p className="muted">No hay elementos de este tipo.</p>;
  const cells = rows.map((r) => ms.map(({ scenes }) => scenes.filter((s) => has(s, r.id)).length));
  const max = Math.max(1, ...cells.flat());
  return (
    <>
      <p className="hint">{hint}</p>
      <div className="table-wrap">
        <table className="matrix">
          <thead><tr><th></th>{ms.map(({ chapter }, i) => <th key={chapter.id} title={chapter.title}>{i + 1}</th>)}<th>Total</th></tr></thead>
          <tbody>
            {rows.map((r, ri) => (
              <tr key={r.id}>
                <th className="rowh">{r.name}</th>
                {cells[ri].map((n, ci) => (
                  <td key={ci} title={`${r.name} · ${ms[ci].chapter.title}: ${n} escena${n === 1 ? '' : 's'}`} style={n ? { background: `color-mix(in oklab, var(--accent) ${20 + (n / max) * 80}%, var(--surface))`, color: n / max > 0.55 ? 'var(--on-accent)' : undefined } : undefined}>{n || ''}</td>
                ))}
                <td className="num"><strong>{cells[ri].reduce((a, b) => a + b, 0)}</strong></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small muted">Columnas: número de capítulo (pasa el ratón por encima para ver el título).</p>
    </>
  );
}

function Tension({ ms, pid }: { ms: MS; pid: string }) {
  const nav = useNavigate();
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(700);
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  const pts = ms.flatMap(({ chapter, scenes }, ci) => scenes.map((s) => ({ s, ci, chapter, t: s.tension || 0 })));
  const rated = pts.filter((p) => p.t > 0);
  if (!pts.length) return null;
  if (!rated.length) return <p className="hint">Todavía no has valorado la tensión de ninguna escena. Hazlo en el editor de escenas, en <strong>Detalles → Tensión dramática</strong> (de 1 a 10), y aquí verás la curva de toda la novela.</p>;

  const H = 260, L = 34, R = 12, T = 22, B = 26;
  const step = pts.length > 1 ? (w - L - R) / (pts.length - 1) : 0;
  const x = (i: number) => (pts.length > 1 ? L + i * step : (L + w - R) / 2);
  const y = (t: number) => T + (1 - (t - 1) / 9) * (H - T - B);
  // Línea con huecos donde hay escenas sin valorar
  let d = '';
  let pen = false;
  pts.forEach((p, i) => {
    if (!p.t) { pen = false; return; }
    d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.t).toFixed(1)} `;
    pen = true;
  });
  const chStarts = pts.map((p, i) => (i === 0 || pts[i - 1].ci !== p.ci ? i : -1)).filter((i) => i >= 0);
  const avg = rated.reduce((a, p) => a + p.t, 0) / rated.length;
  const peak = rated.reduce((m, p) => (p.t > m.t ? p : m), rated[0]);

  // Tramos planos: 4 o más escenas valoradas seguidas con poca variación
  const flats: { from: number; to: number }[] = [];
  let rs = -1, lo = 0, hi = 0;
  const close = (end: number) => { if (rs >= 0 && end - rs + 1 >= 4) flats.push({ from: rs, to: end }); rs = -1; };
  pts.forEach((p, i) => {
    if (!p.t) { close(i - 1); return; }
    if (rs < 0) { rs = i; lo = hi = p.t; return; }
    const nlo = Math.min(lo, p.t), nhi = Math.max(hi, p.t);
    if (nhi - nlo <= 1) { lo = nlo; hi = nhi; } else { close(i - 1); rs = i; lo = hi = p.t; }
  });
  close(pts.length - 1);

  const hp = hover !== null ? pts[hover] : null;
  return (
    <>
      <div className="cards">
        <div className="card stat"><div className="stat-n">{avg.toFixed(1)}</div><div className="muted">tensión media</div></div>
        <div className="card stat"><div className="stat-n">{peak.t}</div><div className="muted">punto más alto: <Link to={`/p/${pid}/escena/${peak.s.id}`}>{peak.s.title || 'Sin título'}</Link></div></div>
        <div className="card stat"><div className="stat-n">{rated.length}/{pts.length}</div><div className="muted">escenas valoradas</div></div>
      </div>
      <h3>Tensión dramática a lo largo de la novela</h3>
      <p className="hint">Cada punto es una escena, en el orden del manuscrito. Las líneas verticales marcan el comienzo de cada capítulo. Pulsa un punto para abrir la escena.</p>
      <div className="tension-chart" ref={box} onMouseLeave={() => setHover(null)}>
        <svg width={w} height={H} role="img" aria-label="Gráfico de la tensión dramática por escena">
          {[1, 5, 10].map((t) => (
            <g key={t}>
              <line x1={L} x2={w - R} y1={y(t)} y2={y(t)} className="tc-grid" />
              <text x={L - 8} y={y(t) + 4} textAnchor="end" className="tc-axis">{t}</text>
            </g>
          ))}
          {flats.map((f, i) => <rect key={i} x={x(f.from) - 6} y={T - 6} width={x(f.to) - x(f.from) + 12} height={H - T - B + 12} className="tc-flat" rx={4} />)}
          {chStarts.map((i) => (
            <g key={i}>
              <line x1={x(i) - (i ? step / 2 : 0)} x2={x(i) - (i ? step / 2 : 0)} y1={T - 4} y2={H - B} className="tc-ch" />
              {(chStarts.length < 25 || pts[i].ci % 5 === 0) && <text x={x(i)} y={H - 8} textAnchor="middle" className="tc-axis">{pts[i].ci + 1}</text>}
            </g>
          ))}
          <path d={d} className="tc-line" />
          {hp && <line x1={x(hover!)} x2={x(hover!)} y1={T - 4} y2={H - B} className="tc-cross" />}
          {pts.map((p, i) => p.t ? <circle key={p.s.id} cx={x(i)} cy={y(p.t)} r={hover === i ? 6 : 4} className="tc-dot" /> : null)}
          {pts.map((p, i) => (
            <rect key={'h' + p.s.id} x={x(i) - Math.max(step, 12) / 2} y={0} width={Math.max(step, 12)} height={H} fill="none"
              style={{ cursor: 'pointer', pointerEvents: 'all' }} onMouseMove={() => hover !== i && setHover(i)} onClick={() => nav(`/p/${pid}/escena/${p.s.id}`)} />
          ))}
        </svg>
        {hp && (
          <div className="tc-tip" style={{ left: Math.min(Math.max(x(hover!), 90), w - 90), top: hp.t ? y(hp.t) - 12 : H / 2 }}>
            <strong>{hp.s.title || 'Sin título'}</strong>
            <div className="small muted">Cap. {hp.ci + 1}: {hp.chapter.title}</div>
            <div>{hp.t ? `Tensión ${hp.t}/10` : 'Sin valorar'}</div>
          </div>
        )}
      </div>
      <p className="small muted">Eje horizontal: número de capítulo. Eje vertical: tensión de 1 a 10.{flats.length ? ' Las zonas sombreadas son tramos planos (4 o más escenas seguidas con una tensión casi igual): quizá convenga variar el ritmo.' : ''}</p>
      {flats.length > 0 && (
        <>
          <h3>Tramos planos</h3>
          <div className="list">
            {flats.map((f, i) => (
              <div key={i} className="list-row">
                <span className="grow">De <Link to={`/p/${pid}/escena/${pts[f.from].s.id}`}>{pts[f.from].s.title || 'Sin título'}</Link> a <Link to={`/p/${pid}/escena/${pts[f.to].s.id}`}>{pts[f.to].s.title || 'Sin título'}</Link></span>
                <span className="small muted">{f.to - f.from + 1} escenas en torno a {pts[f.from].t}/10</span>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}

function Pov({ ms, chars }: { ms: MS; chars: { id: string; name: string }[] }) {
  const sc = ms.flatMap((x) => x.scenes);
  const byChar = chars.map((c) => ({ label: c.name, value: sc.filter((s) => s.povId === c.id).reduce((a, s) => a + s.words, 0), sub: `· ${sc.filter((s) => s.povId === c.id).length} esc.` })).filter((d) => d.value || d.sub !== '· 0 esc.');
  const none = sc.filter((s) => !s.povId);
  const modes = Object.entries(POV_MODES).filter(([k]) => k).map(([k, v]) => ({ label: v, value: sc.filter((s) => s.povMode === k).length }));
  return (
    <>
      <h3>Palabras narradas desde el punto de vista de cada personaje</h3>
      {byChar.length ? <Bars data={byChar} unit="palabras" /> : <p className="muted">Ninguna escena tiene asignado punto de vista.</p>}
      {none.length > 0 && <p className="small muted">{none.length} escenas sin punto de vista asignado.</p>}
      <h3>Tipo de narrador (escenas)</h3>
      <Bars data={modes} unit="escenas" />
    </>
  );
}

function StatusTab({ ms }: { ms: MS }) {
  const keys = Object.keys(STATUS) as (keyof typeof STATUS)[];
  return (
    <>
      <div className="row wrap">{keys.map((k) => <span key={k} className="chip"><i className="dot" style={{ background: STATUS[k].color }} />{STATUS[k].name}</span>)}</div>
      <div className="list">
        {ms.map(({ chapter, scenes }) => (
          <div key={chapter.id} className="list-row">
            <span className="grow">{chapter.title}</span>
            <div className="status-bar wide">
              {keys.map((k) => { const n = scenes.filter((s) => s.status === k).length; return n ? <div key={k} style={{ flex: n, background: STATUS[k].color }} title={`${STATUS[k].name}: ${n}`} /> : null; })}
            </div>
            <span className="small muted nowrap">{scenes.filter((s) => s.status === 'done').length}/{scenes.length} terminadas</span>
          </div>
        ))}
      </div>
    </>
  );
}

function syllables(word: string) {
  const w = word.toLowerCase().normalize('NFC');
  const m = w.match(/[aeiouáéíóúü]+/g);
  if (!m) return 1;
  let n = 0;
  const strong = (c: string) => 'aeoáéóíú'.includes(c);
  for (const g of m) {
    n += 1;
    for (let i = 0; i < g.length - 1; i++) if (strong(g[i]) && strong(g[i + 1])) n++;
  }
  return Math.max(1, n);
}

function TextStats({ scenes }: { scenes: { content: string }[] }) {
  const r = useMemo(() => {
    const text = scenes.map((s) => stripHtml(s.content)).join('\n\n');
    const words = text.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu) ?? [];
    const sentences = text.split(/[.!?…]+[»"”)]?\s+|\n+/).filter((s) => countWords(s) > 0);
    const paragraphs = text.split(/\n+/).filter((s) => s.trim());
    const freq = new Map<string, number>();
    let syl = 0;
    for (const w of words) {
      const l = w.toLowerCase();
      syl += syllables(l);
      if (l.length > 2 && !STOP.has(l) && !/^\d+$/.test(l)) freq.set(l, (freq.get(l) || 0) + 1);
    }
    const top = [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40);
    const W = words.length || 1;
    const S = sentences.length || 1;
    // Índice de legibilidad Fernández-Huerta (adaptación de Flesch al español)
    const fh = 206.84 - 60 * (syl / W) - 1.02 * (W / S);
    const dialog = paragraphs.filter((p) => /^\s*[—–-]/.test(p)).length;
    return { words: words.length, unique: new Set(words.map((w) => w.toLowerCase())).size, sentences: sentences.length, paragraphs: paragraphs.length, avgS: W / S, avgP: W / (paragraphs.length || 1), fh, top, dialog, chars: text.replace(/\s/g, '').length };
  }, [scenes]);
  const level = r.fh >= 90 ? 'Muy fácil' : r.fh >= 80 ? 'Fácil' : r.fh >= 70 ? 'Algo fácil' : r.fh >= 60 ? 'Normal' : r.fh >= 50 ? 'Algo difícil' : r.fh >= 30 ? 'Difícil' : 'Muy difícil';
  return (
    <>
      <div className="cards">
        <div className="card stat"><div className="stat-n">{fmtNum(r.words)}</div><div className="muted">palabras · {fmtNum(r.chars)} caracteres sin espacios</div></div>
        <div className="card stat"><div className="stat-n">{fmtNum(r.unique)}</div><div className="muted">palabras distintas ({r.words ? Math.round((r.unique / r.words) * 100) : 0}% riqueza léxica)</div></div>
        <div className="card stat"><div className="stat-n">{r.avgS.toFixed(1)}</div><div className="muted">palabras por frase · {fmtNum(r.sentences)} frases</div></div>
        <div className="card stat"><div className="stat-n">{r.avgP.toFixed(0)}</div><div className="muted">palabras por párrafo · {r.paragraphs ? Math.round((r.dialog / r.paragraphs) * 100) : 0}% párrafos de diálogo</div></div>
        <div className="card stat"><div className="stat-n">{r.words ? r.fh.toFixed(0) : '—'}</div><div className="muted">legibilidad Fernández-Huerta: {r.words ? level : '—'}</div></div>
      </div>
      <h3>Palabras más repetidas</h3>
      <p className="hint">Sin artículos, preposiciones ni otras palabras vacías. Útil para detectar muletillas y repeticiones.</p>
      <Bars data={r.top.map(([w, n]) => ({ label: w, value: n }))} unit="veces" />
    </>
  );
}
