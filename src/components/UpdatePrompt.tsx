import { useEffect, useState, useSyncExternalStore } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

const HOUR = 60 * 60 * 1000;

/** Avisa cuando la app ya funciona sin conexión y cuando hay una versión nueva publicada. */
export default function UpdatePrompt() {
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, r) {
      if (!r) return;
      setInterval(() => { if (navigator.onLine) r.update().catch(() => {}); }, HOUR);
    },
  });

  useEffect(() => {
    if (!offlineReady) return;
    const t = setTimeout(() => setOfflineReady(false), 6000);
    return () => clearTimeout(t);
  }, [offlineReady, setOfflineReady]);

  if (needRefresh) {
    return (
      <div className="pwa-toast" role="status">
        <span>Hay una versión nueva de Tintero.</span>
        <button className="btn primary small" onClick={() => updateServiceWorker(true)}>Actualizar</button>
        <button className="btn small" onClick={() => setNeedRefresh(false)}>Más tarde</button>
      </div>
    );
  }
  if (offlineReady) {
    return (
      <div className="pwa-toast" role="status">
        <span>✓ Tintero ya funciona sin conexión.</span>
        <button className="btn small" onClick={() => setOfflineReady(false)}>Cerrar</button>
      </div>
    );
  }
  return null;
}

/* ------------------------------ Instalar como app ------------------------------ */

let deferred: any = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; emit(); });
  window.addEventListener('appinstalled', () => { deferred = null; emit(); });
}

/** Botón «Instalar Tintero en este equipo»; solo aparece si el navegador lo permite. */
export function InstallButton() {
  const available = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => !!deferred);
  const [busy, setBusy] = useState(false);
  const standalone = typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches;
  if (standalone) return <p className="small muted">Estás usando Tintero instalado como app. Funciona sin conexión.</p>;
  if (!available) return null;
  return (
    <button className="btn" disabled={busy} onClick={async () => {
      setBusy(true);
      try { await deferred.prompt(); await deferred.userChoice; } catch { /* cancelado */ }
      deferred = null; emit(); setBusy(false);
    }}>⬇ Instalar Tintero en este equipo</button>
  );
}
