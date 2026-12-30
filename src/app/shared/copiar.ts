import { signal } from '@angular/core';

/** Copia al portapapeles y recuerda por un momento qué elemento se copió, para mostrar el aviso. */
export function crearCopiador() {
  const copiado = signal<number | null>(null);

  async function copiar(texto: string, indice: number): Promise<void> {
    try {
      await navigator.clipboard.writeText(texto);
      copiado.set(indice);
      setTimeout(() => copiado.set(null), 1500);
    } catch {
      // Sin permiso de portapapeles: no se hace nada.
    }
  }

  return { copiado: copiado.asReadonly(), copiar };
}
