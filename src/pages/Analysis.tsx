import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useChapters, useCharacters, useParts, usePid, usePlaces, useScenes, useStrands, useThings } from '../hooks';
import { sortManuscript } from '../lib/data';
import { POV_MODES, STATUS } from '../lib/constants';
import { countWords, fmtNum, stripHtml } from '../lib/util';

type Tab = 'longitud' | 'personajes' | 'lugares' | 'objetos' | 'hilos' | 'pdv' | 'estado' | 'texto';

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

  const TABS: [Tab, string][] = [['longitud', 'Longitud'], ['personajes', 'Personajes'], ['lugares', 'Lugares'], ['objetos', 'Objetos'], ['hilos', 'Hilos narrativos'], ['pdv', 'Punto de vista'], ['estado', 'Estado'], ['texto', 'Estadísticas del texto']];

  return (
    <div className="page scroll-y">
      <div className="page-inner wide">
        <h1>Análisis</h1>
        <div className="tabs scrollable">{TABS.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
        {ms.length === 0 && <p className="muted">Todavía no hay capítulos que analizar.</p>}
        {tab === 'longitud' && <Lengths ms={ms} pid={pid} />}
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
