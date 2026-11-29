import type { CompileSettings, Label, SceneStatus } from '../db';

export const STATUS: Record<SceneStatus, { name: string; color: string }> = {
  todo: { name: 'Por hacer', color: '#c0392b' },
  progress: { name: 'En progreso', color: '#d68910' },
  done: { name: 'Terminado', color: '#229954' },
};

export const PALETTE = ['#c0392b', '#d35400', '#d68910', '#229954', '#16a085', '#2471a3', '#6c3483', '#a93279', '#7b7d7d', '#5d4037'];

export const DEFAULT_LABELS: Label[] = [
  { id: 'l1', name: 'Idea', color: '#7b7d7d' },
  { id: 'l2', name: 'Primer borrador', color: '#d68910' },
  { id: 'l3', name: 'Revisado', color: '#2471a3' },
  { id: 'l4', name: 'Versión final', color: '#229954' },
];

export const DEFAULT_COMPILE: CompileSettings = {
  chapterTitles: true,
  chapterNumbering: 'arabic',
  chapterPrefix: 'Capítulo',
  sceneTitles: false,
  sceneSeparator: '* * *',
  includeParts: true,
  font: 'Literata',
  fontSize: 12,
  lineHeight: 1.6,
  titlePage: true,
  onlyIncluded: true,
};

export const POV_MODES: Record<string, string> = {
  '': '—',
  first: 'Primera persona',
  second: 'Segunda persona',
  third: 'Tercera persona limitada',
  omniscient: 'Narrador omnisciente',
};

export interface CharacterSection { key: string; title: string; hint: string; questions: string[] }

export const CHARACTER_SECTIONS: CharacterSection[] = [
  {
    key: 'personal', title: 'Datos personales', hint: 'Quién es el personaje en lo básico.',
    questions: [
      '¿Cuál es su nombre completo? ¿Tiene apodos?', '¿Qué edad tiene?', '¿Dónde y cuándo nació?',
      '¿Dónde vive actualmente? ¿Con quién?', '¿A qué se dedica? ¿Cómo se gana la vida?',
      '¿Cuál es su nivel de estudios?', '¿Cuál es su situación económica?', '¿Cuál es su estado civil?',
      '¿Tiene hijos, mascotas, personas a su cargo?', '¿Qué religión o creencias tiene?', '¿Qué idiomas habla?',
    ],
  },
  {
    key: 'physical', title: 'Características físicas', hint: 'Cómo lo ven los demás.',
    questions: [
      '¿Cuánto mide y cuánto pesa? ¿Qué complexión tiene?', '¿Cómo es su cara? Forma, rasgos destacados.',
      '¿De qué color son sus ojos? ¿Usa gafas?', '¿Cómo es su pelo? Color, largo, peinado.',
      '¿Tiene cicatrices, tatuajes, marcas de nacimiento?', '¿Cómo es su voz? ¿Tiene algún acento?',
      '¿Cómo se viste habitualmente?', '¿Cómo se mueve? Postura, forma de caminar, gestos.',
      '¿Cuál es su estado de salud? ¿Tiene alguna enfermedad o discapacidad?', '¿Qué es lo primero que alguien nota al verlo?',
    ],
  },
  {
    key: 'behavior', title: 'Comportamientos y actitudes', hint: 'Lo que hace y cómo lo hace.',
    questions: [
      '¿Tiene manías o tics?', '¿Cuáles son sus hábitos diarios?', '¿Cómo habla? ¿Usa muletillas o expresiones propias?',
      '¿Cómo se comporta con desconocidos?', '¿Cómo se comporta con sus seres queridos?', '¿Cómo reacciona ante el estrés?',
      '¿Cómo reacciona cuando se enfada?', '¿Qué hace en su tiempo libre?', '¿Tiene vicios o adicciones?',
      '¿Es ordenado o desordenado? ¿Puntual?',
    ],
  },
  {
    key: 'psychology', title: 'Psicología', hint: 'Lo que hay por dentro.',
    questions: [
      '¿Es introvertido o extrovertido?', '¿Es optimista o pesimista?', '¿Cuál es su mayor virtud?',
      '¿Cuál es su mayor defecto?', '¿Cuál es su mayor miedo?', '¿Qué lo avergüenza?', '¿Qué lo hace feliz?',
      '¿Cómo es su autoestima?', '¿Qué opina de sí mismo? ¿Y qué opinan los demás de él?',
      '¿Qué secreto guarda?', '¿Tiene alguna herida emocional sin cerrar?', '¿Es racional o emocional al tomar decisiones?',
    ],
  },
  {
    key: 'ideas', title: 'Ideas y pasiones', hint: 'Lo que ama, odia y cree.',
    questions: [
      '¿Qué es lo que más ama en el mundo?', '¿Qué odia?', '¿Cuáles son sus convicciones políticas?',
      '¿Qué valores defiende a toda costa?', '¿Qué le apasiona?', '¿Cuáles son sus gustos en música, libros, comida?',
      '¿Cuál es su sueño más grande?', '¿Qué cosa nunca haría?', '¿Qué lo indigna?',
    ],
  },
  {
    key: 'sociology', title: 'Sociología', hint: 'Su lugar entre los demás.',
    questions: [
      '¿A qué clase social pertenece?', '¿Cómo es su familia? ¿Qué relación tiene con ella?', '¿Quiénes son sus amigos?',
      '¿Tiene enemigos? ¿Por qué?', '¿Cómo es su vida sentimental?', '¿Qué papel tiene en su comunidad?',
      '¿Cómo lo trata la sociedad en la que vive?', '¿A qué grupos pertenece?',
    ],
  },
  {
    key: 'before', title: 'Vida antes de la historia', hint: 'El pasado que arrastra.',
    questions: [
      '¿Cómo fue su infancia?', '¿Cómo fue su adolescencia?', '¿Cuál es su recuerdo más feliz?',
      '¿Cuál es su recuerdo más doloroso?', '¿Qué acontecimiento marcó su vida?', '¿Qué decisiones importantes ha tomado?',
      '¿De qué se arrepiente?', '¿Qué estaba haciendo justo antes de que empiece la historia?',
    ],
  },
  {
    key: 'conflict', title: 'Conflicto', hint: 'Qué quiere y qué se lo impide.',
    questions: [
      '¿Qué quiere conseguir en la historia? (objetivo externo)', '¿Qué necesita realmente? (necesidad interna)',
      '¿Por qué lo quiere? ¿Qué está en juego?', '¿Quién o qué se lo impide?', '¿Qué conflicto interno lo divide?',
      '¿Qué está dispuesto a sacrificar?', '¿Qué pasa si fracasa?',
    ],
  },
  {
    key: 'evolution', title: 'Evolución durante la historia', hint: 'Cómo cambia.',
    questions: [
      '¿Cómo es al principio de la historia?', '¿Qué acontecimientos lo transforman?', '¿Cuál es su punto de inflexión?',
      '¿Cómo es al final de la historia?', '¿Qué aprende?', '¿Qué pierde y qué gana?',
    ],
  },
];

export const ELEMENT_KINDS = {
  places: { singular: 'lugar', plural: 'Lugares', route: 'lugares', icon: '⌂' },
  things: { singular: 'objeto', plural: 'Objetos', route: 'objetos', icon: '◆' },
} as const;
