# Tintero

**Versión 1.0.0**

Tintero es una aplicación web para planificar, escribir y revisar novelas, completamente en español. Reúne en un mismo sitio las herramientas de planificación de bibisco (personajes en forma de entrevista, lugares, objetos, hilos narrativos, línea temporal) y las de escritura y revisión de Scrivener (corcho, instantáneas, etiquetas, compilación del manuscrito).

👉 **Abrir la aplicación:** https://scrunfi.github.io/tintero/

Funciona en el navegador, sin instalar nada, también sin conexión. Los proyectos se guardan en el propio navegador y, si inicias sesión, se sincronizan en la nube para abrirlos desde cualquier dispositivo.

---

## Características

### Proyectos
- Varios proyectos de novela, cada uno con su título, autor y ajustes propios.
- Crear un proyecto desde cero o **importar un borrador de Word (.docx) o LibreOffice (.odt)**: Tintero detecta capítulos y escenas (por estilos de título, líneas «Capítulo 1», negritas, saltos de página, separadores, líneas en blanco o un archivo por capítulo) y enseña una vista previa antes de importar.
- Panel de inicio con las escenas recientes y una guía de «¿Por dónde quieres empezar?».
- **Papelera**: lo que se elimina se puede recuperar durante unos días.
- **Versiones** del proyecto entero («Primer borrador», «Enviado a la editorial»…) con comparación de cambios escena a escena.

### Arquitectura de la novela
- Premisa, tema, ambientación y notas generales.
- Plantillas de estructura: **Tres actos**, **El viaje del héroe**, **¡Salva al gato!**, **Estructura de siete puntos**, **Kishōtenketsu** o en blanco.
- **Hilos narrativos** (trama principal, trama B, subtramas) con color, asignables a cada escena.

### Personajes
- Personajes **principales**, con una ficha completa en forma de entrevista: datos personales, características físicas, comportamientos y actitudes, psicología, ideas y pasiones, sociología, vida antes de la historia, conflicto y evolución.
- Personajes **secundarios**, con una descripción libre.
- Preguntas de la entrevista personalizables y secciones nuevas.
- Rol, alias, grupo, color, estado de la ficha (por hacer, en progreso, terminada) y galería de imágenes.
- **Generador de nombres** en español.
- **Relaciones**: un mapa interactivo para dibujar los vínculos entre personajes (tipo de relación, color, dirección, línea discontinua para relaciones ocultas).

### Lugares y objetos
- Fichas de lugares (país, región, ciudad) y de objetos relevantes para la trama, con descripción, grupo, estado e imágenes.

### Tarjetas y vista de lectura
- Personajes, lugares, objetos y capítulos se muestran en **tarjetas** con icono o imagen, resumen, estado y recuentos (escenas, capítulos, personajes, lugares, objetos, hilos, punto de vista). Al pasar el ratón por un recuento aparece la lista de nombres.
- **Vista de lectura**: todas las fichas en un único documento para leer seguido.
- Reordenación arrastrando.

### Capítulos y escenas
- Capítulos agrupables en **partes**, con motivo y notas.
- Duplicar capítulos, moverlos entre partes y **convertir** entre niveles (parte ⇄ capítulo ⇄ escena).
- Cada escena tiene: estado, **etiqueta de color** (Idea, Primer borrador, Revisado, Versión final, personalizables), sinopsis, punto de vista y tipo de narrador, personajes, lugares, objetos, hilos, palabras clave, fecha y hora de inicio y fin, **tensión dramática** (1–10), objetivo de palabras y notas.

### Editor de escenas
- Editor de texto enriquecido con contador de palabras (de la escena, de la sesión y del día).
- **Modo concentración** a pantalla completa, foco en el párrafo y modo máquina de escribir.
- **Comentarios** al margen sobre el texto.
- **Instantáneas** de la escena (manuales o automáticas) para comparar y restaurar versiones anteriores.
- **Revisión de estilo**: marca adverbios, muletillas, repeticiones y frases largas.
- **Leer en voz alta** desde el párrafo del cursor.
- **Sprints de escritura** con temporizador.
- Pegar Markdown y conservar el formato.

