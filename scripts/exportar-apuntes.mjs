// Exporta los apuntes a public/apuntes.json para la versión estática (GitHub Pages).
// Uso: npm run exportar-apuntes   (lee la carpeta padre, "curso claude", o la de ASISTENTE_CARPETA_NOTAS)
// Sigue la misma regla que el back: cada carpeta de curso con archivos "Lección N - Título.txt".
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const PATRON_LECCION = /^Lección (\d+) - (.+)\.txt$/;
const carpeta = resolve(process.env.ASISTENTE_CARPETA_NOTAS || join(import.meta.dirname, '..', '..'));
const salida = join(import.meta.dirname, '..', 'public', 'apuntes.json');

const cursos = [];
for (const nombre of readdirSync(carpeta).sort()) {
  const ruta = join(carpeta, nombre);
  if (!statSync(ruta).isDirectory()) continue;
  const lecciones = [];
  for (const archivo of readdirSync(ruta)) {
    // Los nombres pueden venir en NFD (tildes separadas); se normalizan antes de comparar.
    const m = PATRON_LECCION.exec(archivo.normalize('NFC'));
    if (!m) continue;
    lecciones.push({ numero: Number(m[1]), titulo: m[2], texto: readFileSync(join(ruta, archivo), 'utf8') });
  }
  if (lecciones.length) cursos.push({ curso: nombre, lecciones: lecciones.sort((a, b) => a.numero - b.numero) });
}

writeFileSync(salida, JSON.stringify({ generado: new Date().toISOString(), cursos }));
const total = cursos.reduce((n, c) => n + c.lecciones.length, 0);
console.log(`Exportados ${cursos.length} cursos y ${total} lecciones a ${salida}`);
