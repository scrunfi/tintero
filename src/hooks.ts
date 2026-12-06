import { useLiveQuery } from 'dexie-react-hooks';
import { useParams } from 'react-router-dom';
import { db } from './db';

export const usePid = () => useParams().pid!;

export function useProject(pid: string) {
  return useLiveQuery(() => db.projects.get(pid), [pid]);
}

const byOrder = <T extends { order: number }>(a: T[]) => a.sort((x, y) => x.order - y.order);

export const useChapters = (pid: string) => useLiveQuery(() => db.chapters.where('projectId').equals(pid).toArray().then(byOrder), [pid]) ?? [];
export const useParts = (pid: string) => useLiveQuery(() => db.parts.where('projectId').equals(pid).toArray().then(byOrder), [pid]) ?? [];
export const useScenes = (pid: string) => useLiveQuery(() => db.scenes.where('projectId').equals(pid).toArray().then(byOrder), [pid]) ?? [];
export const useCharacters = (pid: string) => useLiveQuery(() => db.characters.where('projectId').equals(pid).toArray().then(byOrder), [pid]) ?? [];
export const usePlaces = (pid: string) => useLiveQuery(() => db.places.where('projectId').equals(pid).toArray().then(byOrder), [pid]) ?? [];
export const useGallery = (pid: string) => useLiveQuery(() => db.gallery.where('projectId').equals(pid).toArray().then(byOrder), [pid]) ?? [];
export const useThings = (pid: string) => useLiveQuery(() => db.things.where('projectId').equals(pid).toArray().then(byOrder), [pid]) ?? [];
export const useStrands = (pid: string) => useLiveQuery(() => db.strands.where('projectId').equals(pid).toArray().then(byOrder), [pid]) ?? [];
export const useStats = (pid: string) => useLiveQuery(() => db.stats.where('projectId').equals(pid).toArray(), [pid]) ?? [];
