import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { EDITOR_FONTS, useSettings, type AppSettings } from '../settings';
import { chooseAutoBackupFile, clearAutoBackup, exportAllFile, fsSupported, runAutoBackup } from '../lib/backup';
import { fmtDate } from '../lib/util';
import { Modal } from './ui';
import { previewVoice, spanishVoices, stopReading, ttsSupported, useVoices } from '../lib/tts';

const THEMES: { id: AppSettings['theme']; name: string }[] = [
  { id: 'claro', name: 'Claro' }, { id: 'sepia', name: 'Sepia' }, { id: 'oscuro', name: 'Oscuro' }, { id: 'noche', name: 'Noche (alto contraste)' },
  { id: 'oceano', name: 'Océano' }, { id: 'grafito', name: 'Grafito' }, { id: 'frambuesa', name: 'Frambuesa' },
];

export default function AppSettingsModal({ onClose }: { onClose: () => void }) {
  const { s, set } = useSettings();
  const handle = useLiveQuery(() => db.kv.get('autoBackupHandle'));
  const last = useLiveQuery(() => db.kv.get('autoBackupLast'));
  return (
    <Modal title="Preferencias de Tintero" onClose={onClose} wide>
      <div className="grid2">
        <section>
          <h4>Apariencia</h4>
          <div className="seg">
            {THEMES.map((t) => <button key={t.id} className={s.theme === t.id ? 'on' : ''} onClick={() => set({ theme: t.id })}>{t.name}</button>)}
          </div>
          <h4>Editor</h4>
          <label className="field"><span>Tipografía</span>
            <select value={s.editorFont} onChange={(e) => set({ editorFont: e.target.value })}>{EDITOR_FONTS.map((f) => <option key={f}>{f}</option>)}</select>
          </label>
          <label className="field"><span>Tamaño de letra: {s.fontSize}px</span><input type="range" min={13} max={28} value={s.fontSize} onChange={(e) => set({ fontSize: +e.target.value })} /></label>
          <label className="field"><span>Interlineado: {s.lineHeight}</span><input type="range" min={1.2} max={2.4} step={0.1} value={s.lineHeight} onChange={(e) => set({ lineHeight: +e.target.value })} /></label>
          <label className="field"><span>Ancho de la página: {s.pageWidth}px</span><input type="range" min={480} max={1600} step={20} disabled={s.fullWidth} value={s.pageWidth} onChange={(e) => set({ pageWidth: +e.target.value })} /></label>
          <label className="check"><input type="checkbox" checked={s.fullWidth} onChange={(e) => set({ fullWidth: e.target.checked })} /> Usar todo el ancho de la ventana</label>
          <label className="check"><input type="checkbox" checked={s.focusFullscreen} onChange={(e) => set({ focusFullscreen: e.target.checked })} /> El modo concentración activa la pantalla completa</label>
          <label className="check"><input type="checkbox" checked={s.indent} onChange={(e) => set({ indent: e.target.checked })} /> Sangría en la primera línea de los párrafos</label>
          <label className="check"><input type="checkbox" checked={s.spellcheck} onChange={(e) => set({ spellcheck: e.target.checked })} /> Corrector ortográfico del navegador</label>
          <label className="check"><input type="checkbox" checked={s.typewriter} onChange={(e) => set({ typewriter: e.target.checked })} /> Modo máquina de escribir (línea actual centrada)</label>
          <label className="check"><input type="checkbox" checked={s.paragraphFocus} onChange={(e) => set({ paragraphFocus: e.target.checked })} /> Resaltar solo el párrafo actual</label>
        </section>
        <section>
          {ttsSupported() && <VoiceSettings />}
          <h4>Instantáneas automáticas</h4>
          <label className="field"><span>Crear una instantánea de la escena cada</span>
            <select value={s.autoSnapshotMinutes} onChange={(e) => set({ autoSnapshotMinutes: +e.target.value })}>
              <option value={0}>Nunca (solo manuales)</option><option value={10}>10 minutos de escritura</option><option value={30}>30 minutos</option><option value={60}>1 hora</option>
            </select>
          </label>
          <h4>Copias de seguridad</h4>
          <p className="muted small">Tus proyectos se guardan en este navegador. Haz copias con frecuencia o activa la copia automática a un archivo de tu ordenador.</p>
          <button className="btn" onClick={exportAllFile}>⬇ Descargar copia completa ahora</button>
          {fsSupported() ? (
            <div style={{ marginTop: 12 }}>
              {handle ? (
                <>
                  <p className="small">Copia automática activa{last?.value ? `, última: ${fmtDate(last.value as number)}` : ''}.</p>
                  <label className="field"><span>Frecuencia</span>
                    <select value={s.autoBackupMinutes} onChange={(e) => set({ autoBackupMinutes: +e.target.value })}>
                      <option value={5}>Cada 5 minutos</option><option value={10}>Cada 10 minutos</option><option value={30}>Cada 30 minutos</option><option value={0}>Pausada</option>
                    </select>
                  </label>
                  <div className="row">
                    <button className="btn" onClick={() => runAutoBackup(true).then((ok) => alert(ok ? 'Copia guardada.' : 'No se pudo guardar la copia (permiso denegado).'))}>Guardar ahora</button>
                    <button className="btn" onClick={clearAutoBackup}>Desactivar</button>
                  </div>
                </>
              ) : (
                <button className="btn primary" onClick={() => chooseAutoBackupFile().catch(() => {})}>Activar copia automática a archivo…</button>
              )}
            </div>
          ) : (
            <p className="muted small">La copia automática a archivo requiere Chrome o Edge en ordenador.</p>
          )}
        </section>
      </div>
    </Modal>
  );
}

function VoiceSettings() {
  const { s, set } = useSettings();
  const voices = useVoices();
  const es = spanishVoices(voices);
  const others = voices.filter((v) => !es.includes(v));
  return (
    <>
      <h4>Leer en voz alta</h4>
      <label className="field"><span>Voz</span>
        <select value={s.ttsVoice} onChange={(e) => set({ ttsVoice: e.target.value })}>
          <option value="">Automática (la mejor voz en español)</option>
          {es.length > 0 && <optgroup label="Español">{es.map((v) => <option key={v.name} value={v.name}>{v.name} ({v.lang})</option>)}</optgroup>}
          {others.length > 0 && <optgroup label="Otros idiomas">{others.map((v) => <option key={v.name} value={v.name}>{v.name} ({v.lang})</option>)}</optgroup>}
        </select>
      </label>
      {voices.length > 0 && es.length === 0 && <p className="small muted">Tu sistema no tiene voces en español. En Windows puedes añadirlas en Configuración → Hora e idioma → Voz.</p>}
      <label className="field"><span>Velocidad: {s.ttsRate.toFixed(1)}×</span><input type="range" min={0.6} max={1.8} step={0.1} value={s.ttsRate} onChange={(e) => set({ ttsRate: +e.target.value })} /></label>
      <div className="row tight">
        <button className="btn small" onClick={() => previewVoice(s.ttsVoice, s.ttsRate)}>▶ Probar</button>
        <button className="btn small" onClick={stopReading}>■ Parar</button>
      </div>
    </>
  );
}
