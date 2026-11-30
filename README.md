# Tintero

Aplicación web personal para escribir novelas, inspirada en las funciones de bibisco (edición Supporters) y Scrivener. Completamente en español.

## Uso

```bash
npm install
npm run dev      # desarrollo en http://localhost:5173
npm run build    # genera la versión estática en dist/
```

La carpeta `dist/` es un sitio estático: se puede publicar tal cual en Netlify, Vercel, GitHub Pages, Cloudflare Pages o cualquier hosting.

## Publicación

`npm run deploy` compila la app y la publica en la rama `gh-pages` → https://scrunfi.github.io/tintero/

## Sincronización en la nube

Con una cuenta (botón «Sin sincronizar / Sincronizado»), los proyectos se sincronizan con Supabase (proyecto `tintero`) y se pueden abrir en cualquier dispositivo. Todo se guarda en la tabla `records` protegida con RLS: cada usuario solo puede leer y escribir sus propias filas. La app sigue funcionando sin conexión y sube los cambios al volver a estar en línea. Si dos dispositivos editan lo mismo sin conexión, se conserva el último cambio que llega a la nube.

La URL y la clave publicable de Supabase están en `src/lib/sync.ts` (se pueden sobrescribir con `VITE_SUPABASE_URL` y `VITE_SUPABASE_KEY`). La clave publicable es pública por diseño.

## Datos locales

Los proyectos también se guardan en el navegador (IndexedDB). Copias adicionales:

- **Preferencias → Copia automática a archivo** (Chrome/Edge): guarda todos los proyectos en un `.json` de tu ordenador cada pocos minutos.
- **Exportar → Copia del proyecto (.json)** o **Copia de todo** en la pantalla de inicio.
- Importa esos archivos desde la pantalla de inicio para restaurar o pasar proyectos a otro navegador.

## Funciones

**De bibisco:** arquitectura (premisa, fábula, ambientación, notas), hilos narrativos, personajes principales con entrevista por secciones (o texto libre) y secundarios, lugares, objetos, mapa de relaciones, capítulos con motivo y notas, escenas con estado, punto de vista, personajes/lugares/objetos/hilos y fecha, línea temporal con acontecimientos, análisis (longitud, presencia de personajes, lugares, objetos, hilos, punto de vista), objetivos de palabras con fecha límite y estadísticas diarias, buscar y reemplazar global, modo concentración, temas claro/sepia/oscuro, imágenes, exportación a DOCX, PDF, ePub, TXT y copia del proyecto.

**De Scrivener:** carpeta lateral (binder) con capítulos y escenas, partes, tablero de corcho con fichas y sinopsis, vista de esquema (outliner), etiquetas de color y palabras clave, instantáneas con comparación palabra a palabra, comentarios en el texto, vista continua del manuscrito (Scrivenings), panel de referencia en vista dividida, objetivos por escena, compilación configurable (numeración, separadores, tipografía, formato de manuscrito estándar), carpeta de investigación (notas, imágenes, enlaces, PDF, audio, vídeo), colecciones por filtros, modo máquina de escribir, foco en párrafo, generador de nombres, estadísticas de texto (palabras repetidas, legibilidad Fernández-Huerta).

**Novedades:** papelera (todo lo que borras, incluidos proyectos, se puede recuperar durante 30 días; al restaurar un personaje, lugar, objeto o hilo vuelve a sus escenas), sprints de escritura con temporizador, descanso e historial, lectura en voz alta de la escena con la voz del sistema (voz y velocidad en Preferencias), calendario anual de escritura con racha más larga, plantillas de estructura al crear un proyecto (tres actos, viaje del héroe, ¡Salva al gato!, siete puntos, kishōtenketsu), tensión dramática por escena con su gráfico y detección de tramos planos, y revisión de estilo en el editor (adverbios en -mente, palabras débiles, repeticiones cercanas y frases largas).

**Extras:** tipografía española automática (`--` → raya, `<<` `>>` → « », `...` → …), exportación a Markdown y HTML, «Biblia del proyecto» con todas las fichas, duplicar proyecto, portada (también en el ePub), preguntas de la entrevista personalizables y secciones nuevas.

Atajos: `Ctrl+Mayús+E` modo concentración (F11 es la pantalla completa normal del navegador) · `Ctrl+Mayús+F` buscar.
