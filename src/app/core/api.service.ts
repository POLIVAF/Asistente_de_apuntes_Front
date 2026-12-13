import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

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
}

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

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly estatico = inject(ApuntesEstaticos);

  salud(): Observable<Salud> {
    if (ESTATICO) return this.estatico.salud();
    return this.http.get<Salud>(`${API_URL}/salud`);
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
