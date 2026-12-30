import { Component, ElementRef, effect, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { ESTATICO } from '../../core/api.service';
import { ChatStore } from '../../core/chat.store';
import { enlazarCitas } from '../../shared/citas';
import { ClaudeLogo } from '../../shared/claude-logo';
import { MarkdownPipe } from '../../shared/markdown.pipe';

/** Conversación con el asistente: preguntas sobre los apuntes. */
@Component({
  selector: 'app-chat',
  imports: [FormsModule, MarkdownPipe, ClaudeLogo],
  template: `
    <div class="chat">
      <header class="barra">
        <h1>Pregúntale a tus apuntes</h1>
        <button type="button" class="secundario" (click)="store.nueva()" [disabled]="store.vacia()">
          Nueva conversación
        </button>
      </header>

      @if (estatico) {
        <p class="alerta">
          Esta es la versión publicada en GitHub Pages: puedes ver y buscar los apuntes, pero el chat con Claude
          solo funciona en la versión local, con el back levantado.
        </p>
      }

      <div class="mensajes" #lista aria-live="polite" (click)="abrirCita($event)">
        @if (store.vacia()) {
          <div class="bienvenida">
            <p>Pregunta lo que quieras sobre los cursos. El asistente busca en tus notas y cita la lección.</p>
            <div class="sugerencias">
              @for (s of sugerencias; track s) {
                <button type="button" (click)="store.enviar(s)" [disabled]="estatico">{{ s }}</button>
              }
            </div>
          </div>
        }

        @for (m of store.mensajes(); track $index) {
          <article class="mensaje" [class]="m.rol" [class.en-vivo]="m.enVivo">
            @if (m.rol === 'asistente') {
              @if (m.enVivo && !m.texto) {
                <p class="pensando">
                  <app-claude-logo [tamano]="18" [pensando]="true" />
                  {{ m.herramientas?.length ? 'Leyendo tus apuntes…' : 'Buscando en tus apuntes…' }}
                </p>
              } @else {
                <div class="contenido" [innerHTML]="citas(m.texto) | markdown"></div>
              }
              <footer>
                @for (h of m.herramientas; track $index) {
                  <span class="chip" [class.fallo]="h.error" [title]="entrada(h.entrada)">{{ h.nombre }}</span>
                }
                @if (m.uso; as u) {
                  <span class="uso">{{ u.entrada + u.salida }} tokens · caché {{ u.cache_leida }}</span>
                }
                @if (m.motivoFin && m.motivoFin !== 'end_turn') {
                  <span class="chip fallo">{{ m.motivoFin }}</span>
                }
                @if (!m.enVivo && m.texto) {
                  <button type="button" class="enlace copiar-respuesta" (click)="copiar(m.texto, $index)">
                    {{ copiado() === $index ? '✓ Copiada' : 'Copiar respuesta' }}
                  </button>
                }
              </footer>
            } @else {
              <p>{{ m.texto }}</p>
            }
          </article>
        }
      </div>

      <form class="entrada" (ngSubmit)="enviar()">
        <textarea
          name="pregunta"
          [(ngModel)]="pregunta"
          rows="2"
          maxlength="4000"
          placeholder="Ej.: ¿Cuándo termina el bucle del agente?"
          aria-label="Pregunta"
          (keydown.enter)="enter($event)"
          [disabled]="estatico"
        ></textarea>
        @if (store.cargando()) {
          <button type="button" class="secundario" (click)="store.detener()">Detener</button>
        } @else {
          <button type="submit" [disabled]="estatico || !pregunta.trim()">Enviar</button>
        }
      </form>
    </div>
  `,
})
export class Chat {
  protected readonly store = inject(ChatStore);
  private readonly router = inject(Router);
  protected readonly citas = enlazarCitas;
  private readonly lista = viewChild.required<ElementRef<HTMLElement>>('lista');

  protected readonly estatico = ESTATICO;
  readonly copiado = signal<number | null>(null);
  pregunta = '';
  readonly sugerencias = [
    '¿Qué es MCP y para qué sirve?',
    '¿Cuándo termina el bucle del agente?',
    '¿En qué se diferencia una skill de un subagente?',
  ];

  constructor() {
    // Baja al último mensaje cada vez que llega uno nuevo.
    effect(() => {
      this.store.mensajes();
      this.store.cargando();
      // Solo si ya estaba abajo: así se puede subir a leer mientras la respuesta llega.
      const el = this.lista().nativeElement;
      const abajo = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
      queueMicrotask(() => {
        if (abajo) el.scrollTop = el.scrollHeight;
      });
    });
  }

  enviar(): void {
    // Mientras responde no se puede enviar: se conserva lo escrito.
    if (this.store.cargando()) return;
    this.store.enviar(this.pregunta);
    this.pregunta = '';
  }

  /** Enter envía; Shift+Enter hace salto de línea. */
  enter(evento: Event): void {
    if ((evento as KeyboardEvent).shiftKey) return;
    evento.preventDefault();
    this.enviar();
  }

  /** Los enlaces a lecciones dentro de una respuesta se abren con el router, sin recargar la página. */
  abrirCita(evento: MouseEvent): void {
    const enlace = (evento.target as HTMLElement).closest('a');
    const destino = enlace?.getAttribute('href');
    if (destino?.startsWith('/curso/')) {
      evento.preventDefault();
      this.router.navigateByUrl(destino);
    }
  }

  async copiar(texto: string, indice: number): Promise<void> {
    try {
      await navigator.clipboard.writeText(texto);
      this.copiado.set(indice);
      setTimeout(() => this.copiado.set(null), 1500);
    } catch {
      // Sin permiso de portapapeles: no se hace nada.
    }
  }

  entrada(e: Record<string, unknown>): string {
    return JSON.stringify(e);
  }
}
