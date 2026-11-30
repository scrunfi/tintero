/** Plantillas de estructura narrativa para empezar un proyecto. */

export interface TemplateBeat { title: string; guide: string }
export interface TemplatePart { title: string; beats: TemplateBeat[] }
export interface StoryTemplate { id: string; name: string; description: string; parts: TemplatePart[] }

export const TEMPLATES: StoryTemplate[] = [
  {
    id: 'vacio',
    name: 'En blanco',
    description: 'Un capítulo y una escena vacíos. Tú decides la estructura.',
    parts: [],
  },
  {
    id: 'tres-actos',
    name: 'Tres actos',
    description: 'La estructura clásica: planteamiento, confrontación y desenlace, con sus puntos de giro.',
    parts: [
      {
        title: 'Acto I · Planteamiento',
        beats: [
          { title: 'Mundo ordinario', guide: 'Presenta al protagonista en su vida cotidiana: qué quiere, qué le falta y qué está en juego. El lector debe conocer el «antes».' },
          { title: 'Incidente desencadenante', guide: 'Ocurre algo que rompe el equilibrio y plantea la pregunta central de la historia.' },
          { title: 'Primer punto de giro', guide: 'El protagonista toma una decisión (o se ve obligado) y entra en una situación nueva de la que no puede volver atrás. Final del primer acto (≈25 %).' },
        ],
      },
      {
        title: 'Acto II · Confrontación',
        beats: [
          { title: 'Pruebas y aliados', guide: 'El protagonista se enfrenta a obstáculos crecientes, conoce aliados y enemigos y aprende las reglas del nuevo mundo.' },
          { title: 'Punto medio', guide: 'Una revelación o un giro cambia el sentido de la historia: el protagonista pasa de reaccionar a actuar, o descubre que todo era más grave (≈50 %).' },
          { title: 'Complicaciones', guide: 'Los antagonistas aprietan, los planes fallan y las relaciones se tensan. La presión no deja de aumentar.' },
          { title: 'Segundo punto de giro', guide: 'El peor momento: parece que todo está perdido. El protagonista toca fondo y debe cambiar para seguir (≈75 %).' },
        ],
      },
      {
        title: 'Acto III · Desenlace',
        beats: [
          { title: 'Clímax', guide: 'El enfrentamiento final. El protagonista usa lo que ha aprendido y se responde la pregunta central.' },
          { title: 'Resolución', guide: 'Las consecuencias del clímax. Muestra el «después»: cómo ha cambiado el protagonista y su mundo.' },
        ],
      },
    ],
  },
  {
    id: 'viaje-heroe',
    name: 'El viaje del héroe',
    description: 'Las doce etapas del monomito de Campbell, en la versión de Christopher Vogler.',
    parts: [
      {
        title: 'Partida',
        beats: [
          { title: 'El mundo ordinario', guide: 'El héroe en su entorno habitual, con sus carencias y deseos. Contrasta con el mundo especial que vendrá.' },
          { title: 'La llamada a la aventura', guide: 'Un problema, un desafío o una oportunidad irrumpe en su vida.' },
          { title: 'El rechazo de la llamada', guide: 'Miedo, dudas u obligaciones: el héroe se resiste a dar el paso.' },
          { title: 'El encuentro con el mentor', guide: 'Alguien (o algo) le da consejo, entrenamiento, un objeto o la confianza que necesita.' },
          { title: 'El cruce del primer umbral', guide: 'El héroe se compromete y entra en el mundo especial. Ya no hay vuelta atrás.' },
        ],
      },
      {
        title: 'Iniciación',
        beats: [
          { title: 'Pruebas, aliados y enemigos', guide: 'Aprende las reglas del mundo especial, forma alianzas y descubre quién se le opone.' },
          { title: 'La aproximación a la caverna más profunda', guide: 'Se prepara para el gran desafío; las tensiones aumentan y los planes se ponen a prueba.' },
          { title: 'La odisea (la prueba suprema)', guide: 'El héroe se enfrenta a su mayor miedo y a una «muerte» real o simbólica de la que debe renacer.' },
          { title: 'La recompensa', guide: 'Tras sobrevivir, obtiene lo que buscaba: un objeto, un conocimiento, una reconciliación.' },
        ],
      },
      {
        title: 'Regreso',
        beats: [
          { title: 'El camino de vuelta', guide: 'El héroe emprende el regreso, a menudo perseguido por las fuerzas que desafió.' },
          { title: 'La resurrección', guide: 'Una última prueba, más dura aún, en la que debe demostrar que ha cambiado de verdad.' },
          { title: 'El regreso con el elixir', guide: 'Vuelve al mundo ordinario transformado y con algo que mejora su vida o la de los demás.' },
        ],
      },
    ],
  },
  {
    id: 'save-the-cat',
    name: '¡Salva al gato!',
    description: 'Los 15 puntos de la hoja de ritmo de Blake Snyder, adaptada a la novela por Jessica Brody.',
    parts: [
      {
        title: 'Acto I',
        beats: [
          { title: 'Imagen de apertura', guide: 'Una instantánea del protagonista y de su mundo antes del cambio. Marca el tono (≈1 %).' },
          { title: 'Tema expuesto', guide: 'Alguien formula, a menudo sin darse cuenta, la lección que el protagonista tendrá que aprender (≈5 %).' },
          { title: 'Planteamiento', guide: 'Presenta la vida del protagonista, sus defectos y lo que tiene que arreglar. Siembra personajes y motivos (1-10 %).' },
          { title: 'Catalizador', guide: 'El acontecimiento que lo cambia todo: una noticia, un encuentro, una pérdida (≈10 %).' },
          { title: 'Debate', guide: 'El protagonista duda: ¿debe actuar? ¿Qué hará? (10-20 %).' },
        ],
      },
      {
        title: 'Acto II',
        beats: [
          { title: 'Paso al segundo acto', guide: 'Toma la decisión y entra en un mundo nuevo, al revés del anterior (≈20 %).' },
          { title: 'Trama B', guide: 'Aparece una relación (amor, amistad, mentor) que encarna el tema y ayudará al protagonista a cambiar (≈22 %).' },
          { title: 'Diversión y juegos', guide: 'La «promesa de la premisa»: lo que el lector vino a buscar. El protagonista prueba el nuevo mundo, con éxito o sin él (20-50 %).' },
          { title: 'Punto medio', guide: 'Una falsa victoria o una falsa derrota. Suben las apuestas y el protagonista pasa de querer a necesitar (≈50 %).' },
          { title: 'Los malos estrechan el cerco', guide: 'Los enemigos externos se reagrupan y los defectos internos del protagonista empiezan a pasarle factura (50-75 %).' },
          { title: 'Todo está perdido', guide: 'El punto más bajo. Algo o alguien «muere», literal o simbólicamente (≈75 %).' },
          { title: 'La noche oscura del alma', guide: 'El protagonista se hunde, reflexiona y, por fin, comprende la lección (75-80 %).' },
        ],
      },
      {
        title: 'Acto III',
        beats: [
          { title: 'Paso al tercer acto', guide: 'Una idea nueva, nacida de lo aprendido (y a menudo de la trama B), le da la solución (≈80 %).' },
          { title: 'Final', guide: 'El protagonista pone en marcha su plan, se enfrenta a los malos y demuestra que ha cambiado (80-99 %).' },
          { title: 'Imagen final', guide: 'El reflejo de la imagen de apertura: muestra cuánto ha cambiado todo (≈100 %).' },
        ],
      },
    ],
  },
  {
    id: 'siete-puntos',
    name: 'Estructura de siete puntos',
    description: 'El método de Dan Wells: se planifica desde el final hacia el principio.',
    parts: [
      {
        title: 'Estructura',
        beats: [
          { title: 'Gancho', guide: 'El estado inicial del protagonista, opuesto a la resolución. Consejo: escribe primero la resolución y luego esto.' },
          { title: 'Primer giro de trama', guide: 'Presenta el conflicto y pone en marcha la historia: el mundo del protagonista cambia.' },
          { title: 'Primer pellizco', guide: 'Aplica presión: el antagonista ataca o algo sale mal y obliga al protagonista a actuar.' },
          { title: 'Punto medio', guide: 'El protagonista pasa de reaccionar a actuar: decide plantar cara.' },
          { title: 'Segundo pellizco', guide: 'Más presión aún: el plan fracasa, se pierde un aliado o un mentor. Parece que todo está perdido.' },
          { title: 'Segundo giro de trama', guide: 'El protagonista obtiene lo último que le falta (la clave, la fuerza, la información) para resolver el conflicto.' },
          { title: 'Resolución', guide: 'El clímax y su desenlace. El protagonista termina en el estado opuesto al del gancho.' },
        ],
      },
    ],
  },
  {
    id: 'kishotenketsu',
    name: 'Kishōtenketsu',
    description: 'Estructura en cuatro tiempos de origen chino y japonés, basada en el contraste más que en el conflicto.',
    parts: [
      {
        title: 'Estructura',
        beats: [
          { title: 'Ki · Introducción', guide: 'Presenta a los personajes, el lugar y la situación.' },
          { title: 'Shō · Desarrollo', guide: 'Profundiza en lo presentado sin grandes cambios: el lector se familiariza con este mundo.' },
          { title: 'Ten · Giro', guide: 'Aparece un elemento inesperado, a menudo sin relación aparente, que cambia la mirada sobre todo lo anterior.' },
          { title: 'Ketsu · Conclusión', guide: 'Reconcilia lo anterior con el giro y da una nueva armonía o un nuevo sentido.' },
        ],
      },
    ],
  },
];
