import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useChapters, useParts, usePid, useProject, useScenes } from '../hooks';
import { saveSceneContent, sortManuscript } from '../lib/data';
import { fmtNum } from '../lib/util';
import RichEditor from '../components/RichEditor';
import { useSettings } from '../settings';

/** Vista continua del manuscrito (equivalente a «Scrivenings» de Scrivener). */
export default function Manuscript() {
  const pid = usePid();
  const p = useProject(pid);
  const chapters = useChapters(pid);
  const parts = useParts(pid);
  const scenes = useScenes(pid);
  const [params, setParams] = useSearchParams();
  const only = params.get('cap');
  const [editable, setEditable] = useState(false);
  const { s: st } = useSettings();
  if (!p) return null;
  const ms = sortManuscript(parts, chapters, scenes).filter((x) => !only || x.chapter.id === only);
  const partName = new Map(parts.map((x) => [x.id, x.title]));
  const total = ms.reduce((a, x) => a + x.scenes.reduce((b, s) => b + s.words, 0), 0);
  const style = { '--ed-font': `'${st.editorFont}', Georgia, serif`, '--ed-size': (st.fontSize * (st.editorZoom || 100)) / 100 + 'px', '--ed-lh': st.lineHeight, '--ed-width': st.fullWidth ? '100%' : st.pageWidth + 'px' } as React.CSSProperties;
  let lastPart: string | null = null;

  return (
    <div className="page full">
      <div className="page-bar">
        <h1 className="grow">{only ? ms[0]?.chapter.title : 'Manuscrito completo'}</h1>
        <span className="muted small">{fmtNum(total)} palabras</span>
        <select value={only ?? ''} onChange={(e) => setParams(e.target.value ? { cap: e.target.value } : {})}>
          <option value="">Todo el manuscrito</option>
          {sortManuscript(parts, chapters, scenes).map((x) => <option key={x.chapter.id} value={x.chapter.id}>{x.chapter.title}</option>)}
        </select>
        <div className="seg">
          <button className={!editable ? 'on' : ''} onClick={() => setEditable(false)}>Lectura</button>
          <button className={editable ? 'on' : ''} onClick={() => setEditable(true)}>Edición</button>
        </div>
      </div>
      <div className="scroll-y editor-scroll" style={style}>
        <div className={'manuscript-flow' + (st.indent ? ' indent' : '')}>
          {ms.map(({ chapter, scenes: sc }) => {
            const showPart = chapter.partId && chapter.partId !== lastPart;
            lastPart = chapter.partId;
            return (
              <section key={chapter.id}>
                {showPart && <h1 className="ms-part">{partName.get(chapter.partId!)}</h1>}
                <h2 className="ms-chapter"><Link to={`/p/${pid}/capitulos/${chapter.id}`}>{chapter.title}</Link></h2>
                {sc.map((s, i) => (
                  <div key={s.id} className="ms-scene">
                    {i > 0 && <p className="ms-sep">{p.compile?.sceneSeparator || '* * *'}</p>}
                    <div className="ms-scene-tag"><Link to={`/p/${pid}/escena/${s.id}`}>{s.title}</Link> · {fmtNum(s.words)} pal.</div>
                    {editable ? (
                      <RichEditor value={s.content} toolbar="none" className="manuscript bare" spellcheck={st.spellcheck} onSave={(html) => saveSceneContent(s, html)} />
                    ) : (
                      <div className="rich manuscript bare"><div className="prose" dangerouslySetInnerHTML={{ __html: s.content || '<p class="muted"><em>(escena vacía)</em></p>' }} /></div>
                    )}
                  </div>
                ))}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
