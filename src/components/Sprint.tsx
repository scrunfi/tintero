import { useEffect, useState } from 'react';
import { useScenes } from '../hooks';
import { closeSprint, finishSprint, fmtClock, startBreak, startSprint, useSprint } from '../lib/sprint';
import { fmtNum } from '../lib/util';
import { useSettings } from '../settings';
import { Modal } from './ui';

/** Diálogo para empezar un sprint. */
export function SprintStartModal({ pid, onClose }: { pid: string; onClose: () => void }) {
  const { s, set } = useSettings();
  const [minutes, setMinutes] = useState(s.sprintMinutes);
  const [goal, setGoal] = useState(s.sprintGoal);
  const go = async () => {
    set({ sprintMinutes: minutes, sprintGoal: goal });
    await startSprint(pid, minutes, goal);
    onClose();
  };
  return (
    <Modal title="Sprint de escritura" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancelar</button><button className="btn primary" onClick={go} disabled={minutes < 1}>Empezar</button></>}>
      <p className="hint">Escribe sin parar durante un tiempo fijo, sin corregir. Cuentan las palabras netas que añadas en cualquier escena del proyecto.</p>
      <div className="field"><span>Duración</span>
        <div className="seg">{[10, 15, 25, 45, 60].map((m) => <button key={m} className={minutes === m ? 'on' : ''} onClick={() => setMinutes(m)}>{m} min</button>)}</div>
      </div>
      <div className="grid2 tight">
        <label className="field"><span>Minutos</span><input type="number" min={1} max={240} value={minutes} onChange={(e) => setMinutes(Math.max(0, +e.target.value))} /></label>
        <label className="field"><span>Objetivo de palabras (0 = sin objetivo)</span><input type="number" min={0} step={50} value={goal} onChange={(e) => setGoal(Math.max(0, +e.target.value))} /></label>
      </div>
    </Modal>
  );
}

/** Indicador flotante del sprint en curso, del resultado o del descanso. */
export function SprintWidget({ pid }: { pid: string }) {
  const sp = useSprint();
  const { s: st } = useSettings();
  const scenes = useScenes(pid);
  const [now, setNow] = useState(Date.now());
  const active = sp.phase !== 'idle' && sp.projectId === pid;

  useEffect(() => {
    if (!active || sp.phase === 'done') return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active, sp.phase]);

  const left = sp.start + sp.minutes * 60000 - now;
  useEffect(() => {
    if (!active || left > 0) return;
    if (sp.phase === 'run') finishSprint();
    if (sp.phase === 'break') closeSprint();
  }, [active, left <= 0, sp.phase]);

  if (!active) return null;

  if (sp.phase === 'run') {
    const total = scenes.reduce((a, s) => a + (s.words || 0), 0);
    const words = total - sp.startWords;
    const pct = sp.goal ? Math.min(100, Math.max(0, (words / sp.goal) * 100)) : ((now - sp.start) / (sp.minutes * 60000)) * 100;
    return (
      <div className="sprint-pill" role="status">
        <span className="sprint-clock">⏱ {fmtClock(left)}</span>
        <span>{words >= 0 ? '+' : ''}{fmtNum(words)}{sp.goal ? ` / ${fmtNum(sp.goal)}` : ''} pal.</span>
        <div className="sprint-bar"><div style={{ width: pct + '%' }} /></div>
        <button className="icon-btn" title="Terminar ahora" onClick={() => confirm('¿Terminar el sprint ahora? Se guardará con el tiempo transcurrido.') && finishSprint()}>■</button>
        <button className="icon-btn" title="Cancelar sin guardar" onClick={() => confirm('¿Cancelar el sprint sin guardarlo?') && closeSprint()}>✕</button>
      </div>
    );
  }

  if (sp.phase === 'break') {
    return (
      <div className="sprint-pill break" role="status">
        <span className="sprint-clock">☕ Descanso {fmtClock(left)}</span>
        <button className="btn small" onClick={closeSprint}>Terminar descanso</button>
      </div>
    );
  }

  const met = sp.goal > 0 && sp.words >= sp.goal;
  return (
    <div className="sprint-card" role="dialog" aria-label="Sprint terminado">
      <h4>{met ? '¡Objetivo cumplido!' : 'Sprint terminado'}</h4>
      <div className="sprint-big">{fmtNum(sp.words)} <span className="muted">palabras</span></div>
      <p className="small muted">En {sp.minutes} min · {fmtNum(Math.round(sp.words / Math.max(1, sp.minutes)))} palabras por minuto{sp.goal && !met ? ` · objetivo ${fmtNum(sp.goal)}` : ''}</p>
      <div className="row tight">
        <button className="btn small" onClick={() => startBreak(5)}>☕ Descanso 5 min</button>
        <button className="btn small primary" onClick={() => startSprint(pid, st.sprintMinutes, sp.goal)}>Otro sprint</button>
        <button className="btn small" onClick={closeSprint}>Cerrar</button>
      </div>
    </div>
  );
}
