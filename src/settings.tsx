import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export interface AppSettings {
  theme: 'claro' | 'sepia' | 'oscuro' | 'noche';
  editorFont: string;
  fontSize: number;
  lineHeight: number;
  pageWidth: number;
  fullWidth: boolean;
  focusFullscreen: boolean;
  typewriter: boolean;
  spellcheck: boolean;
  paragraphFocus: boolean;
  indent: boolean;
  autoSnapshotMinutes: number;
  autoBackupMinutes: number;
  focusBackground: string;
  sound: boolean;
}

const DEFAULTS: AppSettings = {
  theme: 'claro', editorFont: 'Literata', fontSize: 18, lineHeight: 1.7, pageWidth: 760, fullWidth: false, focusFullscreen: false,
  typewriter: false, spellcheck: true, paragraphFocus: false, indent: true,
  autoSnapshotMinutes: 0, autoBackupMinutes: 10, focusBackground: '', sound: false,
};

const KEY = 'tintero.settings';

function load(): AppSettings {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return DEFAULTS; }
}

const Ctx = createContext<{ s: AppSettings; set: (p: Partial<AppSettings>) => void }>({ s: DEFAULTS, set: () => {} });

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [s, setS] = useState<AppSettings>(load);
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
    document.documentElement.dataset.theme = s.theme;
  }, [s]);
  return <Ctx.Provider value={{ s, set: (p) => setS((o) => ({ ...o, ...p })) }}>{children}</Ctx.Provider>;
}

export const useSettings = () => useContext(Ctx);

export const EDITOR_FONTS = ['Literata', 'EB Garamond', 'Georgia', 'Courier Prime', 'Inter', 'Times New Roman', 'Arial'];
