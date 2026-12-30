import {
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Subscription, forkJoin } from 'rxjs';

import { ApiService, ESTATICO, Leccion, LeccionResumen, mensajeDeError } from '../../core/api.service';
import { ChatStore } from '../../core/chat.store';
import { ProgresoService } from '../../core/progreso.service';
import { formatearNota } from '../../shared/formato-nota';
import { Texto, terminosDe } from '../../shared/resaltar';

/**
 * Lectura de una lección: texto con formato, índice de secciones, progreso de lectura,
 * anterior/siguiente con títulos y atajos de teclado (← → Esc).
 * Parámetros desde la ruta /curso/:curso/leccion/:numero y ?q= para resaltar una búsqueda.
 */
@Component({
  selector: 'app-leccion',
  imports: [RouterLink, Texto],
  template: `
    <div class="barra-lectura" [style.width.%]="avance() * 100" aria-hidden="true"></div>

    <div class="leccion">
      <header class="barra">
        <a [routerLink]="['/']" class="enlace">← Cursos</a>
        @if (leccion(); as l) {
          <div class="acciones">
            <button type="button" class="secundario" [class.hecho]="leida()" (click)="alternarLeida(l)"
                    [attr.aria-pressed]="leida()">
              {{ leida() ? '✓ Leída' : 'Marcar como leída' }}
            </button>
            @if (!estatico) {
              <button type="button" class="secundario" (click)="preguntarSobre(l)">Preguntar sobre esta lección</button>
            }
          </div>
        }
      </header>

      @if (error(); as e) {
        <div class="alerta con-accion">
          <span>{{ e }}</span>
          <button type="button" class="secundario" (click)="recargar()">Reintentar</button>
        </div>
      } @else if (leccion(); as l) {
        <div class="disposicion">
          <article class="contenido-leccion">
            <small class="migas">{{ l.curso }} · Lección {{ l.numero }} de {{ total() }}</small>
            <h1>{{ l.titulo }}</h1>

            @for (b of bloques(); track $index) {
              @switch (b.tipo) {
                @case ('h2') { <h2 [id]="b.id"><app-texto [texto]="b.texto" [terminos]="terminos()" /></h2> }
                @case ('h3') { <h3><app-texto [texto]="b.texto" [terminos]="terminos()" /></h3> }
                @case ('p') { <p><app-texto [texto]="b.texto" [terminos]="terminos()" /></p> }
                @case ('code') {
                  <div class="codigo">
                    <pre><code><app-texto [texto]="b.lineas.join('\\n')" [terminos]="terminos()" /></code></pre>
                    <button type="button" class="copiar" (click)="copiar(b.lineas.join('\\n'), $index)"
                            [attr.aria-label]="'Copiar: ' + b.lineas[0]">
                      {{ copiado() === $index ? '✓ Copiado' : 'Copiar' }}
                    </button>
                  </div>
                }
                @case ('ul') {
                  <ul>
                    @for (it of b.items; track $index) {
                      <li>
                        <app-texto [texto]="it.texto" [terminos]="terminos()" />
                        @if (it.hijos.length) {
                          <ul>@for (h of it.hijos; track $index) {<li><app-texto [texto]="h" [terminos]="terminos()" /></li>}</ul>
                        }
                      </li>
                    }
                  </ul>
                }
                @case ('ol') {
                  <ol [start]="b.inicio">
                    @for (it of b.items; track $index) {
                      <li>
                        <app-texto [texto]="it.texto" [terminos]="terminos()" />
                        @if (it.hijos.length) {
                          <ul>@for (h of it.hijos; track $index) {<li><app-texto [texto]="h" [terminos]="terminos()" /></li>}</ul>
                        }
                      </li>
                    }
                  </ol>
                }
              }
            }

            <nav class="navegacion" aria-label="Lecciones del curso">
              @if (anterior(); as a) {
                <a class="paso" [routerLink]="['/curso', l.curso, 'leccion', a.numero]">
                  <small>← Anterior</small><span>{{ a.numero }}. {{ a.titulo }}</span>
                </a>
              } @else {
                <span></span>
              }
              @if (siguiente(); as s) {
                <a class="paso siguiente" [routerLink]="['/curso', l.curso, 'leccion', s.numero]">
                  <small>Siguiente →</small><span>{{ s.numero }}. {{ s.titulo }}</span>
                </a>
              } @else {
                <a class="paso siguiente" [routerLink]="['/']"><small>Fin del curso 🎉</small><span>Volver a los cursos</span></a>
              }
            </nav>
            <p class="atajos">Atajos: ← → para cambiar de lección · Esc para volver a los cursos</p>
          </article>

          @if (indice().length > 1) {
            <aside class="indice" aria-label="En esta lección">
              <h2>En esta lección</h2>
              @for (h of indice(); track h.id) {
                <button type="button" class="enlace" (click)="irA(h.id)">{{ h.texto }}</button>
              }
            </aside>
          }
        </div>
      } @else {
        <div class="esqueleto-leccion" aria-busy="true" aria-label="Cargando lección">
          <div class="esq esq-titulo"></div>
          @for (i of [1, 2, 3, 4, 5, 6]; track i) {
            <div class="esq esq-linea"></div>
          }
        </div>
      }
    </div>
  `,
})
export class LeccionPagina {
  private readonly api = inject(ApiService);
  private readonly chat = inject(ChatStore);
  private readonly progreso = inject(ProgresoService);
  private readonly router = inject(Router);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);

  readonly curso = input.required<string>();
  readonly numero = input.required<string>();
  /** Búsqueda que trajo hasta aquí (?q=...): se resalta en el texto. */
  readonly q = input<string>();

  protected readonly estatico = ESTATICO;
  readonly leccion = signal<Leccion | null>(null);
  readonly lista = signal<LeccionResumen[]>([]);
  readonly error = signal<string | null>(null);
  readonly avance = signal(0);
  readonly copiado = signal<number | null>(null);
  private readonly intento = signal(0);

  readonly bloques = computed(() => formatearNota(this.leccion()?.texto ?? ''));
  readonly indice = computed(() => this.bloques().flatMap((b) => (b.tipo === 'h2' ? [b] : [])));
  readonly terminos = computed(() => terminosDe(this.q()));
  readonly total = computed(() => this.lista().length || '…');
  readonly leida = computed(() => {
    const l = this.leccion();
    return !!l && this.progreso.esLeida(l.curso, l.numero);
  });
  private readonly posicion = computed(() => this.lista().findIndex((x) => x.numero === this.leccion()?.numero));
  readonly anterior = computed(() => (this.posicion() > 0 ? this.lista()[this.posicion() - 1] : null));
  readonly siguiente = computed(() => {
    const p = this.posicion();
    return p >= 0 && p < this.lista().length - 1 ? this.lista()[p + 1] : null;
  });

  private contenedor: HTMLElement | null = null;

  constructor() {
    effect((alLimpiar) => {
      const curso = this.curso();
      const numero = Number(this.numero());
      this.intento();
      const carga = untracked(() => this.cargar(curso, numero));
      // Al cambiar de lección o salir se descarta la carga pendiente: si llega tarde, no reemplaza a la actual.
      alLimpiar(() => carga.unsubscribe());
    });

    afterNextRender(() => {
      this.contenedor = this.el.nativeElement.closest('.principal');
      const alDesplazar = () => this.medirAvance();
      this.contenedor?.addEventListener('scroll', alDesplazar, { passive: true });
      this.destroyRef.onDestroy(() => this.contenedor?.removeEventListener('scroll', alDesplazar));
    });
  }

  private cargar(curso: string, numero: number): Subscription {
    this.leccion.set(null);
    this.error.set(null);
    this.avance.set(0);
    this.contenedor?.scrollTo({ top: 0 });
    return forkJoin({ leccion: this.api.leccion(curso, numero), lista: this.api.lecciones(curso) }).subscribe({
      next: ({ leccion, lista }) => {
        this.lista.set(lista);
        this.leccion.set(leccion);
        this.progreso.registrarVisita({ curso: leccion.curso, numero: leccion.numero, titulo: leccion.titulo });
        // Tras dibujar: ir a la primera coincidencia de la búsqueda y medir si ya cabe entera.
        setTimeout(() => {
          this.el.nativeElement.querySelector('mark')?.scrollIntoView({ block: 'center' });
          this.medirAvance();
        });
      },
      error: (e) => this.error.set(mensajeDeError(e)),
    });
  }

  /** Avance de lectura (0 a 1). Al llegar casi al final, la lección se marca como leída. */
  private medirAvance(): void {
    const c = this.contenedor;
    const l = this.leccion();
    if (!c || !l) return;
    const recorrido = c.scrollHeight - c.clientHeight;
    const avance = recorrido <= 0 ? 1 : Math.min(c.scrollTop / recorrido, 1);
    this.avance.set(avance);
    if (avance >= 0.95 && !this.leida()) this.progreso.marcar(l.curso, l.numero);
  }

  recargar(): void {
    this.intento.update((n) => n + 1);
  }

  alternarLeida(l: Leccion): void {
    this.progreso.marcar(l.curso, l.numero, !this.leida());
  }

  irA(id: string): void {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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

  preguntarSobre(l: Leccion): void {
    this.chat.enviar(`Resúmeme la lección ${l.numero} "${l.titulo}" del curso "${l.curso}".`);
    this.router.navigateByUrl('/preguntar');
  }

  @HostListener('document:keydown', ['$event'])
  atajos(evento: KeyboardEvent): void {
    const destino = evento.target as HTMLElement | null;
    if (evento.ctrlKey || evento.metaKey || evento.altKey) return;
    if (destino?.closest('input, textarea, select, [contenteditable="true"], .buscador-global, .accesibilidad')) return;
    const l = this.leccion();
    if (!l) return;
    const anterior = this.anterior();
    const siguiente = this.siguiente();
    if (evento.key === 'ArrowLeft' && anterior) this.router.navigate(['/curso', l.curso, 'leccion', anterior.numero]);
    else if (evento.key === 'ArrowRight' && siguiente) this.router.navigate(['/curso', l.curso, 'leccion', siguiente.numero]);
    else if (evento.key === 'Escape') this.router.navigateByUrl('/');
  }
}
