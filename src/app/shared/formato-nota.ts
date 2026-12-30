/**
 * Convierte el texto de una nota (formato de esta carpeta) en bloques para mostrarlos con formato.
 *
 * Reglas del formato de las notas:
 * - Primera línea "Lección N - Título" (se omite: el título ya se muestra aparte).
 * - Línea corta sola al inicio de un grupo, sin punto final ni dos puntos → título
 *   (h2 si va precedida de 2 o más líneas en blanco, h3 si de una).
 * - "- " → lista; "1. " → lista numerada; sangría de 4 espacios + "- " → sublista.
 * - Sangría de 4 espacios sin guion → comando o código.
 * - El resto → párrafo (cada línea es un párrafo).
 */

export interface Item {
  texto: string;
  hijos: string[];
}

export type Bloque =
  | { tipo: 'h2'; texto: string; id: string }
  | { tipo: 'h3'; texto: string }
  | { tipo: 'p'; texto: string }
  | { tipo: 'ul'; items: Item[] }
  /** inicio: número del primer elemento (una lista cortada por un texto o un comando sigue donde iba). */
  | { tipo: 'ol'; inicio: number; items: Item[] }
  | { tipo: 'code'; lineas: string[] };

const TITULO_LECCION = /^Lecci[oó]n \d+ - /;
const VINETA = /^- /;
const NUMERADO = /^\d+\. /;

export function formatearNota(texto: string): Bloque[] {
  const lineas = texto.replace(/\r\n?/g, '\n').split('\n');
  if (lineas.length && TITULO_LECCION.test(lineas[0])) lineas.shift();

  // Grupos de líneas no vacías, con cuántas líneas en blanco los preceden.
  const grupos: { blancos: number; lineas: string[] }[] = [];
  let blancos = 0;
  for (const linea of lineas) {
    if (!linea.trim()) {
      blancos++;
      continue;
    }
    if (blancos > 0 || !grupos.length) grupos.push({ blancos, lineas: [] });
    grupos[grupos.length - 1].lineas.push(linea.replace(/\s+$/, ''));
    blancos = 0;
  }

  const bloques: Bloque[] = [];
  const ids = new Set<string>();
  for (const [i, grupo] of grupos.entries()) {
    let resto = grupo.lineas;
    const primera = resto[0];
    const hayMasDespues = resto.length > 1 || i < grupos.length - 1;
    if (esTitulo(primera) && hayMasDespues) {
      if (grupo.blancos >= 2 || i === 0) {
        bloques.push({ tipo: 'h2', texto: primera.trim(), id: idUnico(primera, ids) });
      } else {
        bloques.push({ tipo: 'h3', texto: primera.trim() });
      }
      resto = resto.slice(1);
    }
    for (const linea of resto) agregarLinea(bloques, linea);
  }
  for (const b of bloques) if (b.tipo === 'code') b.lineas = quitarSangriaComun(b.lineas);
  return bloques;
}

function esTitulo(linea: string): boolean {
  const t = linea.trim();
  return (
    linea === linea.trimStart() &&
    t.length <= 80 &&
    !VINETA.test(t) &&
    !NUMERADO.test(t) &&
    !/[.:;,]$/.test(t)
  );
}

function agregarLinea(bloques: Bloque[], linea: string): void {
  const sangria = linea.length - linea.trimStart().length;
  const t = linea.trim();
  const ultimo = bloques[bloques.length - 1];

  if (sangria >= 2 && VINETA.test(t) && ultimo && (ultimo.tipo === 'ul' || ultimo.tipo === 'ol')) {
    ultimo.items[ultimo.items.length - 1].hijos.push(t.slice(2));
    return;
  }
  if (sangria >= 4) {
    if (ultimo?.tipo === 'code') ultimo.lineas.push(linea);
    else bloques.push({ tipo: 'code', lineas: [linea] });
    return;
  }
  const tipoLista = VINETA.test(t) ? 'ul' : NUMERADO.test(t) ? 'ol' : null;
  if (tipoLista) {
    const item = { texto: t.replace(tipoLista === 'ul' ? VINETA : NUMERADO, ''), hijos: [] };
    if (ultimo?.tipo === tipoLista) ultimo.items.push(item);
    else if (tipoLista === 'ol') bloques.push({ tipo: 'ol', inicio: parseInt(t, 10), items: [item] });
    else bloques.push({ tipo: 'ul', items: [item] });
    return;
  }
  bloques.push({ tipo: 'p', texto: t });
}

/** Quita la sangría que comparten todas las líneas y conserva la propia del código (Python, YAML…). */
function quitarSangriaComun(lineas: string[]): string[] {
  const comun = Math.min(...lineas.map((l) => l.length - l.trimStart().length));
  return lineas.map((l) => l.slice(comun));
}

function idUnico(texto: string, usados: Set<string>): string {
  const base =
    texto
      .normalize('NFKD')
      .replace(/[^\x00-\x7f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'seccion';
  let id = base;
  for (let n = 2; usados.has(id); n++) id = `${base}-${n}`;
  usados.add(id);
  return id;
}
