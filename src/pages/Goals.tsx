import { useState } from 'react';
import { db } from '../db';
import { usePid, useProject, useScenes, useStats } from '../hooks';
import { fmtDay, fmtNum, todayStr } from '../lib/util';
import { Progress } from '../components/ui';

export default function Goals() {
  const pid = usePid();
  const p = useProject(pid);
  const scenes = useScenes(pid);
  const stats = useStats(pid);
  const [range, setRange] = useState(30);
  if (!p) return null;
  const total = scenes.reduce((a, s) => a + s.words, 0);
  const up = (patch: any) => db.projects.update(pid, patch);
  const byDate = new Map(stats.map((s) => [s.date, s.words]));
  const today = byDate.get(todayStr()) ?? 0;

  const days: { date: string; words: number }[] = [];
  for (let i = range - 1; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const k = todayStr(d);
    days.push({ date: k, words: byDate.get(k) ?? 0 });
  }
  let streak = 0;
  for (let i = 0; ; i++) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const w = byDate.get(todayStr(d)) ?? 0;
    const ok = p.dailyGoal ? w >= p.dailyGoal : w > 0;
    if (ok) streak++;
    else if (i === 0) continue;
    else break;
    if (i > 3650) break;
  }
  const best = stats.reduce((m, s) => (s.words > m.words ? s : m), { date: '', words: 0 });
  const written = stats.filter((s) => s.words > 0);
  const avg = written.length ? Math.round(written.reduce((a, s) => a + s.words, 0) / written.length) : 0;

  let daysLeft = 0, perDay = 0;
  if (p.deadline) {
    daysLeft = Math.ceil((new Date(p.deadline + 'T23:59').getTime() - Date.now()) / 86400000);
    perDay = daysLeft > 0 ? Math.ceil(Math.max(0, p.wordGoal - total) / daysLeft) : 0;
  }
  const max = Math.max(p.dailyGoal || 0, ...days.map((d) => d.words), 1);
  const projection = avg > 0 && p.wordGoal > total ? new Date(Date.now() + Math.ceil((p.wordGoal - total) / avg) * 86400000) : null;

  return (
    <div className="page scroll-y">
      <div className="page-inner">
        <h1>Objetivos y estadísticas</h1>
        <div className="grid3 tight">
          <label className="field"><span>Objetivo del manuscrito (palabras)</span><input type="number" min={0} step={1000} value={p.wordGoal || ''} onChange={(e) => up({ wordGoal: +e.target.value })} /></label>
          <label className="field"><span>Objetivo diario (palabras)</span><input type="number" min={0} step={50} value={p.dailyGoal || ''} onChange={(e) => up({ dailyGoal: +e.target.value })} /></label>
          <label className="field"><span>Fecha límite</span><input type="date" value={p.deadline} onChange={(e) => up({ deadline: e.target.value })} /></label>
        </div>

        <div className="cards">
          <div className="card stat">
            <div className="stat-n">{fmtNum(total)}</div><div className="muted">de {fmtNum(p.wordGoal)} palabras</div>
            <Progress value={total} max={p.wordGoal} /><div className="small muted">{p.wordGoal ? Math.round((total / p.wordGoal) * 100) : 0}% completado · faltan {fmtNum(Math.max(0, p.wordGoal - total))}</div>
          </div>
          <div className="card stat">
            <div className="stat-n">{fmtNum(today)}</div><div className="muted">palabras hoy</div>
            {p.dailyGoal > 0 && <><Progress value={today} max={p.dailyGoal} /><div className="small muted">{today >= p.dailyGoal ? '¡Objetivo diario cumplido!' : `faltan ${fmtNum(p.dailyGoal - today)}`}</div></>}
          </div>
          <div className="card stat">
            <div className="stat-n">{streak}</div><div className="muted">día{streak === 1 ? '' : 's'} seguidos {p.dailyGoal ? 'cumpliendo el objetivo' : 'escribiendo'}</div>
          </div>
          {p.deadline && (
            <div className="card stat">
              <div className="stat-n">{daysLeft > 0 ? daysLeft : 0}</div><div className="muted">días hasta el {fmtDay(p.deadline)}</div>
              {daysLeft > 0 && <div className="small muted">Necesitas {fmtNum(perDay)} palabras al día</div>}
              {daysLeft <= 0 && <div className="small muted">La fecha límite ha pasado</div>}
            </div>
          )}
          <div className="card stat">
            <div className="stat-n">{fmtNum(avg)}</div><div className="muted">media por día escrito</div>
            {best.words > 0 && <div className="small muted">Mejor día: {fmtNum(best.words)} ({fmtDay(best.date)})</div>}
            {projection && <div className="small muted">A este ritmo terminarás el {projection.toLocaleDateString('es-ES', { dateStyle: 'long' })}</div>}
          </div>
        </div>

        <div className="row">
          <h2 className="grow">Palabras escritas por día</h2>
          <div className="seg">{[14, 30, 90, 365].map((n) => <button key={n} className={range === n ? 'on' : ''} onClick={() => setRange(n)}>{n} días</button>)}</div>
        </div>
        <div className="cols-chart" style={{ '--n': days.length } as React.CSSProperties}>
          {p.dailyGoal > 0 && <div className="goal-line" style={{ bottom: `${(p.dailyGoal / max) * 100}%` }}><span>objetivo {fmtNum(p.dailyGoal)}</span></div>}
          {days.map((d) => (
            <div key={d.date} className="col" title={`${fmtDay(d.date)}: ${fmtNum(d.words)} palabras`}>
              <div className={'col-fill' + (d.words < 0 ? ' neg' : '') + (p.dailyGoal && d.words >= p.dailyGoal ? ' met' : '')} style={{ height: `${(Math.abs(d.words) / max) * 100}%` }} />
            </div>
          ))}
        </div>
        <div className="cols-axis"><span>{fmtDay(days[0].date)}</span><span>Hoy</span></div>
        <p className="small muted">Las palabras se cuentan como diferencia neta: si borras texto, el día puede quedar en negativo.</p>
      </div>
    </div>
  );
}
