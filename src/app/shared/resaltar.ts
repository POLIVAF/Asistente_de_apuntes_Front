import { Component, computed, input } from '@angular/core';

import { normalizar, palabras } from '../core/apuntes-estaticos';

export interface Segmento {
  texto: string;
  marca: boolean;
}

/** Términos de búsqueda (mismas reglas que el buscador: sin tildes, más de 2 letras). */
export function terminosDe(consulta: string | null | undefined): string[] {
  return consulta ? [...new Set(palabras(consulta))] : [];
}

/**
 * Parte un texto en segmentos marcados donde aparece algún término.
 * La comparación ignora mayúsculas y tildes ("leccion" marca "Lección").
 */
export function segmentar(texto: string, terminos: string[]): Segmento[] {
  if (!terminos.length || !texto) return [{ texto, marca: false }];
  // Texto normalizado carácter a carácter, recordando a qué posición original corresponde.
  let normal = '';
  const origen: number[] = [];
  for (let i = 0; i < texto.length; i++) {
    const n = normalizar(texto[i]);
    for (const c of n) {
      normal += c;
      origen.push(i);
    }
  }
  const marcado = new Array<boolean>(texto.length).fill(false);
  for (const t of terminos) {
    for (let p = normal.indexOf(t); p >= 0; p = normal.indexOf(t, p + t.length)) {
      for (let k = p; k < p + t.length; k++) marcado[origen[k]] = true;
    }
  }
  const segmentos: Segmento[] = [];
  for (let i = 0; i < texto.length; i++) {
    const ultimo = segmentos[segmentos.length - 1];
    if (ultimo && ultimo.marca === marcado[i]) ultimo.texto += texto[i];
    else segmentos.push({ texto: texto[i], marca: marcado[i] });
  }
  return segmentos;
}

/** Muestra un texto con los términos resaltados con <mark>, sin usar innerHTML. */
@Component({
  selector: 'app-texto',
  template: `@for (s of segmentos(); track $index) {@if (s.marca) {<mark>{{ s.texto }}</mark>} @else {<span>{{ s.texto }}</span>}}`,
})
export class Texto {
  readonly texto = input.required<string>();
  readonly terminos = input<string[]>([]);
  protected readonly segmentos = computed(() => segmentar(this.texto(), this.terminos()));
}
