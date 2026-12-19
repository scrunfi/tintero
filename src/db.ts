import Dexie, { type Table } from 'dexie';

export interface Label { id: string; name: string; color: string }

export interface CompileSettings {
  chapterTitles: boolean;
  chapterNumbering: 'none' | 'arabic' | 'roman' | 'words';
  chapterPrefix: string;
  sceneTitles: boolean;
  sceneSeparator: string;
  includeParts: boolean;
  font: string;
  fontSize: number;
  lineHeight: number;
  titlePage: boolean;
  onlyIncluded: boolean;
}

/** Páginas alrededor de la novela, compartidas por todas las exportaciones. */
export interface BookMatter {
  otherBooks?: string;
  dedication?: string;
  epigraph?: string;
  authorNote?: string;
  /** Título de la nota (por defecto «Nota del autor»). */
  authorNoteTitle?: string;
  acknowledgments?: string;
  aboutAuthor?: string;
  /** Título de la biografía (por defecto «Sobre el autor»). */
  aboutAuthorTitle?: string;
  /** Dónde van «Otros libros», «Nota del autor» y «Agradecimientos». */
  otherBooksAtEnd?: boolean;
  authorNoteAtEnd?: boolean;
  acknowledgmentsAtEnd?: boolean;
}

export interface Project {
  id: string;
  title: string;
  subtitle: string;
  author: string;
  language: string;
  genre: string;
  createdAt: number;
  updatedAt: number;
  premise: string;
  fabula: string;
  setting: string;
  /** Reglas del mundo: cómo funciona el universo de la historia (magia, tecnología, leyes, límites). */
  worldRules?: string;
  notes: string;
  wordGoal: number;
  dailyGoal: number;
  deadline: string;
  labels: Label[];
  customQuestions: Record<string, string[]>;
  extraSections: { key: string; title: string; questions: string[] }[];
  relationLayout: Record<string, { x: number; y: number }>;
  compile: CompileSettings;
  cover?: string;
  /** Comillas tipográficas automáticas al escribir (« » y ’). Ausente en proyectos antiguos: desactivadas. */
  smartQuotes?: boolean;
  /** Páginas de cortesía del libro exportado (HTML). */
  matter?: BookMatter;
  /** Si es true, el panel de bienvenida del proyecto ya se cerró. */
  welcomeDone?: boolean;
  /** Si está en la papelera: cuándo se borró. */
  deletedAt?: number;
}

export interface Strand { id: string; projectId: string; name: string; description: string; color: string; order: number }

export interface SectionData { mode: 'interview' | 'free'; answers: Record<string, string>; free: string }

export interface ImageItem { id: string; name: string; data: string; caption: string }

/** Etapa en la vida de un personaje (de joven, de anciano…) con su propio aspecto y carácter. */
export interface CharacterStage {
  id: string;
  name: string;
  /** Cuándo se ve así: «Capítulos 20–30», «1990», «tras la guerra»… */
  when: string;
  /** Qué ha cambiado, en una frase. */
  summary: string;
  sections: Record<string, SectionData>;
  description: string;
  images: ImageItem[];
}

export interface Character {
  id: string;
  projectId: string;
  kind: 'main' | 'secondary';
  name: string;
  aka: string;
  role: string;
  group: string;
  color: string;
  summary: string;
  description: string;
  sections: Record<string, SectionData>;
  /** Estado de la ficha (como en bibisco): por hacer, en progreso, terminada. */
  status?: SceneStatus;
  images: ImageItem[];
  /** Etapas posteriores; la ficha principal es la primera etapa. */
  stages?: CharacterStage[];
  /** Nombre de la primera etapa (la ficha principal) cuando hay más. */
  baseStageName?: string;
  order: number;
  createdAt: number;
}

export interface Place {
  id: string; projectId: string; name: string; nation: string; region: string; city: string;
  group: string; description: string; images: ImageItem[]; order: number; createdAt: number; status?: SceneStatus;
}

export interface Thing {
  id: string; projectId: string; name: string; group: string; description: string;
  images: ImageItem[]; order: number; createdAt: number; status?: SceneStatus;
}

/** Ficha de la galería: imágenes que no son de un personaje, lugar u objeto (mapas, ambientación, inspiración…). */
export interface GalleryItem {
  id: string; projectId: string; name: string; group: string; description: string;
  images: ImageItem[]; order: number; createdAt: number; status?: SceneStatus;
}

export interface Relation {
  id: string; projectId: string; source: string; target: string; label: string; color: string;
  style: 'solid' | 'dashed'; directed: boolean;
}

export interface Part { id: string; projectId: string; title: string; order: number }

export interface Chapter {
  id: string; projectId: string; partId: string | null; title: string; reason: string; notes: string;
  /** Qué cambia entre el inicio y el final del capítulo. */
  change?: string;
  order: number; createdAt: number;
}

export type SceneStatus = 'todo' | 'progress' | 'done';

