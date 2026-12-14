import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { Observable, Subscription, map } from 'rxjs';

import { ApiService, ESTATICO, EventoChat, HerramientaUsada, Uso, VERSION_API_MINIMA, mensajeDeError, preguntarEnVivo } from './api.service';

export interface Mensaje {
  rol: 'usuario' | 'asistente' | 'error';
  texto: string;
  herramientas?: HerramientaUsada[];
  uso?: Uso;
  motivoFin?: string;
  /** true mientras la respuesta todavía está llegando. */
  enVivo?: boolean;
}

interface Guardado {
  mensajes: Mensaje[];
  conversacionId: string | null;
}

const CLAVE = 'asistente-de-apuntes.chat';
const MAX_GUARDADOS = 60;

/**
 * Estado de la conversación. Vive en un servicio para no perderse al navegar entre páginas
 * y se guarda en el navegador para no perderse al recargar.
 */
@Injectable({ providedIn: 'root' })
export class ChatStore {
  private readonly api = inject(ApiService);
  private readonly guardado = cargar();

  readonly mensajes = signal<Mensaje[]>(this.guardado.mensajes);
  readonly conversacionId = signal<string | null>(this.guardado.conversacionId);
  readonly cargando = signal(false);
  readonly vacia = computed(() => this.mensajes().length === 0);
  private suscripcion: Subscription | null = null;

  constructor() {
    effect(() => {
      const mensajes = this.mensajes().filter((m) => !m.enVivo).slice(-MAX_GUARDADOS);
      guardar({ mensajes, conversacionId: this.conversacionId() });
    });
  }

  enviar(pregunta: string): void {
    const texto = pregunta.trim();
    if (!texto || this.cargando()) return;

    const conversacion = this.conversacionId();
    this.agregar({ rol: 'usuario', texto });
    this.agregar({ rol: 'asistente', texto: '', herramientas: [], enVivo: true });
    this.cargando.set(true);

    const version = this.api.versionBack();
    const eventos: Observable<EventoChat> = ESTATICO
      ? (this.api.preguntar(texto, conversacion) as unknown as Observable<EventoChat>)
      : version !== null && version < VERSION_API_MINIMA
        ? // Back anterior (sin /preguntar/en-vivo): se usa la respuesta completa de /preguntar.
          this.api.preguntar(texto, conversacion).pipe(map((r): EventoChat => ({ tipo: 'fin', ...r })))
        : preguntarEnVivo(texto, conversacion);

    this.suscripcion = eventos.subscribe({
      next: (e) => this.alRecibir(e),
      error: (e) => {
        if (e instanceof HttpErrorResponse && e.status === 404 && conversacion) {
          // El back se reinició y olvidó la conversación: la próxima pregunta empieza una nueva.
          this.conversacionId.set(null);
          this.terminar({
            rol: 'error',
            texto: 'El back ya no tiene esta conversación (probablemente se reinició). Vuelve a enviar tu pregunta: empezará una conversación nueva.',
          });
        } else {
          this.terminar({ rol: 'error', texto: mensajeDeError(e) });
        }
      },
      complete: () => {
        if (this.ultimo()?.enVivo) this.terminar({ rol: 'error', texto: 'La respuesta se cortó antes de terminar.' });
      },
    });
  }

  /** Corta la respuesta en curso y conserva lo que alcanzó a llegar. */
  detener(): void {
    if (!this.cargando()) return;
    this.suscripcion?.unsubscribe();
    const ultimo = this.ultimo();
    this.terminar({ ...ultimo, rol: 'asistente', texto: ultimo?.texto || '_(respuesta detenida)_', motivoFin: 'detenida' });
  }

  nueva(): void {
    this.detener();
    this.mensajes.set([]);
    this.conversacionId.set(null);
  }

  private alRecibir(e: EventoChat): void {
    switch (e.tipo) {
      case 'inicio':
        this.conversacionId.set(e.conversacion_id);
        break;
      case 'paso':
        // El texto previo a usar herramientas ("voy a buscar…") se reemplaza por el del paso siguiente.
        if (e.numero > 1) this.editarUltimo((m) => ({ ...m, texto: '' }));
        break;
      case 'texto':
        this.editarUltimo((m) => ({ ...m, texto: m.texto + e.texto }));
        break;
      case 'herramienta':
        this.editarUltimo((m) => ({ ...m, herramientas: [...(m.herramientas ?? []), e] }));
        break;
      case 'fin':
        this.conversacionId.set(e.conversacion_id);
        this.terminar({
          rol: 'asistente',
          texto: e.respuesta,
          herramientas: e.herramientas_usadas,
          uso: e.uso,
          motivoFin: e.motivo_fin,
        });
        break;
      case 'error':
        this.terminar({ rol: 'error', texto: e.detalle });
        break;
    }
  }

  private terminar(final: Mensaje): void {
    this.editarUltimo(() => ({ ...final, enVivo: false }));
    this.cargando.set(false);
    this.suscripcion = null;
  }

  private ultimo(): Mensaje | undefined {
    return this.mensajes().at(-1);
  }

  private editarUltimo(cambio: (m: Mensaje) => Mensaje): void {
    this.mensajes.update((lista) => (lista.length ? [...lista.slice(0, -1), cambio(lista[lista.length - 1])] : lista));
  }

  private agregar(mensaje: Mensaje): void {
    this.mensajes.update((lista) => [...lista, mensaje]);
  }
}

function cargar(): Guardado {
  try {
    const g = JSON.parse(localStorage.getItem(CLAVE) ?? 'null');
    if (g && Array.isArray(g.mensajes)) return { mensajes: g.mensajes, conversacionId: g.conversacionId ?? null };
  } catch {
    // Dato corrupto: se empieza de cero.
  }
  return { mensajes: [], conversacionId: null };
}

function guardar(g: Guardado): void {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(g));
  } catch {
    // Sin almacenamiento disponible: la conversación dura solo esta sesión.
  }
}
