import { useState } from 'react';
import { resetPassword, setNewPassword, signIn, signOut, signUp, syncNow, useSync } from '../lib/sync';
import { fmtDate } from '../lib/util';
import { Modal } from './ui';
import { InstallButton } from './UpdatePrompt';

export function SyncBadge({ onClick, compact }: { onClick: () => void; compact?: boolean }) {
  const s = useSync();
  const map = {
    off: { ico: '☁', txt: 'Sin sincronizar', cls: 'muted' },
    syncing: { ico: '⟳', txt: 'Sincronizando…', cls: 'spin' },
    ok: { ico: '✓', txt: s.pending ? `${s.pending} cambios por subir` : 'Sincronizado', cls: 'ok' },
    offline: { ico: '⚠', txt: s.pending ? `Sin conexión · ${s.pending} por subir` : 'Sin conexión', cls: 'warn' },
    error: { ico: '⚠', txt: 'Error de sincronización', cls: 'warn' },
  }[s.status];
  return (
    <button className={'sync-badge ' + map.cls} onClick={onClick} title={s.message || map.txt}>
      <span className="sync-ico">{map.ico}</span>{!compact && <span>{map.txt}</span>}
    </button>
  );
}

export default function AccountModal({ onClose }: { onClose: () => void }) {
  const s = useSync();
  const [mode, setMode] = useState<'in' | 'up' | 'reset'>('in');
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setErr(''); setMsg('');
    try { await fn(); } catch (e: any) { setErr(e.message); }
    setBusy(false);
  };

  if (s.session) {
    return (
      <Modal title="Cuenta y sincronización" onClose={onClose}>
        <p>Has iniciado sesión como <strong>{s.session.user.email}</strong>.</p>
        <p className="small muted">Tus proyectos se guardan en este dispositivo y se sincronizan con la nube automáticamente: al abrir la app, cada 20 segundos mientras escribes y al volver a la pestaña. Así puedes seguir escribiendo en otro ordenador, tablet o móvil con la misma cuenta.</p>
        <div className="card">
          <div>Estado: <strong>{{ off: 'desactivada', syncing: 'sincronizando…', ok: 'al día', offline: 'sin conexión', error: 'con errores' }[s.status]}</strong></div>
          {s.lastSync && <div className="small muted">Última sincronización: {fmtDate(s.lastSync)}</div>}
          {s.pending > 0 && <div className="small muted">{s.pending} cambios pendientes de subir</div>}
          {s.message && <div className="small danger">{s.message}</div>}
        </div>
        {s.status === 'offline' && <p className="small muted">Sin conexión puedes seguir escribiendo con normalidad: todo se guarda en este dispositivo y se subirá solo en cuanto vuelva internet.</p>}
        <p className="small muted">Si editas la misma escena en dos dispositivos sin conexión a la vez, se conserva la última versión que llegue a la nube. Usa las instantáneas antes de cambios grandes.</p>
        <div className="row wrap">
          <button className="btn primary" disabled={s.status === 'syncing'} onClick={() => syncNow()}>⟳ Sincronizar ahora</button>
          <InstallButton />
          <span className="grow" />
          <button className="btn" onClick={() => run(async () => {
            const wipe = confirm('¿Borrar también los proyectos guardados en ESTE dispositivo?\n\nAceptar: se borran de este dispositivo (siguen en la nube).\nCancelar: se quedan aquí, pero dejarán de sincronizarse.');
            await signOut(wipe);
            onClose();
          })}>Cerrar sesión</button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title={mode === 'up' ? 'Crear cuenta' : mode === 'reset' ? 'Recuperar contraseña' : 'Iniciar sesión'} onClose={onClose}>
      <p className="small muted">Inicia sesión para guardar tus proyectos en la nube y escribir desde cualquier dispositivo. Los proyectos que ya tengas en este navegador se subirán a tu cuenta.</p>
      <form onSubmit={(e) => {
        e.preventDefault();
        if (mode === 'in') run(async () => { await signIn(email, pass); onClose(); });
        else if (mode === 'up') run(async () => {
          const logged = await signUp(email, pass);
          if (logged) onClose(); else setMsg('Te hemos enviado un correo de confirmación. Pulsa el enlace y luego vuelve aquí para iniciar sesión.');
        });
        else run(async () => { await resetPassword(email); setMsg('Si existe una cuenta con ese correo, recibirás un enlace para crear una contraseña nueva.'); });
      }}>
        <label className="field"><span>Correo electrónico</span><input type="email" required autoFocus autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        {mode !== 'reset' && <label className="field"><span>Contraseña{mode === 'up' ? ' (mínimo 6 caracteres)' : ''}</span><input type="password" required minLength={6} autoComplete={mode === 'up' ? 'new-password' : 'current-password'} value={pass} onChange={(e) => setPass(e.target.value)} /></label>}
        {err && <p className="danger small">{err}</p>}
        {msg && <p className="small ok-text">{msg}</p>}
        <button className="btn primary" type="submit" disabled={busy}>{busy ? 'Un momento…' : mode === 'up' ? 'Crear cuenta' : mode === 'reset' ? 'Enviar enlace' : 'Entrar'}</button>
      </form>
      <div className="row wrap" style={{ marginTop: 14 }}>
        {mode !== 'in' && <button className="link small" onClick={() => setMode('in')}>Ya tengo cuenta</button>}
        {mode !== 'reset' && <button className="link small" onClick={() => setMode('reset')}>He olvidado la contraseña</button>}
      </div>
    </Modal>
  );
}

export function PasswordRecovery() {
  const s = useSync();
  const [p, setP] = useState('');
  const [err, setErr] = useState('');
  if (!s.recovery) return null;
  return (
    <Modal title="Nueva contraseña" onClose={() => {}}>
      <form onSubmit={async (e) => { e.preventDefault(); try { await setNewPassword(p); alert('Contraseña actualizada.'); } catch (x: any) { setErr(x.message); } }}>
        <label className="field"><span>Escribe tu nueva contraseña</span><input type="password" minLength={6} required autoFocus value={p} onChange={(e) => setP(e.target.value)} /></label>
        {err && <p className="danger small">{err}</p>}
        <button className="btn primary" type="submit">Guardar contraseña</button>
      </form>
    </Modal>
  );
}
