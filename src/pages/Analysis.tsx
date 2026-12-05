import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Character, type Scene, type Strand } from '../db';
import { useChapters, useCharacters, useParts, usePid, usePlaces, useScenes, useStrands, useThings } from '../hooks';
import { sortManuscript } from '../lib/data';
import { PALETTE, POV_MODES, STATUS } from '../lib/constants';
import { countWords, fmtDate, fmtNum, stripHtml } from '../lib/util';

type Tab = 'grafico' | 'diagnostico' | 'ritmo' | 'versiones' | 'tension' | 'longitud' | 'personajes' | 'lugares' | 'objetos' | 'hilos' | 'pdv' | 'estado' | 'texto';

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
  const [tab, setTab] = useState<Tab>('diagnostico');
  const ms = sortManuscript(parts, chapters, scenes);

  const TABS: [Tab, string][] = [['diagnostico', 'Diagnóstico'], ['longitud', 'Longitud'], ['ritmo', 'Ritmo'], ['tension', 'Tensión'], ['personajes', 'Personajes'], ['lugares', 'Lugares'], ['objetos', 'Objetos'], ['hilos', 'Hilos narrativos'], ['grafico', 'Gráfico narrativo'], ['pdv', 'Punto de vista'], ['estado', 'Estado'], ['texto', 'Estadísticas del texto'], ['versiones', 'Evolución']];

  return (
    <div className="page scroll-y">
      <div className="page-inner wide">
        <h1>Análisis</h1>
        <div className="tabs scrollable">{TABS.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
        {ms.length === 0 && <p className="muted">Todavía no hay capítulos que analizar.</p>}
        {tab === 'diagnostico' && ms.length > 0 && <Diagnosis ms={ms} pid={pid} chars={chars} strands={strands} />}
        {tab === 'longitud' && <Lengths ms={ms} pid={pid} />}
        {tab === 'ritmo' && ms.length > 0 && <Rhythm ms={ms} pid={pid} />}
        {tab === 'versiones' && <Evolution ms={ms} pid={pid} />}
        {tab === 'tension' && <Tension ms={ms} pid={pid} />}
        {tab === 'personajes' && <Matrix ms={ms} rows={chars.map((c) => ({ id: c.id, name: c.name }))} has={(s, id) => s.characterIds.includes(id) || s.povId === id} hint="Escenas de cada capítulo en las que aparece cada personaje (incluye punto de vista)." />}
        {tab === 'lugares' && <Matrix ms={ms} rows={places.map((c) => ({ id: c.id, name: c.name }))} has={(s, id) => s.locationIds.includes(id)} hint="Escenas de cada capítulo ambientadas en cada lugar." />}
        {tab === 'objetos' && <Matrix ms={ms} rows={things.map((c) => ({ id: c.id, name: c.name }))} has={(s, id) => s.objectIds.includes(id)} hint="Escenas de cada capítulo en las que aparece cada objeto." />}
        {tab === 'hilos' && <Matrix ms={ms} rows={strands.map((c) => ({ id: c.id, name: c.name }))} has={(s, id) => s.strandIds.includes(id)} hint="Presencia de cada hilo narrativo a lo largo de los capítulos. Detecta hilos abandonados durante muchos capítulos." />}
        {tab === 'grafico' && <NarrativeChart ms={ms} chars={chars} places={places} things={things} strands={strands} />}
        {tab === 'pdv' && <Pov ms={ms} chars={chars} />}
        {tab === 'estado' && <StatusTab ms={ms} />}
        {tab === 'texto' && <TextStats ms={ms} pid={pid} />}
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

type ChartItem = { key: string; id: string; name: string; color: string; kind: string; has: (s: Scene) => boolean };

/** Gráfico narrativo: sigue hasta 12 personajes, lugares, objetos o hilos a lo largo de los capítulos. */
function NarrativeChart({ ms, chars, places, things, strands }: { ms: MS; chars: Character[]; places: { id: string; name: string }[]; things: { id: string; name: string }[]; strands: Strand[] }) {
  const MAX = 12;
  const all: ChartItem[] = [
    ...chars.map((c) => ({ key: 'c' + c.id, id: c.id, name: c.name, color: c.color, kind: 'Personajes', has: (s: Scene) => s.characterIds.includes(c.id) || s.povId === c.id })),
    ...strands.map((x) => ({ key: 'h' + x.id, id: x.id, name: x.name, color: x.color, kind: 'Hilos narrativos', has: (s: Scene) => s.strandIds.includes(x.id) })),
    ...places.map((x) => ({ key: 'l' + x.id, id: x.id, name: x.name, color: '', kind: 'Lugares', has: (s: Scene) => s.locationIds.includes(x.id) })),
    ...things.map((x) => ({ key: 'o' + x.id, id: x.id, name: x.name, color: '', kind: 'Objetos', has: (s: Scene) => s.objectIds.includes(x.id) })),
  ];
  const [sel, setSel] = useState<string[] | null>(null);
  const chosen = sel ?? [...chars.filter((c) => c.kind === 'main'), ...chars.filter((c) => c.kind !== 'main')].slice(0, 6).map((c) => 'c' + c.id);
  const items = chosen.map((k) => all.find((x) => x.key === k)).filter(Boolean) as ChartItem[];
  const toggle = (k: string) => setSel(chosen.includes(k) ? chosen.filter((x) => x !== k) : chosen.length >= MAX ? chosen : [...chosen, k]);
  if (!ms.length) return <p className="muted">No hay capítulos todavía.</p>;
  if (!all.length) return <p className="muted">Crea personajes, lugares, objetos o hilos y asígnalos a las escenas para verlos aquí.</p>;
  const colW = Math.max(34, Math.min(70, 900 / ms.length));
  const rowH = 30, left = 150, top = 30;
  const W = left + colW * ms.length + 20, H = top + rowH * Math.max(items.length, 1) + 10;
  const groups = [...new Set(all.map((x) => x.kind))];
  return (
    <>
      <p className="hint">Una línea por elemento: continua en los capítulos en los que aparece y punteada en los que no. Elige hasta {MAX}.</p>
      <div className="chart-pick">
        {groups.map((g) => (
          <div key={g}><div className="small muted">{g}</div>
            <div className="chips">
              {all.filter((x) => x.kind === g).map((x) => {
                const on = chosen.includes(x.key);
                return <button key={x.key} className={'chip' + (on ? ' on' : '')} disabled={!on && chosen.length >= MAX} onClick={() => toggle(x.key)}>{x.name}</button>;
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="table-wrap">
        <svg width={W} height={H} className="narrative-chart" role="img" aria-label="Gráfico narrativo">
          {ms.map(({ chapter }, ci) => (
            <g key={chapter.id}>
              <line x1={left + colW * ci + colW / 2} x2={left + colW * ci + colW / 2} y1={top - 6} y2={H - 6} stroke="var(--border)" strokeWidth={1} />
              <text x={left + colW * ci + colW / 2} y={top - 12} textAnchor="middle" fontSize={11} fill="var(--muted)"><title>{chapter.title}</title>{ci + 1}</text>
            </g>
          ))}
          {items.map((it, ri) => {
            const y = top + rowH * ri + rowH / 2;
            const color = it.color || PALETTE[ri % PALETTE.length];
            const pres = ms.map(({ scenes }) => scenes.filter(it.has).length);
            const x = (ci: number) => left + colW * ci + colW / 2;
            return (
              <g key={it.key}>
                <text x={left - 10} y={y + 4} textAnchor="end" fontSize={12} fill="var(--text)">{it.name.length > 20 ? it.name.slice(0, 19) + '…' : it.name}<title>{it.name}</title></text>
                {pres.slice(1).map((n, i) => {
                  const solid = n > 0 && pres[i] > 0;
                  return <line key={i} x1={x(i)} x2={x(i + 1)} y1={y} y2={y} stroke={color} strokeWidth={solid ? 3 : 1.5} strokeDasharray={solid ? undefined : '3 4'} opacity={solid ? 1 : 0.55} />;
                })}
                {pres.map((n, ci) => n > 0 && <circle key={ci} cx={x(ci)} cy={y} r={Math.min(4 + n, 9)} fill={color}><title>{`${it.name} · ${ms[ci].chapter.title}: ${n} escena${n === 1 ? '' : 's'}`}</title></circle>)}
              </g>
            );
          })}
        </svg>
      </div>
      <p className="small muted">Columnas: número de capítulo. El tamaño del punto indica en cuántas escenas del capítulo aparece.</p>
    </>
  );
}

/** Tramos planos: 4 o más escenas valoradas seguidas cuya tensión varía como mucho 1 punto. */
function flatStretches(ts: number[]) {
  const flats: { from: number; to: number }[] = [];
  let rs = -1, lo = 0, hi = 0;
  const close = (end: number) => { if (rs >= 0 && end - rs + 1 >= 4) flats.push({ from: rs, to: end }); rs = -1; };
  ts.forEach((t, i) => {
    if (!t) { close(i - 1); return; }
    if (rs < 0) { rs = i; lo = hi = t; return; }
    const nlo = Math.min(lo, t), nhi = Math.max(hi, t);
    if (nhi - nlo <= 1) { lo = nlo; hi = nhi; } else { close(i - 1); rs = i; lo = hi = t; }
  });
  close(ts.length - 1);
  return flats;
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

  const flats = flatStretches(pts.map((p) => p.t));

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


/* --------------------------------- Utilidades de texto --------------------------------- */

const WORD_RE = /[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu;
const SENT_SPLIT = /[.!?…]+[»"”)]?\s+|\n+/;
/** Párrafo de diálogo: empieza por raya, guion o comillas. */
const isDialog = (p: string) => /^\s*[—–\-«"“]/.test(p);

interface SceneText { paragraphs: string[]; text: string }
const textCache = new WeakMap<Scene, SceneText>();
function sceneText(s: Scene): SceneText {
  let t = textCache.get(s);
  if (!t) {
    const text = stripHtml(s.content || '');
    t = { text, paragraphs: text.split(/\n+/).filter((p) => p.trim()) };
    textCache.set(s, t);
  }
  return t;
}

const chLabel = (i: number, title: string) => `Cap. ${i + 1}${title ? ` «${title}»` : ''}`;

/* ------------------------------------- Diagnóstico ------------------------------------- */

interface Issue { level: 'warn' | 'info'; title: string; hint?: string; items: { text: ReactNode; to?: string }[] }

function gaps(present: number[], n: number) {
  const inner: { from: number; to: number }[] = [];
  for (let i = 1; i < present.length; i++) if (present[i] - present[i - 1] > 1) inner.push({ from: present[i - 1] + 1, to: present[i] - 1 });
  const trailing = present.length ? n - 1 - present[present.length - 1] : 0;
  return { inner, trailing };
}

function Diagnosis({ ms, pid, chars, strands }: { ms: MS; pid: string; chars: Character[]; strands: Strand[] }) {
  const issues = useMemo(() => {
    const out: Issue[] = [];
    // Solo cuentan los capítulos que ya tienen escenas (los planificados vacíos al final no son «ausencias»).
    const chs = ms.map((x, i) => ({ ...x, i })).filter((x) => x.scenes.length);
    const n = chs.length;
    const G = Math.max(3, Math.ceil(n * 0.2));
    const scenes = chs.flatMap((x) => x.scenes);
    const scTo = (s: Scene) => `/p/${pid}/escena/${s.id}`;
    const chTo = (id: string) => `/p/${pid}/capitulos/${id}`;
    const span = (a: number, b: number) => (a === b ? `el capítulo ${chs[a].i + 1}` : `los capítulos ${chs[a].i + 1} a ${chs[b].i + 1}`);

    // Personajes
    const gone: Issue['items'] = [];
    const away: Issue['items'] = [];
    const unused: Issue['items'] = [];
    for (const c of chars) {
      const present = chs.map((x, k) => (x.scenes.some((s) => s.characterIds.includes(c.id) || s.povId === c.id) ? k : -1)).filter((k) => k >= 0);
      if (!present.length) { if (c.kind === 'main') unused.push({ text: c.name, to: `/p/${pid}/personajes/${c.id}` }); continue; }
      if (c.kind !== 'main' && present.length < 3) continue;
      const g = gaps(present, n);
      for (const x of g.inner) if (x.to - x.from + 1 >= G) away.push({ text: <><strong>{c.name}</strong> no aparece en {span(x.from, x.to)} ({x.to - x.from + 1} capítulos)</>, to: `/p/${pid}/personajes/${c.id}` });
      if (c.kind === 'main' && g.trailing >= G) gone.push({ text: <><strong>{c.name}</strong> no vuelve a aparecer después del capítulo {chs[present[present.length - 1]].i + 1}</>, to: `/p/${pid}/personajes/${c.id}` });
    }
    if (gone.length) out.push({ level: 'warn', title: 'Personajes principales que desaparecen', hint: '¿Se cierra su historia o se ha quedado olvidado?', items: gone });
    if (away.length) out.push({ level: 'warn', title: 'Ausencias largas de personajes', hint: `Personajes que pasan ${G} o más capítulos seguidos sin aparecer. El lector puede olvidarlos.`, items: away });
    if (unused.length) out.push({ level: 'info', title: 'Personajes principales sin escenas', hint: 'No figuran en ninguna escena (ni como punto de vista).', items: unused });

    // Hilos
    const strandItems: Issue['items'] = [];
    const strandEmpty: Issue['items'] = [];
    for (const st of strands) {
      const present = chs.map((x, k) => (x.scenes.some((s) => s.strandIds.includes(st.id)) ? k : -1)).filter((k) => k >= 0);
      if (!present.length) { strandEmpty.push({ text: st.name }); continue; }
      const g = gaps(present, n);
      for (const x of g.inner) if (x.to - x.from + 1 >= G) strandItems.push({ text: <>El hilo <strong>{st.name}</strong> se interrumpe en {span(x.from, x.to)}</> });
      if (g.trailing >= G) strandItems.push({ text: <>El hilo <strong>{st.name}</strong> no vuelve a aparecer después del capítulo {chs[present[present.length - 1]].i + 1}. ¿Se cierra?</> });
    }
    if (strandItems.length) out.push({ level: 'warn', title: 'Hilos narrativos interrumpidos o abandonados', items: strandItems });
    if (strandEmpty.length) out.push({ level: 'info', title: 'Hilos narrativos sin escenas', items: strandEmpty });

    // Longitud de capítulos
    const lens = chs.map((x) => ({ x, w: x.scenes.reduce((a, s) => a + (s.words || 0), 0) })).filter((c) => c.w > 0);
    if (lens.length >= 4) {
      const sorted = lens.map((c) => c.w).sort((a, b) => a - b);
      const med = sorted[Math.floor(sorted.length / 2)];
      const odd = lens.filter((c) => c.w > med * 2 || c.w < med * 0.4);
      if (odd.length) out.push({
        level: 'info', title: 'Capítulos de longitud muy distinta a la habitual',
        hint: `La longitud típica de tus capítulos es de unas ${fmtNum(med)} palabras (la mediana). Estos tienen más del doble o menos de la mitad; puede ser intencionado.`,
        items: odd.map((c) => ({ text: <>{chLabel(c.x.i, c.x.chapter.title)}: {fmtNum(c.w)} palabras ({c.w > med ? 'muy largo' : 'muy corto'})</>, to: chTo(c.x.chapter.id) })),
      });
    }

    // Tensión
    const ts = scenes.map((s) => s.tension || 0);
    if (ts.some((t) => t)) {
      const flats = flatStretches(ts);
      if (flats.length) out.push({
        level: 'warn', title: 'Tramos de tensión plana', hint: '4 o más escenas seguidas con una tensión casi igual. Quizá convenga variar el ritmo.',
        items: flats.map((f) => ({ text: <>De «{scenes[f.from].title || 'Sin título'}» a «{scenes[f.to].title || 'Sin título'}» ({f.to - f.from + 1} escenas en torno a {ts[f.from]}/10)</>, to: scTo(scenes[f.from]) })),
      });
      const unrated = scenes.filter((s) => !s.tension);
      if (unrated.length) out.push({ level: 'info', title: 'Escenas sin tensión valorada', items: unrated.map((s) => ({ text: s.title || 'Sin título', to: scTo(s) })) });
    }

    // Escenas
    const empty = scenes.filter((s) => !s.words);
    if (empty.length) out.push({ level: 'info', title: 'Escenas sin texto', items: empty.map((s) => ({ text: s.title || 'Sin título', to: scTo(s) })) });
    if (scenes.length && scenes.filter((s) => s.povId).length >= scenes.length / 2) {
      const noPov = scenes.filter((s) => !s.povId);
      if (noPov.length) out.push({ level: 'info', title: 'Escenas sin punto de vista', hint: 'La mayoría de tus escenas lo tienen asignado; a estas les falta.', items: noPov.map((s) => ({ text: s.title || 'Sin título', to: scTo(s) })) });
    }
    if (scenes.length && scenes.filter((s) => s.synopsis?.trim()).length >= scenes.length / 2) {
      const noSyn = scenes.filter((s) => !s.synopsis?.trim());
      if (noSyn.length) out.push({ level: 'info', title: 'Escenas sin sinopsis', items: noSyn.map((s) => ({ text: s.title || 'Sin título', to: scTo(s) })) });
    }
    return out;
  }, [ms, pid, chars, strands]);

  const warns = issues.filter((i) => i.level === 'warn');
  const infos = issues.filter((i) => i.level === 'info');
  return (
    <>
      <p className="hint">Avisos automáticos sobre la estructura de la novela. No son errores: son puntos que merece la pena revisar. Pulsa un elemento para ir a él.</p>
      {issues.length === 0 && <div className="diag-ok">No hay nada que señalar: la estructura está equilibrada según los datos de tus escenas.</div>}
      {warns.map((x, i) => <IssueBox key={'w' + i} issue={x} />)}
      {infos.length > 0 && warns.length > 0 && <h3>Otros detalles</h3>}
      {infos.map((x, i) => <IssueBox key={'i' + i} issue={x} />)}
    </>
  );
}

function IssueBox({ issue }: { issue: Issue }) {
  const [all, setAll] = useState(false);
  const LIMIT = 6;
  const items = all ? issue.items : issue.items.slice(0, LIMIT);
  return (
    <div className={'diag ' + issue.level}>
      <div className="diag-head"><span className="diag-ico">{issue.level === 'warn' ? '!' : 'i'}</span><strong className="grow">{issue.title}</strong><span className="badge">{issue.items.length}</span></div>
      {issue.hint && <p className="small muted diag-hint">{issue.hint}</p>}
      <ul className="diag-list">
        {items.map((it, k) => <li key={k}>{it.to ? <Link to={it.to}>{it.text}</Link> : it.text}</li>)}
      </ul>
      {issue.items.length > LIMIT && <button className="btn small" onClick={() => setAll(!all)}>{all ? 'Ver menos' : `Ver los ${issue.items.length - LIMIT} restantes`}</button>}
    </div>
  );
}

/* ---------------------------------------- Ritmo ---------------------------------------- */

function Rhythm({ ms, pid }: { ms: MS; pid: string }) {
  const rows = useMemo(() => ms.map(({ chapter, scenes }, i) => {
    let words = 0, dialog = 0, sentences = 0, paragraphs = 0;
    for (const s of scenes) {
      for (const p of sceneText(s).paragraphs) {
        const w = countWords(p);
        words += w; paragraphs++;
        if (isDialog(p)) dialog += w;
        sentences += p.split(SENT_SPLIT).filter((x) => countWords(x) > 0).length;
      }
    }
    return { i, chapter, words, dialogPct: words ? (dialog / words) * 100 : 0, avgSentence: sentences ? words / sentences : 0, avgParagraph: paragraphs ? words / paragraphs : 0 };
  }), [ms]);
  const written = rows.filter((r) => r.words > 0);
  if (!written.length) return <p className="muted">Todavía no hay texto que analizar.</p>;
  const tw = written.reduce((a, r) => a + r.words, 0);
  const avgDialog = written.reduce((a, r) => a + r.dialogPct * r.words, 0) / tw;
  const avgSent = written.reduce((a, r) => a + r.avgSentence * r.words, 0) / tw;
  const maxSent = Math.max(...written.map((r) => r.avgSentence));
  const most = written.reduce((m, r) => (r.dialogPct > m.dialogPct ? r : m));
  const least = written.reduce((m, r) => (r.dialogPct < m.dialogPct ? r : m));
  // Rachas de 3 o más capítulos seguidos con poco diálogo y frases largas: tramos densos.
  const dense: (typeof written)[] = [];
  let run: typeof written = [];
  for (const r of written) {
    if (r.dialogPct < avgDialog * 0.5 && r.avgSentence > avgSent) run.push(r);
    else { if (run.length >= 3) dense.push(run); run = []; }
  }
  if (run.length >= 3) dense.push(run);
  const pct = (d: typeof written) => d.reduce((a, r) => a + r.dialogPct, 0) / d.length;
  return (
    <>
      <div className="cards">
        <div className="card stat"><div className="stat-n">{avgDialog.toFixed(0)}%</div><div className="muted">del texto es diálogo</div></div>
        <div className="card stat"><div className="stat-n">{avgSent.toFixed(1)}</div><div className="muted">palabras por frase de media</div></div>
        <div className="card stat"><div className="stat-n">{most.dialogPct.toFixed(0)}%</div><div className="muted">más diálogo: <Link to={`/p/${pid}/capitulos/${most.chapter.id}`}>{chLabel(most.i, most.chapter.title)}</Link></div></div>
        <div className="card stat"><div className="stat-n">{least.dialogPct.toFixed(0)}%</div><div className="muted">menos diálogo: <Link to={`/p/${pid}/capitulos/${least.chapter.id}`}>{chLabel(least.i, least.chapter.title)}</Link></div></div>
      </div>
      {dense.length > 0 && (
        <div className="diag warn">
          <div className="diag-head"><span className="diag-ico">!</span><strong className="grow">Tramos densos</strong></div>
          <p className="small muted diag-hint">Capítulos seguidos con poco diálogo y frases más largas que la media: es donde la lectura puede hacerse más lenta.</p>
          <ul className="diag-list">{dense.map((d, k) => <li key={k}>Capítulos {d[0].i + 1} a {d[d.length - 1].i + 1} ({d.length} capítulos, {pct(d) < 1 ? 'casi sin diálogo' : `${pct(d).toFixed(0)}% de diálogo`})</li>)}</ul>
        </div>
      )}
      <h3>Ritmo por capítulo</h3>
      <p className="hint">Se considera diálogo todo párrafo que empieza por raya (—), guion o comillas. Las frases largas y la falta de diálogo ralentizan la lectura; alternarlas da variedad al ritmo.</p>
      <div className="table-wrap">
        <table className="rhythm">
          <thead><tr><th>Capítulo</th><th className="num">Palabras</th><th>Diálogo</th><th>Palabras por frase</th><th className="num">Por párrafo</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.chapter.id} className={r.words ? '' : 'muted'}>
                <td><Link to={`/p/${pid}/capitulos/${r.chapter.id}`}>{chLabel(r.i, r.chapter.title)}</Link></td>
                <td className="num">{fmtNum(r.words)}</td>
                <td><MiniBar value={r.dialogPct} max={100} label={r.words ? `${r.dialogPct.toFixed(0)}%` : '—'} /></td>
                <td><MiniBar value={r.avgSentence} max={maxSent} label={r.words ? r.avgSentence.toFixed(1) : '—'} alt /></td>
                <td className="num">{r.words ? r.avgParagraph.toFixed(0) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function MiniBar({ value, max, label, alt }: { value: number; max: number; label: string; alt?: boolean }) {
  return (
    <div className="minibar">
      <div className="minibar-track"><div className={'minibar-fill' + (alt ? ' alt' : '')} style={{ width: `${max ? Math.min(100, (value / max) * 100) : 0}%` }} /></div>
      <span>{label}</span>
    </div>
  );
}

/* ------------------------------------ Estadísticas del texto ------------------------------------ */

function TextStats({ ms, pid }: { ms: MS; pid: string }) {
  const [ch, setCh] = useState('');
  const scenes = useMemo(() => (ch ? ms.filter((x) => x.chapter.id === ch) : ms).flatMap((x) => x.scenes), [ms, ch]);
  const r = useMemo(() => {
    const paragraphs = scenes.flatMap((s) => sceneText(s).paragraphs);
    const text = paragraphs.join('\n');
    const words = text.match(WORD_RE) ?? [];
    const sentences = text.split(SENT_SPLIT).filter((s) => countWords(s) > 0);
    const freq = new Map<string, number>();
    let syl = 0;
    for (const w of words) {
      const l = w.toLowerCase();
      syl += syllables(l);
      if (l.length > 2 && !STOP.has(l) && !/^\d+$/.test(l)) freq.set(l, (freq.get(l) || 0) + 1);
    }
    const top = [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30);

    // Expresiones de 2 y 3 palabras (sin cruzar signos de puntuación ni párrafos)
    const grams = new Map<string, number>();
    for (const p of paragraphs) for (const part of p.split(/[.!?…;:,()«»"“”—–]+/)) {
      const ws = (part.match(WORD_RE) ?? []).map((w) => w.toLowerCase());
      for (let i = 0; i < ws.length; i++) for (const n of [2, 3]) {
        if (i + n > ws.length) continue;
        const g = ws.slice(i, i + n);
        const last = g[n - 1];
        if (STOP.has(last) || last.length < 3 || /^\d+$/.test(last)) continue;
        const k = g.join(' ');
        grams.set(k, (grams.get(k) || 0) + 1);
      }
    }
    let phrases = [...grams.entries()].filter(([, n]) => n >= 3);
    // Quita los pares contenidos en una expresión de 3 palabras que aparece igual de a menudo
    const drop = new Set<string>();
    for (const [k, n] of phrases) {
      const w = k.split(' ');
      if (w.length !== 3) continue;
      for (const b of [`${w[0]} ${w[1]}`, `${w[1]} ${w[2]}`]) if ((grams.get(b) || 0) <= n) drop.add(b);
    }
    phrases = phrases.filter(([k]) => !drop.has(k)).sort((a, b) => b[1] - a[1] || b[0].length - a[0].length).slice(0, 25);

    const W = words.length || 1;
    const S = sentences.length || 1;
    // Índice de legibilidad Fernández-Huerta (adaptación de Flesch al español)
    const fh = 206.84 - 60 * (syl / W) - 1.02 * (W / S);
    const dialog = paragraphs.filter(isDialog).length;
    return { words: words.length, unique: new Set(words.map((w) => w.toLowerCase())).size, sentences: sentences.length, paragraphs: paragraphs.length, avgS: W / S, avgP: W / (paragraphs.length || 1), fh, top, phrases, dialog, chars: text.replace(/\s/g, '').length };
  }, [scenes]);
  const level = r.fh >= 90 ? 'Muy fácil' : r.fh >= 80 ? 'Fácil' : r.fh >= 70 ? 'Algo fácil' : r.fh >= 60 ? 'Normal' : r.fh >= 50 ? 'Algo difícil' : r.fh >= 30 ? 'Difícil' : 'Muy difícil';
  const per1000 = (n: number) => (r.words >= 1000 ? `· ${((n / r.words) * 1000).toFixed(1).replace('.', ',')}‰` : '');
  const search = (w: string) => `/p/${pid}/buscar?q=${encodeURIComponent(w)}`;
  return (
    <>
      <div className="row">
        <label className="field inline"><span>Analizar</span>
          <select value={ch} onChange={(e) => setCh(e.target.value)}>
            <option value="">Toda la novela</option>
            {ms.map(({ chapter }, i) => <option key={chapter.id} value={chapter.id}>{chLabel(i, chapter.title)}</option>)}
          </select>
        </label>
      </div>
      <div className="cards">
        <div className="card stat"><div className="stat-n">{fmtNum(r.words)}</div><div className="muted">palabras · {fmtNum(r.chars)} caracteres sin espacios</div></div>
        <div className="card stat"><div className="stat-n">{fmtNum(r.unique)}</div><div className="muted">palabras distintas ({r.words ? Math.round((r.unique / r.words) * 100) : 0}% riqueza léxica)</div></div>
        <div className="card stat"><div className="stat-n">{r.avgS.toFixed(1)}</div><div className="muted">palabras por frase · {fmtNum(r.sentences)} frases</div></div>
        <div className="card stat"><div className="stat-n">{r.avgP.toFixed(0)}</div><div className="muted">palabras por párrafo · {r.paragraphs ? Math.round((r.dialog / r.paragraphs) * 100) : 0}% párrafos de diálogo</div></div>
        <div className="card stat"><div className="stat-n">{r.words ? r.fh.toFixed(0) : '—'}</div><div className="muted">legibilidad Fernández-Huerta: {r.words ? level : '—'}</div></div>
      </div>
      <div className="two-col">
        <div>
          <h3>Palabras más repetidas</h3>
          <p className="hint">Sin artículos, preposiciones ni otras palabras vacías. ‰ = veces por cada mil palabras. Pulsa una para buscarla en el texto.</p>
          {r.top.length ? <Bars data={r.top.map(([w, n]) => ({ label: w, value: n, to: search(w), sub: per1000(n) }))} unit="veces" /> : <p className="muted">Sin datos.</p>}
        </div>
        <div>
          <h3>Expresiones más repetidas</h3>
          <p className="hint">Grupos de 2 o 3 palabras que aparecen al menos 3 veces: suelen delatar muletillas («de repente», «se dio cuenta»).</p>
          {r.phrases.length ? <Bars data={r.phrases.map(([w, n]) => ({ label: w, value: n, to: search(w), sub: per1000(n) }))} unit="veces" /> : <p className="muted">No hay expresiones repetidas 3 veces o más.</p>}
        </div>
      </div>
    </>
  );
}

/* ---------------------------------- Evolución entre versiones ---------------------------------- */

function Evolution({ ms, pid }: { ms: MS; pid: string }) {
  const all = useLiveQuery(() => db.versions.where('projectId').equals(pid).sortBy('createdAt'), [pid]);
  const [auto, setAuto] = useState(false);
  if (all === undefined) return null;
  if (!all.length) return <p className="hint">Todavía no has guardado ninguna versión del proyecto. Cuando lo hagas (en <Link to={`/p/${pid}/versiones`}>Versiones</Link>), aquí verás cómo cambia la novela de una revisión a otra: palabras totales y qué capítulos crecen o se recortan.</p>;
  const vs = all.filter((v) => auto || !v.auto).slice(-8);
  const cols = [
    ...vs.map((v) => ({ key: v.id, title: v.title, date: v.createdAt, chapters: (v.tables.chapters ?? []) as { id: string; title: string }[], scenes: (v.tables.scenes ?? []) as Scene[] })),
    { key: 'actual', title: 'Actual', date: Date.now(), chapters: ms.map((x) => x.chapter) as { id: string; title: string }[], scenes: ms.flatMap((x) => x.scenes) as Scene[] },
  ];
  const wordsBy = cols.map((c) => {
    const m = new Map<string, number>();
    for (const s of c.scenes) m.set(s.chapterId, (m.get(s.chapterId) || 0) + (s.words || 0));
    return m;
  });
  const has = cols.map((c) => new Set(c.chapters.map((x) => x.id)));
  const totals = cols.map((c) => c.scenes.reduce((a, s) => a + (s.words || 0), 0));
  // Filas: capítulos actuales en orden; después, los que solo existen en versiones anteriores.
  const rows: { id: string; title: string; gone: boolean }[] = ms.map((x) => ({ id: x.chapter.id, title: x.chapter.title, gone: false }));
  const seen = new Set(rows.map((r) => r.id));
  for (let i = cols.length - 2; i >= 0; i--) for (const c of cols[i].chapters) if (!seen.has(c.id)) { seen.add(c.id); rows.push({ id: c.id, title: c.title, gone: true }); }
  const signed = (d: number) => `${d >= 0 ? '+' : '−'}${fmtNum(Math.abs(d))}`;
  return (
    <>
      <p className="hint">Cómo ha cambiado la novela entre las versiones guardadas (como mucho, las 8 más recientes) y el texto actual.</p>
      {all.some((v) => v.auto) && <label className="check"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Incluir las versiones automáticas</label>}
      <h3>Palabras totales</h3>
      <Bars data={cols.map((c, i) => ({ label: c.title, value: totals[i], to: c.key === 'actual' ? undefined : `/p/${pid}/versiones/${c.key}`, sub: i ? `(${signed(totals[i] - totals[i - 1])})` : '' }))} unit="palabras" />
      <h3>Palabras por capítulo</h3>
      <p className="small muted">Debajo de cada cifra, la diferencia con la columna anterior. «—»: el capítulo no existía en esa versión.</p>
      <div className="table-wrap">
        <table className="evo">
          <thead><tr><th>Capítulo</th>{cols.map((c) => <th key={c.key} className="num" title={c.key === 'actual' ? 'Texto actual' : fmtDate(c.date)}>{c.title}</th>)}</tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={r.gone ? 'muted' : ''}>
                <td>{r.gone ? <>{r.title || 'Sin título'} <span className="small">(eliminado)</span></> : <Link to={`/p/${pid}/capitulos/${r.id}`}>{r.title || 'Sin título'}</Link>}</td>
                {cols.map((c, i) => {
                  if (!has[i].has(r.id)) return <td key={c.key} className="num muted">—</td>;
                  const w = wordsBy[i].get(r.id) || 0;
                  const prev = i > 0 && has[i - 1].has(r.id) ? wordsBy[i - 1].get(r.id) || 0 : undefined;
                  return (
                    <td key={c.key} className="num">
                      {fmtNum(w)}
                      {prev !== undefined && prev !== w && <div className={'evo-d ' + (w > prev ? 'up' : 'down')}>{signed(w - prev)}</div>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
