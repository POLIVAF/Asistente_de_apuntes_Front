import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map, shareReplay, throwError } from 'rxjs';

import type { Curso, Leccion, LeccionResumen, ResultadoBusqueda, Salud } from './api.service';

interface Apuntes {
  generado: string;
  cursos: { curso: string; lecciones: { numero: number; titulo: string; texto: string }[] }[];
}

/**
 * Versión estática de los datos: lee apuntes.json (generado con `npm run exportar-apuntes`)
 * y hace en el navegador lo mismo que el back (listar, leer y buscar).
 */
@Injectable({ providedIn: 'root' })
export class ApuntesEstaticos {
  private readonly datos$ = inject(HttpClient).get<Apuntes>('apuntes.json').pipe(shareReplay(1));
  /** Cuántas veces sale cada palabra en cada lección. Los apuntes no cambian: se cuenta una sola vez. */
  private readonly contadas = new WeakMap<object, Map<string, number>>();

  salud(): Observable<Salud> {
    return this.datos$.pipe(map((d) => ({ estado: 'estatico', cursos: d.cursos.length, modelo: 'versión estática', esfuerzo: '' })));
  }

  cursos(): Observable<Curso[]> {
    return this.datos$.pipe(map((d) => d.cursos.map((c) => ({ curso: c.curso, lecciones: c.lecciones.length }))));
  }

  lecciones(curso: string): Observable<LeccionResumen[]> {
    return this.datos$.pipe(map((d) => this.curso(d, curso).lecciones.map(({ numero, titulo }) => ({ numero, titulo }))));
  }

  leccion(curso: string, numero: number): Observable<Leccion> {
    return this.datos$.pipe(
      map((d) => {
        const l = this.curso(d, curso).lecciones.find((x) => x.numero === numero);
        if (!l) throw noEncontrado(`El curso '${curso}' no tiene la lección ${numero}`);
        return { curso, ...l };
      }),
    );
  }

  /** Misma búsqueda que el back: cuenta apariciones de cada término; el título pesa el triple. */
  buscar(q: string, curso?: string, limite = 8): Observable<ResultadoBusqueda[]> {
    return this.datos$.pipe(
      map((d) => {
        const terminos = new Set(palabras(q));
        if (!terminos.size) return [];
        const cursos = curso ? [this.curso(d, curso)] : d.cursos;
        const resultados: ResultadoBusqueda[] = [];
        for (const c of cursos) {
          for (const l of c.lecciones) {
            const cuerpo = this.contar(l);
            const titulo = new Set(palabras(l.titulo));
            let puntaje = 0;
            for (const t of terminos) puntaje += (cuerpo.get(t) ?? 0) + (titulo.has(t) ? 3 : 0);
            if (puntaje) {
              resultados.push({ curso: c.curso, leccion: l.numero, titulo: l.titulo, puntaje, extracto: extracto(l.texto, terminos) });
            }
          }
        }
        return resultados
          .sort((a, b) => b.puntaje - a.puntaje || (a.curso < b.curso ? -1 : a.curso > b.curso ? 1 : a.leccion - b.leccion))
          .slice(0, limite);
      }),
    );
  }

  preguntar(): Observable<never> {
    return throwError(() =>
      new HttpErrorResponse({
        status: 503,
        error: {
          detail:
            'Esta es la versión estática publicada en GitHub Pages: el chat con Claude solo funciona en la versión local, con el back levantado.',
        },
      }),
    );
  }

  private contar(l: { texto: string }): Map<string, number> {
    let cuenta = this.contadas.get(l);
    if (!cuenta) {
      cuenta = new Map();
      for (const p of palabras(l.texto)) cuenta.set(p, (cuenta.get(p) ?? 0) + 1);
      this.contadas.set(l, cuenta);
    }
    return cuenta;
  }

  private curso(d: Apuntes, nombre: string) {
    const c = d.cursos.find((x) => x.curso === nombre);
    if (!c) throw noEncontrado(`No existe el curso '${nombre}'`);
    return c;
  }
}

function noEncontrado(detail: string): HttpErrorResponse {
  return new HttpErrorResponse({ status: 404, error: { detail } });
}

/** Minúsculas y sin tildes, como normalizar() del back. */
export function normalizar(texto: string): string {
  return texto.normalize('NFKD').replace(/[^\x00-\x7f]/g, '').toLowerCase();
}

export function palabras(texto: string): string[] {
  return (normalizar(texto).match(/[a-z0-9_]+/g) ?? []).filter((p) => p.length > 2);
}

function extracto(texto: string, terminos: Set<string>, ancho = 220): string {
  const plano = texto.split(/\s+/).filter(Boolean).join(' ');
  const normal = normalizar(plano);
  const posiciones = [...terminos].map((t) => normal.indexOf(t)).filter((p) => p >= 0);
  const inicio = posiciones.length ? Math.max(Math.min(...posiciones) - 60, 0) : 0;
  return plano.slice(inicio, inicio + ancho);
}
