import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { useCharacters, usePlaces, useProject, useScenes, useThings } from '../hooks';
import { CHARACTER_SECTIONS } from '../lib/constants';
import { escapeHtml, stripHtml } from '../lib/util';

/** Panel de referencia de solo lectura (vista dividida al estilo Scrivener). */
export default function RefViewer({ pid, exclude }: { pid: string; exclude?: string }) {
  const p = useProject(pid);
  const chars = useCharacters(pid);
  const places = usePlaces(pid);
  const things = useThings(pid);
  const scenes = useScenes(pid);
  const research = useLiveQuery(() => db.research.where('projectId').equals(pid).filter((r) => r.type !== 'folder').toArray(), [pid]) ?? [];
  const [sel, setSel] = useState(() => { try { return localStorage.getItem('tintero.ref.' + pid) || ''; } catch { return ''; } });
  const choose = (v: string) => { setSel(v); try { localStorage.setItem('tintero.ref.' + pid, v); } catch { /* */ } };
  if (!p) return null;

  const [kind, id] = sel.split(':');
  let title = '';
  let html = '';
  let img = '';
  if (kind === 'arch') {
    title = { premise: 'Premisa', fabula: 'Fábula', setting: 'Ambientación', worldRules: 'Reglas del mundo', notes: 'Notas generales' }[id] || '';
    html = (p as any)[id] || '';
  } else if (kind === 'c') {
    const c = chars.find((x) => x.id === id);
    if (c) {
      title = c.name;
      img = c.images[0]?.data || '';
      html = `${c.role ? `<p><em>${escapeHtml(c.role)}</em></p>` : ''}${c.summary ? `<p>${escapeHtml(c.summary)}</p>` : ''}${c.description || ''}`;
      const secs = [...CHARACTER_SECTIONS, ...(p.extraSections || [])];
      for (const s of secs) {
        const d = c.sections[s.key];
        if (!d) continue;
        if (d.mode === 'free') { if (stripHtml(d.free)) html += `<h4>${s.title}</h4>${d.free}`; continue; }
        const qs = p.customQuestions?.[s.key] ?? s.questions;
        const a = qs.map((q, i) => (d.answers[i]?.trim() ? `<p><strong>${escapeHtml(q)}</strong><br>${escapeHtml(d.answers[i]).replace(/\n/g, '<br>')}</p>` : '')).join('');
        if (a) html += `<h4>${s.title}</h4>${a}`;
      }
    }
  } else if (kind === 'l' || kind === 'o') {
    const x: any = (kind === 'l' ? places : things).find((y) => y.id === id);
    if (x) { title = x.name; img = x.images[0]?.data || ''; html = (kind === 'l' ? `<p><em>${escapeHtml([x.city, x.region, x.nation].filter(Boolean).join(', '))}</em></p>` : '') + x.description; }
  } else if (kind === 's') {
    const s = scenes.find((x) => x.id === id);
    if (s) { title = s.title; html = s.content; }
  } else if (kind === 'r') {
    const r = research.find((x) => x.id === id);
    if (r) {
      title = r.title;
      if (r.type === 'image') img = r.data;
      html = r.type === 'link' ? `<p><a href="${escapeHtml(r.url)}" target="_blank" rel="noreferrer">${escapeHtml(r.url)}</a></p>${r.content}` : r.content;
      if (r.type === 'file' && r.mime === 'application/pdf') html += `<iframe src="${r.data}" style="width:100%;height:60vh;border:0"></iframe>`;
    }
  }

  return (
    <div className="ref-viewer">
      <select value={sel} onChange={(e) => choose(e.target.value)}>
        <option value="">Elige un documento de referencia…</option>
        <optgroup label="Arquitectura">
          <option value="arch:premise">Premisa</option><option value="arch:fabula">Fábula</option><option value="arch:setting">Ambientación</option><option value="arch:worldRules">Reglas del mundo</option><option value="arch:notes">Notas generales</option>
        </optgroup>
        {chars.length > 0 && <optgroup label="Personajes">{chars.map((c) => <option key={c.id} value={'c:' + c.id}>{c.name}</option>)}</optgroup>}
        {places.length > 0 && <optgroup label="Lugares">{places.map((c) => <option key={c.id} value={'l:' + c.id}>{c.name}</option>)}</optgroup>}
        {things.length > 0 && <optgroup label="Objetos">{things.map((c) => <option key={c.id} value={'o:' + c.id}>{c.name}</option>)}</optgroup>}
        {research.length > 0 && <optgroup label="Investigación">{research.map((c) => <option key={c.id} value={'r:' + c.id}>{c.title}</option>)}</optgroup>}
        <optgroup label="Escenas">{scenes.filter((s) => s.id !== exclude).map((c) => <option key={c.id} value={'s:' + c.id}>{c.title}</option>)}</optgroup>
      </select>
      {title && <h3>{title}</h3>}
      {img && <img src={img} alt="" className="ref-img" />}
      <div className="ref-body prose" dangerouslySetInnerHTML={{ __html: html || (sel ? '<p class="muted">(vacío)</p>' : '') }} />
    </div>
  );
}
