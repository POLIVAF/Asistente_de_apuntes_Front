# Asistente de apuntes — Front

Interfaz web del Asistente de apuntes, hecha en **Angular 21**. Se conecta al back (`../Asistente_de_apuntes_Back`). Decisiones en `../wiki/adr/ADR-003-front-asistente-de-apuntes.md`.

## Pantallas
- **Cursos** (`/`): tarjetas por grupo, al estilo de Anthropic Academy. Al hacer clic, la tarjeta se gira y muestra sus lecciones y el botón "Preguntar sobre este curso". Arriba, buscador por palabras clave.
- **Preguntar** (`/preguntar`): chat con Claude sobre los apuntes. Muestra la respuesta en Markdown, las herramientas que usó el agente y los tokens. "Nueva conversación" reinicia el historial.
- **Lección** (`/curso/:curso/leccion/:n`): texto de la nota, anterior/siguiente y "Preguntar sobre esta lección".

## Estructura
| Archivo | Qué hace |
|---|---|
| `src/app/core/api.service.ts` | Llamadas HTTP al back y tipos de las respuestas |
| `src/app/core/chat.store.ts` | Estado de la conversación con signals (se mantiene al cambiar de página) |
| `src/app/features/chat/chat.ts` | Pantalla de chat |
| `src/app/features/cursos/cursos.ts` | Portada: buscador y tarjetas giratorias de cursos |
| `src/app/core/cursos.meta.ts` | Grupo, color y descripción de cada curso (el back solo da nombre y cantidad) |
| `src/app/shared/claude-logo.ts` | Destello de Claude en SVG para la cabecera (también `public/favicon.svg`) |
| `src/app/features/leccion/leccion.ts` | Visor de una lección |
| `src/app/shared/markdown.pipe.ts` | Markdown → HTML (librería `marked`; Angular sanitiza el HTML) |
| `proxy.conf.json` | En desarrollo, `/api/*` se redirige a `http://127.0.0.1:8000` |

## Puesta en marcha
Requisitos: Node 20.19+ (instalado: 24) y el back levantado en el puerto 8000.

```powershell
npm install
```

```powershell
npm start
```

Abre http://localhost:4200.

**Desde Visual Studio (Abrir carpeta):** en la lista de elementos de inicio elige **"Front (puerto 4200)"** (definido en `.vs/launch.vs.json`) y pulsa ▶: ejecuta `ng serve --open` con Node y abre el navegador. Requiere `npm install` hecho y Node en `C:\Program Files\nodejs` (si está en otra ruta, cambia `project` en ese archivo). En la app de escritorio de Claude Code también se pueden levantar ambos con las configuraciones `asistente-back` y `asistente-front` de `.claude/launch.json`.

## Versión publicada (GitHub Pages)
https://polivaf.github.io/Asistente_de_apuntes_Front/

Es una versión **estática**: no usa el back. Los apuntes van dentro de `public/apuntes.json` y el navegador lista, lee y busca en ese archivo. El chat con Claude queda desactivado (necesita el back y tu clave de la API, que no deben ir en una página pública).

- Configuración de build `pages` (`npm run build:pages`): cambia `environment.ts` por `environment.pages.ts`, usa rutas con `#` y `baseHref` `/Asistente_de_apuntes_Front/`.
- Se publica sola con `.github/workflows/pages.yml` en cada push a `main`.
- **Para actualizar los apuntes publicados:** `npm run exportar-apuntes` (lee la carpeta `curso claude`), luego commit y push de `public/apuntes.json`.

## Pruebas

```powershell
npx ng test --watch=false
```
