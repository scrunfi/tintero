import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { SettingsProvider } from './settings';
import './fonts';
import './styles.css';
import { startSync } from './lib/sync';
import { fixMarkdownScenes } from './lib/markdown';

fixMarkdownScenes().catch(() => {});
startSync();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <SettingsProvider>
      <App />
    </SettingsProvider>
  </React.StrictMode>,
);
