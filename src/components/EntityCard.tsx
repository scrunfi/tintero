import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { Chapter, ImageItem, Scene, SceneStatus } from '../db';
import { useChapters, useParts, useScenes } from '../hooks';
import { sortManuscript } from '../lib/data';
import { STATUS } from '../lib/constants';
import { stripHtml } from '../lib/util';

/** Recuento con la lista de nombres al pasar el ratón (tarjetas estilo bibisco 6). */
export function Stat({ icon, n, title, items }: { icon: string; n: number; title: string; items: string[] }) {
  return (
    <span className="ch-stat">
      {icon} {n}
      {items.length > 0 && <span className="ch-pop"><span className="ch-pop-title">{title}</span>{items.slice(0, 12).map((x, i) => <span key={i}>{x}</span>)}{items.length > 12 && <span className="muted">y {items.length - 12} más…</span>}</span>}
    </span>
  );
}

export type OrderedScene = Scene & { chapter: Chapter; chapterNum: number };

/** Escenas del proyecto en el orden del manuscrito, con su capítulo y el número de este. */
export function useOrderedScenes(pid: string): OrderedScene[] {
  const parts = useParts(pid);
  const chapters = useChapters(pid);
  const scenes = useScenes(pid);
  return sortManuscript(parts, chapters, scenes).flatMap((x, i) => x.scenes.map((s) => ({ ...s, chapter: x.chapter, chapterNum: i + 1 })));
}

/** Nombres para los recuentos: escenas («Cap. 3 · Título») y capítulos distintos en que aparecen. */
export function sceneItems(sc: OrderedScene[]) {
  const chapters = [...new Map(sc.map((s) => [s.chapter.id, s])).values()];
  return {
    scenes: sc.map((s) => `Cap. ${s.chapterNum} · ${s.title || 'Sin título'}`),
    chapters: chapters.map((s) => `${s.chapterNum}. ${s.chapter.title || 'Sin título'}`),
  };
}

export interface EntityCardProps {
  to: string;
  kicker: string;
  image?: ImageItem;
  /** Lo que se ve en el círculo si no hay imagen. */
  icon: ReactNode;
  iconColor?: string;
  stats: ReactNode;
  status?: SceneStatus;
  title: string;
  subtitle?: string;
  summary?: string;
  chips?: { label: string; color?: string; title?: string }[];
  drag?: object;
}

/** Tarjeta de personaje, lugar u objeto con el mismo aspecto que las de capítulo. */
export default function EntityCard({ to, kicker, image, icon, iconColor, stats, status, title, subtitle, summary, chips = [], drag }: EntityCardProps) {
  const text = summary ? stripHtml(summary).trim() : '';
  return (
    <div className="ch-card" {...drag}>
      <Link to={to} className="ch-card-link">
        <div className="ch-card-top">
          {image ? <img className="ch-card-ico" src={image.data} alt="" />
            : <span className="ch-card-ico" style={iconColor ? { background: iconColor, color: '#fff', fontWeight: 700 } : undefined}>{icon}</span>}
          <div className="grow">
            <div className="ch-card-num">{kicker}</div>
            <div className="ch-card-stats" onClick={(e) => e.preventDefault()}>{stats}</div>
          </div>
          <i className="dot" title={status ? 'Ficha: ' + STATUS[status].name : 'Ficha sin estado'} style={{ background: status ? STATUS[status].color : 'var(--border)' }} />
        </div>
        <div>
          <div className="ch-card-title">{title || 'Sin nombre'}</div>
          {subtitle && <div className="small muted clamp1">{subtitle}</div>}
        </div>
        {text && <div className="small muted clamp2">{text}</div>}
        {chips.length > 0 && (
          <div className="ch-card-groups">
            {chips.map((c) => <span key={c.label} className="ch-group" title={c.title ?? c.label}>{c.color && <i className="dot" style={{ background: c.color }} />}{c.label}</span>)}
          </div>
        )}
      </Link>
    </div>
  );
}
