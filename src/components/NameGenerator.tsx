import { useState } from 'react';
import { generateName, type NameStyle } from '../lib/names';
import { Modal } from './ui';

export default function NameGenerator({ onClose }: { onClose: () => void }) {
  const [style, setStyle] = useState<NameStyle>('mixto');
  const [two, setTwo] = useState(true);
  const gen = () => Array.from({ length: 12 }, () => generateName(style, two));
  const [list, setList] = useState(gen);
  const [copied, setCopied] = useState('');
  return (
    <Modal title="Generador de nombres" onClose={onClose}>
      <div className="row wrap">
        <select value={style} onChange={(e) => setStyle(e.target.value as NameStyle)}>
          <option value="mixto">Mixto</option><option value="femenino">Femeninos</option><option value="masculino">Masculinos</option><option value="fantasia">Fantasía</option>
        </select>
        {style !== 'fantasia' && <label className="check"><input type="checkbox" checked={two} onChange={(e) => setTwo(e.target.checked)} /> Dos apellidos</label>}
        <button className="btn primary" onClick={() => setList(gen())}>Generar</button>
      </div>
      <ul className="name-list">
        {list.map((n, i) => (
          <li key={i}><button className="link" title="Copiar" onClick={() => { navigator.clipboard?.writeText(n); setCopied(n); }}>{n}</button>{copied === n && <span className="small muted"> copiado</span>}</li>
        ))}
      </ul>
    </Modal>
  );
}
