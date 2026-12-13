import { Injectable, computed, inject, signal } from '@angular/core';

import { ApiService, HerramientaUsada, Uso, mensajeDeError } from './api.service';

export interface Mensaje {
  rol: 'usuario' | 'asistente' | 'error';
  texto: string;
  herramientas?: HerramientaUsada[];
  uso?: Uso;
  motivoFin?: string;
}

/** Estado de la conversación. Vive en un servicio para no perderse al navegar entre páginas. */
@Injectable({ providedIn: 'root' })
export class ChatStore {
  private readonly api = inject(ApiService);

  readonly mensajes = signal<Mensaje[]>([]);
  readonly conversacionId = signal<string | null>(null);
  readonly cargando = signal(false);
  readonly vacia = computed(() => this.mensajes().length === 0);

  enviar(pregunta: string): void {
    const texto = pregunta.trim();
    if (!texto || this.cargando()) return;

    this.agregar({ rol: 'usuario', texto });
    this.cargando.set(true);

    this.api.preguntar(texto, this.conversacionId()).subscribe({
      next: (r) => {
        this.conversacionId.set(r.conversacion_id);
        this.agregar({
          rol: 'asistente',
          texto: r.respuesta,
          herramientas: r.herramientas_usadas,
          uso: r.uso,
          motivoFin: r.motivo_fin,
        });
        this.cargando.set(false);
      },
      error: (e) => {
        this.agregar({ rol: 'error', texto: mensajeDeError(e) });
        this.cargando.set(false);
      },
    });
  }

  nueva(): void {
    this.mensajes.set([]);
    this.conversacionId.set(null);
  }

  private agregar(mensaje: Mensaje): void {
    this.mensajes.update((lista) => [...lista, mensaje]);
  }
}
