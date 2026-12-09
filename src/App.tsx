import { useEffect } from 'react';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import Home from './pages/Home';
import ProjectLayout from './pages/ProjectLayout';
import Dashboard from './pages/Dashboard';
import Architecture from './pages/Architecture';
import Characters from './pages/Characters';
import CharacterDetail from './pages/CharacterDetail';
import Elements from './pages/Elements';
import ElementDetail from './pages/ElementDetail';
import Relations from './pages/Relations';
import Chapters from './pages/Chapters';
import ChapterDetail from './pages/ChapterDetail';
import SceneEditor from './pages/SceneEditor';
import Manuscript from './pages/Manuscript';
import Timeline from './pages/Timeline';
import Analysis from './pages/Analysis';
import Goals from './pages/Goals';
import Research from './pages/Research';
import Search from './pages/Search';
import ExportPage from './pages/Export';
import ProjectSettings from './pages/ProjectSettings';
import Trash from './pages/Trash';
import Versions, { VersionCompare } from './pages/Versions';
import { purgeOld } from './lib/trash';
import { runAutoBackup } from './lib/backup';
import { useSettings } from './settings';
import { PasswordRecovery } from './components/Account';
import UpdatePrompt from './components/UpdatePrompt';

export default function App() {
  const { s } = useSettings();
  useEffect(() => { purgeOld().catch(() => {}); }, []);
  useEffect(() => {
    if (!s.autoBackupMinutes) return;
    const t = setInterval(() => runAutoBackup(false), s.autoBackupMinutes * 60000);
    return () => clearInterval(t);
  }, [s.autoBackupMinutes]);

  return (
    <HashRouter>
      <PasswordRecovery />
      <UpdatePrompt />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/p/:pid" element={<ProjectLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="arquitectura" element={<Architecture />} />
          <Route path="personajes" element={<Characters />} />
          <Route path="personajes/:cid" element={<CharacterDetail />} />
          <Route path="lugares" element={<Elements kind="places" />} />
          <Route path="lugares/:eid" element={<ElementDetail kind="places" />} />
          <Route path="objetos" element={<Elements kind="things" />} />
          <Route path="objetos/:eid" element={<ElementDetail kind="things" />} />
          <Route path="galeria" element={<Elements kind="gallery" />} />
          <Route path="galeria/:eid" element={<ElementDetail kind="gallery" />} />
          <Route path="relaciones" element={<Relations />} />
          <Route path="capitulos" element={<Chapters />} />
          <Route path="capitulos/:chid" element={<ChapterDetail />} />
          <Route path="escena/:sid" element={<SceneEditor />} />
          <Route path="manuscrito" element={<Manuscript />} />
          <Route path="linea-temporal" element={<Timeline />} />
          <Route path="analisis" element={<Analysis />} />
          <Route path="objetivos" element={<Goals />} />
          <Route path="investigacion" element={<Research />} />
          <Route path="buscar" element={<Search />} />
          <Route path="exportar" element={<ExportPage />} />
          <Route path="ajustes" element={<ProjectSettings />} />
          <Route path="papelera" element={<Trash />} />
          <Route path="versiones" element={<Versions />} />
          <Route path="versiones/:vid" element={<VersionCompare />} />
        </Route>
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </HashRouter>
  );
}
