const MALE = ['Alejandro', 'Andrés', 'Bruno', 'Carlos', 'Daniel', 'Diego', 'Elías', 'Emilio', 'Esteban', 'Federico', 'Gabriel', 'Gonzalo', 'Hugo', 'Ignacio', 'Iker', 'Jaime', 'Javier', 'Joaquín', 'Jorge', 'Julián', 'León', 'Lorenzo', 'Lucas', 'Manuel', 'Marcos', 'Martín', 'Mateo', 'Nicolás', 'Óscar', 'Pablo', 'Rafael', 'Ramiro', 'Rodrigo', 'Salvador', 'Santiago', 'Sergio', 'Tomás', 'Valentín', 'Vicente', 'Aurelio', 'Baltasar', 'Casimiro', 'Fermín', 'Gaspar', 'Leandro', 'Matías', 'Octavio', 'Remigio', 'Teodoro', 'Ulises'];
const FEMALE = ['Adriana', 'Alba', 'Alicia', 'Ana', 'Beatriz', 'Blanca', 'Camila', 'Carmen', 'Catalina', 'Clara', 'Daniela', 'Elena', 'Emilia', 'Estela', 'Eva', 'Gabriela', 'Inés', 'Irene', 'Isabel', 'Jimena', 'Julia', 'Laura', 'Lucía', 'Luna', 'Mar', 'Margarita', 'María', 'Marina', 'Martina', 'Mercedes', 'Natalia', 'Nerea', 'Olivia', 'Paula', 'Pilar', 'Renata', 'Rocío', 'Rosa', 'Sara', 'Sofía', 'Teresa', 'Valeria', 'Victoria', 'Amparo', 'Celia', 'Dolores', 'Elvira', 'Remedios', 'Socorro', 'Violeta'];
const SURNAMES = ['García', 'Fernández', 'González', 'Rodríguez', 'López', 'Martínez', 'Sánchez', 'Pérez', 'Gómez', 'Martín', 'Jiménez', 'Ruiz', 'Hernández', 'Díaz', 'Moreno', 'Muñoz', 'Álvarez', 'Romero', 'Alonso', 'Gutiérrez', 'Navarro', 'Torres', 'Domínguez', 'Vázquez', 'Ramos', 'Gil', 'Ramírez', 'Serrano', 'Blanco', 'Molina', 'Morales', 'Suárez', 'Ortega', 'Delgado', 'Castro', 'Ortiz', 'Rubio', 'Marín', 'Sanz', 'Iglesias', 'Medina', 'Garrido', 'Cortés', 'Castillo', 'Santos', 'Lozano', 'Guerrero', 'Cano', 'Prieto', 'Méndez', 'Cruz', 'Calvo', 'Gallego', 'Vidal', 'León', 'Herrera', 'Márquez', 'Peña', 'Cabrera', 'Flores', 'Campos', 'Vega', 'Fuentes', 'Carrasco', 'Aguirre', 'Echeverría', 'Ibarra', 'Urquiza', 'Valdivia', 'Zamora', 'Quiroga', 'Salazar', 'Villalobos', 'Arrieta', 'Bustamante'];
const FANTASY_A = ['Ar', 'Bel', 'Cal', 'Dra', 'El', 'Fen', 'Gal', 'Hal', 'Ith', 'Kor', 'Lir', 'Mor', 'Nal', 'Or', 'Pel', 'Quel', 'Ral', 'Syl', 'Thal', 'Ul', 'Vae', 'Xan', 'Yr', 'Zor'];
const FANTASY_B = ['adan', 'anor', 'ewyn', 'iel', 'oria', 'umir', 'astra', 'endil', 'ion', 'ara', 'eth', 'ius', 'wen', 'dor', 'mira', 'thas', 'vyr', 'enna'];

const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

export type NameStyle = 'mixto' | 'masculino' | 'femenino' | 'fantasia';

export function generateName(style: NameStyle = 'mixto', twoSurnames = true): string {
  if (style === 'fantasia') return pick(FANTASY_A) + pick(FANTASY_B) + ' ' + pick(FANTASY_A) + pick(FANTASY_B).toLowerCase();
  const first = style === 'masculino' ? pick(MALE) : style === 'femenino' ? pick(FEMALE) : pick(Math.random() < 0.5 ? MALE : FEMALE);
  let s1 = pick(SURNAMES);
  let s2 = pick(SURNAMES);
  while (s2 === s1) s2 = pick(SURNAMES);
  return twoSurnames ? `${first} ${s1} ${s2}` : `${first} ${s1}`;
}