### Manuscrito
- Vista continua de todo el manuscrito, en modo lectura o edición.
- **Corcho** con las fichas de las escenas de cada capítulo.

### Línea temporal
- Escenas ordenadas cronológicamente según su fecha, con su posición en el orden narrativo para ver saltos temporales y analepsis.
- Acontecimientos externos a la novela y filtros por personaje, lugar o hilo.

### Análisis
- Palabras totales, por capítulo y narradas desde el punto de vista de cada personaje.
- Gráfica de **tensión dramática** a lo largo de la novela y detección de **tramos planos**.
- **Ritmo** por capítulo (diálogo, longitud de las frases).
- Palabras y **expresiones más repetidas** (muletillas).
- Presencia de personajes, lugares y objetos capítulo a capítulo.
- Avisos automáticos sobre la estructura y evolución entre versiones.

### Objetivos y estadísticas
- Objetivo de palabras del proyecto con fecha límite, palabras diarias necesarias y fecha prevista de fin; objetivo por escena.
- Palabras escritas por día, calendario del último año e historial de sprints.

### Investigación y notas
- Carpetas, notas, enlaces, imágenes y archivos de documentación.

### Buscar y reemplazar
- En todo el manuscrito, con palabra completa, distinción de mayúsculas y expresiones regulares.
- Filtros de escenas (colecciones) por personaje, lugar, hilo, estado, etiqueta y palabra clave.

### Exportar
- Compilar el manuscrito en **Word (.docx)**, **ePub**, **PDF**, **HTML**, **Markdown** y **texto plano**.
- Formato estándar para editoriales, agencias y concursos en español; numeración de capítulos (1, 2, 3… / I, II, III… / uno, dos, tres…); páginas de cortesía; selección de capítulos y vista previa.
- **Biblia del proyecto** (HTML): arquitectura, fichas de personajes, lugares, objetos y escaleta.
- Copia completa del proyecto (.json) para guardarla o importarla de nuevo.

### Preferencias
- Apariencia (tema claro u oscuro, tamaño del texto), ajustes del editor, voz de lectura en voz alta, instantáneas automáticas y copias de seguridad.

---

## Datos y sincronización

- Los proyectos se guardan en el navegador (IndexedDB) y la aplicación funciona sin conexión.
- Con una cuenta (botón «Sin sincronizar / Sincronizado»), los proyectos se sincronizan con Supabase y se pueden abrir en cualquier dispositivo. Cada usuario solo puede leer y escribir sus propios datos (RLS). Si dos dispositivos editan lo mismo sin conexión, se conserva el último cambio que llega a la nube.
- La URL y la clave publicable de Supabase están en `src/lib/sync.ts` (se pueden sobrescribir con `VITE_SUPABASE_URL` y `VITE_SUPABASE_KEY`). La clave publicable es pública por diseño.

Copias adicionales:

- **Preferencias → Copia automática a archivo** (Chrome/Edge): guarda todos los proyectos en un `.json` de tu ordenador cada pocos minutos.
- **Exportar → Copia del proyecto (.json)** o **Copia de todo** en la pantalla de inicio.

---

## Desarrollo

Hecho con React 18, TypeScript y Vite. Usa Dexie (IndexedDB), TipTap (editor), React Flow (relaciones), docx y JSZip (exportación) y Supabase (sincronización).

```bash
npm install
npm run dev      # desarrollo en http://localhost:5173
npm run build    # genera la versión estática en dist/
npm run deploy   # compila y publica en la rama gh-pages
```

La carpeta `dist/` es un sitio estático: se puede publicar tal cual en GitHub Pages, Netlify, Vercel, Cloudflare Pages o cualquier hosting.
