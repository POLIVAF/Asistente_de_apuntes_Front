import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';

import { environment } from '../../environments/environment';
import { ApuntesEstaticos } from './apuntes-estaticos';

/** En desarrollo, /api se redirige al back (http://localhost:8000) con proxy.conf.json. */
export const API_URL = '/api';

/** true en la versión publicada en GitHub Pages (sin back). */
export const ESTATICO = environment.estatico;

export interface Salud {
  estado: string;
  cursos: number;
  modelo: string;
  esfuerzo: string;
  /** Versión de la API del back (2 = respuestas en vivo). Un back anterior no la envía. */
  version_api?: number;
}

/** Versión de la API que este front necesita. Si el back informa una menor, quedó corriendo código viejo. */
export const VERSION_API_MINIMA = 2;

export interface Curso {
  curso: string;
  lecciones: number;
}

export interface LeccionResumen {
  numero: number;
  titulo: string;
}

export interface Leccion extends LeccionResumen {
  curso: string;
  texto: string;
}

export interface ResultadoBusqueda {
  curso: string;
  leccion: number;
  titulo: string;
  puntaje: number;
  extracto: string;
}

export interface HerramientaUsada {
  nombre: string;
  entrada: Record<string, unknown>;
  error: boolean;
}

export interface Uso {
  entrada: number;
  salida: number;
  cache_leida: number;
  cache_creada: number;
}

export interface RespuestaAsistente {
  conversacion_id: string;
  respuesta: string;
  motivo_fin: string;
  pasos: number;
  herramientas_usadas: HerramientaUsada[];
  uso: Uso;
}

/** Eventos de /preguntar/en-vivo (Server-Sent Events). */
export type EventoChat =
  | { tipo: 'inicio'; conversacion_id: string }
  | { tipo: 'paso'; numero: number }
  | { tipo: 'texto'; texto: string }
  | ({ tipo: 'herramienta' } & HerramientaUsada)
  | ({ tipo: 'fin' } & RespuestaAsistente)
  | { tipo: 'error'; estado: number; detalle: string };

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly estatico = inject(ApuntesEstaticos);

  /** Versión de la API del último /salud (null = aún no se sabe). */
  readonly versionBack = signal<number | null>(null);

  salud(): Observable<Salud> {
    if (ESTATICO) return this.estatico.salud();
    return this.http.get<Salud>(`${API_URL}/salud`).pipe(tap((s) => this.versionBack.set(s.version_api ?? 1)));
  }

  cursos(): Observable<Curso[]> {
    if (ESTATICO) return this.estatico.cursos();
    return this.http.get<Curso[]>(`${API_URL}/cursos`);
  }

  lecciones(curso: string): Observable<LeccionResumen[]> {
    if (ESTATICO) return this.estatico.lecciones(curso);
    return this.http.get<LeccionResumen[]>(`${API_URL}/cursos/${encodeURIComponent(curso)}/lecciones`);
  }

  leccion(curso: string, numero: number): Observable<Leccion> {
    if (ESTATICO) return this.estatico.leccion(curso, numero);
    return this.http.get<Leccion>(`${API_URL}/cursos/${encodeURIComponent(curso)}/lecciones/${numero}`);
  }

  buscar(q: string, curso?: string): Observable<ResultadoBusqueda[]> {
    if (ESTATICO) return this.estatico.buscar(q, curso);
    const params: Record<string, string> = { q };
    if (curso) params['curso'] = curso;
    return this.http.get<ResultadoBusqueda[]>(`${API_URL}/buscar`, { params });
  }

  preguntar(pregunta: string, conversacionId: string | null): Observable<RespuestaAsistente> {
    if (ESTATICO) return this.estatico.preguntar();
    return this.http.post<RespuestaAsistente>(`${API_URL}/preguntar`, {
      pregunta,
      conversacion_id: conversacionId,
    });
  }
}

/**
 * Pregunta con respuesta en vivo. Usa fetch porque HttpClient entrega la respuesta completa al final.
 * Al cancelar la suscripción se corta la conexión (botón "Detener").
 */
export function preguntarEnVivo(pregunta: string, conversacionId: string | null): Observable<EventoChat> {
  return new Observable<EventoChat>((observador) => {
    const control = new AbortController();
    (async () => {
      let r: Response;
      try {
        r = await fetch(`${API_URL}/preguntar/en-vivo`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
          body: JSON.stringify({ pregunta, conversacion_id: conversacionId }),
          signal: control.signal,
        });
      } catch (e) {
        if (!control.signal.aborted) observador.error(new HttpErrorResponse({ status: 0 }));
        return;
      }
      if (!r.ok || !r.body) {
        const error = await r.json().catch(() => null);
        observador.error(new HttpErrorResponse({ status: r.status, statusText: r.statusText, error }));
        return;
      }
      const lector = r.body.pipeThrough(new TextDecoderStream()).getReader();
      let pendiente = '';
      try {
        for (;;) {
          const { value, done } = await lector.read();
          if (done) break;
          pendiente += value;
          // Cada evento termina con una línea en blanco; puede llegar partido entre lecturas.
          let corte: number;
          while ((corte = pendiente.indexOf('\n\n')) >= 0) {
            const bloque = pendiente.slice(0, corte);
            pendiente = pendiente.slice(corte + 2);
            const datos = bloque
              .split('\n')
              .filter((l) => l.startsWith('data: '))
              .map((l) => l.slice(6))
              .join('\n');
            if (datos) observador.next(JSON.parse(datos) as EventoChat);
          }
        }
        observador.complete();
      } catch {
        if (!control.signal.aborted) observador.error(new HttpErrorResponse({ status: 0 }));
      }
    })();
    return () => control.abort();
  });
}

/** Convierte un error HTTP en un mensaje legible para el usuario. */
export function mensajeDeError(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) return 'No hay conexión con el back. ¿Está levantado en el puerto 8000?';
    const detalle = typeof error.error?.detail === 'string' ? error.error.detail : null;
    if (detalle) return detalle;
    // Sin "detail": suele ser el proxy de desarrollo, que no alcanza al back.
    if (error.status >= 500) return 'El back no respondió. ¿Está levantado en el puerto 8000?';
    return `Error ${error.status}: ${error.statusText || 'respuesta inesperada del back'}`;
  }
  return 'Ocurrió un error inesperado.';
}