export interface Scene {
  id: string;
  projectId: string;
  chapterId: string;
  title: string;
  order: number;
  status: SceneStatus;
  labelId: string;
  synopsis: string;
  content: string;
  notes: string;
  povId: string;
  povMode: '' | 'first' | 'second' | 'third' | 'omniscient';
  characterIds: string[];
  locationIds: string[];
  objectIds: string[];
  strandIds: string[];
  time: string;
  timeEnd: string;
  keywords: string[];
  wordTarget: number;
  words: number;
  /** Tensión dramática de 1 a 10 (0 o ausente: sin valorar). */
  tension?: number;
  include: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Snapshot { id: string; projectId: string; sceneId: string; title: string; content: string; words: number; createdAt: number }

/** Versión completa del proyecto (un «hito»): copia del manuscrito y la planificación en un momento dado. */
export interface Version {
  id: string;
  projectId: string;
  title: string;
  note: string;
  createdAt: number;
  words: number;
  auto?: boolean;
  project: Project;
  /** Filas copiadas, por tabla (ver VERSIONED_TABLES). */
  tables: Record<string, any[]>;
}

export interface TimelineEvent { id: string; projectId: string; title: string; description: string; time: string; color: string; /** Personajes implicados (aparece en su ficha). */ characterIds?: string[]; /** Lugares y objetos implicados. */ elementIds?: string[] }

export interface ResearchItem {
  id: string; projectId: string; parentId: string | null; type: 'folder' | 'note' | 'image' | 'link' | 'file';
  title: string; content: string; data: string; mime: string; url: string; order: number; createdAt: number;
}

export interface DayStat { id: string; projectId: string; date: string; words: number }

export interface Sprint { id: string; projectId: string; start: number; minutes: number; goal: number; words: number }

/** Elemento borrado que se puede recuperar durante un tiempo. */
export interface TrashEntry {
  id: string;
  projectId: string;
  kind: 'chapter' | 'scene' | 'character' | 'place' | 'thing' | 'gallery' | 'strand' | 'part' | 'event' | 'relation' | 'research';
  title: string;
  deletedAt: number;
  /** Filas guardadas, por tabla. */
  rows: Record<string, any[]>;
  /** Referencias que había en otras filas (escenas, capítulos) para restaurarlas. */
  refs?: { table: 'scenes' | 'chapters'; id: string; field: string }[];
}

/** Idea suelta para una historia futura (no pertenece a ningún proyecto). */
export interface Idea {
  id: string;
  title: string;
  text: string;
  tags: string[];
  pinned?: boolean;
  /** Proyecto creado a partir de esta idea, si lo hay. */
  projectId?: string;
  createdAt: number;
  updatedAt: number;
}

export interface KV { key: string; value: unknown }

/** Cambio local pendiente de subir a la nube. */
export interface PendingChange { key: string; tbl: string; id: string; ts: number }

class TinteroDB extends Dexie {
  projects!: Table<Project, string>;
  strands!: Table<Strand, string>;
  characters!: Table<Character, string>;
  places!: Table<Place, string>;
  things!: Table<Thing, string>;
  gallery!: Table<GalleryItem, string>;
  relations!: Table<Relation, string>;
  parts!: Table<Part, string>;
  chapters!: Table<Chapter, string>;
  scenes!: Table<Scene, string>;
  snapshots!: Table<Snapshot, string>;
  events!: Table<TimelineEvent, string>;
  research!: Table<ResearchItem, string>;
  stats!: Table<DayStat, string>;
  sprints!: Table<Sprint, string>;
  trash!: Table<TrashEntry, string>;
  versions!: Table<Version, string>;
  ideas!: Table<Idea, string>;
  kv!: Table<KV, string>;
  pending!: Table<PendingChange, string>;

  constructor() {
    super('tintero');
    this.version(1).stores({
      projects: 'id, updatedAt',
      strands: 'id, projectId',
      characters: 'id, projectId',
      places: 'id, projectId',
      things: 'id, projectId',
      relations: 'id, projectId',
      parts: 'id, projectId',
      chapters: 'id, projectId',
      scenes: 'id, projectId, chapterId',
      snapshots: 'id, projectId, sceneId',
      events: 'id, projectId',
      research: 'id, projectId, parentId',
      stats: 'id, projectId',
      kv: 'key',
    });
    this.version(2).stores({ pending: 'key' });
    this.version(3).stores({ sprints: 'id, projectId', trash: 'id, projectId, deletedAt' });
    this.version(4).stores({ versions: 'id, projectId, createdAt' });
    this.version(5).stores({ gallery: 'id, projectId' });
    this.version(6).stores({ ideas: 'id, updatedAt' });
  }
}

export const db = new TinteroDB();

export const PROJECT_TABLES = [
  'strands', 'characters', 'places', 'things', 'relations', 'parts', 'chapters',
  'scenes', 'snapshots', 'events', 'research', 'stats', 'sprints', 'versions', 'gallery',
] as const;
export type ProjectTable = (typeof PROJECT_TABLES)[number];

export function touchProject(projectId: string) {
  return db.projects.update(projectId, { updatedAt: Date.now() });
}

if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
  navigator.storage.persist().catch(() => {});
}
