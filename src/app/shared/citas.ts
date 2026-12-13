/**
 * Convierte las citas que escribe el asistente, "(Curso — Lección N)", en enlaces Markdown a esa lección.
 * El back le pide a Claude citar con ese formato (raya larga "—" entre curso y lección).
 */
const CITA = /\(([^()\n]+?)\s+[—–]\s+Lecci[oó]n\s+(\d+)\)/g;

export function enlazarCitas(texto: string): string {
  return texto.replace(CITA, (_cita, curso: string, numero: string) => {
    const nombre = curso.trim();
    return `([${nombre} — Lección ${numero}](/curso/${encodeURIComponent(nombre)}/leccion/${numero}))`;
  });
}
