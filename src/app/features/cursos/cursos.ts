import { Component, ElementRef, HostListener, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { ApiService, Curso, ESTATICO, LeccionResumen, mensajeDeError } from '../../core/api.service';
import { ChatStore } from '../../core/chat.store';
import { GRUPOS, Grupo, infoCurso } from '../../core/cursos.meta';
import { ProgresoService } from '../../core/progreso.service';

interface Seccion {
  grupo: Grupo;
  titulo: string;
  color: string;
  cursos: Curso[];
}

/** Portada: tarjetas de cursos agrupadas con su progreso. Al hacer clic, la tarjeta se gira y muestra sus lecciones. */
@Component({
  selector: 'app-cursos',
  imports: [RouterLink],
  template: `
    <div class="portada">
      <section class="intro">
        <h1>Cursos</h1>
        <p>Tus apuntes de Anthropic Academy. Haz clic en un curso para ver sus lecciones, o pulsa <kbd>/</kbd> para buscar.</p>
      </section>

      @if (progreso.ultima(); as u) {
        <a class="continuar" [routerLink]="['/curso', u.curso, 'leccion', u.numero]">
          <small>Continuar donde quedaste</small>
          <strong>{{ u.numero }}. {{ u.titulo }}</strong>
          <span>{{ u.curso }}</span>
          <span class="flecha" aria-hidden="true">→</span>
        </a>
      }

      @if (error(); as e) {
        <div class="alerta con-accion">
          <span>{{ e }}</span>
          <button type="button" class="secundario" (click)="cargar()">Reintentar</button>
        </div>
      } @else if (!cargado()) {
        <h2 class="titulo-seccion"><span class="esq esq-texto"></span></h2>
        <div class="rejilla" aria-busy="true" aria-label="Cargando cursos">
          @for (i of [1, 2, 3, 4, 5, 6]; track i) {
            <div class="tarjeta esqueleto"><div class="esq esq-banda"></div><div class="esq esq-linea"></div><div class="esq esq-linea corta"></div></div>
          }
        </div>
      }

      @for (s of secciones(); track s.grupo) {
        <section>
          <h2 class="titulo-seccion">{{ s.titulo }}</h2>
          <div class="rejilla">
            @for (c of s.cursos; track c.curso) {
              <div class="tarjeta" [class.girada]="girada() === c.curso" [style.--color]="s.color" [attr.data-curso]="c.curso">
                <div class="interior">
                  <!-- Frente -->
                  <button type="button" class="cara frente" [inert]="girada() === c.curso" (click)="girar(c.curso)"
                          [attr.aria-label]="'Ver lecciones de ' + c.curso">
                    <div class="banda">
                      <span class="insignia" aria-hidden="true">
                        <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
                          @switch (s.grupo) {
                            @case ('fundamentos') { <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z" /> }
                            @case ('claude-code') { <path d="M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14" /> }
                            @case ('api') { <path d="M8 4c-2 0-2 2-2 4s-2 4-2 4 2 2 2 4 0 4 2 4M16 4c2 0 2 2 2 4s2 4 2 4-2 2-2 4 0 4-2 4" /> }
                            @case ('mcp') { <circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="6" r="2.5" /><circle cx="18" cy="18" r="2.5" /><path d="M8.3 11l7.4-3.8M8.3 13l7.4 3.8" /> }
                            @default { <path d="M5 4h10l4 4v12H5zM14 4v5h5" /> }
                          }
                        </svg>
                      </span>
                      @if (progreso.leidas(c.curso) === c.lecciones) {
                        <span class="completo">✓ Completado</span>
                      }
                    </div>
                    <div class="pie">
                      <h3>{{ c.curso }}</h3>
                      <p>{{ descripcion(c.curso) }}</p>
                      <div class="avance">
                        <small>{{ progreso.leidas(c.curso) }}/{{ c.lecciones }} leídas</small>
                        <div class="medidor" role="progressbar" [attr.aria-valuenow]="progreso.leidas(c.curso)"
                             aria-valuemin="0" [attr.aria-valuemax]="c.lecciones" [attr.aria-label]="'Progreso de ' + c.curso">
                          <div [style.width.%]="(progreso.leidas(c.curso) / c.lecciones) * 100"></div>
                        </div>
                      </div>
                    </div>
                  </button>

                  <!-- Dorso -->
                  <div class="cara dorso" [inert]="girada() !== c.curso">
                    <header>
                      <h3>{{ c.curso }}</h3>
                      <button type="button" class="girar" (click)="girada.set(null)" aria-label="Volver al frente">↺</button>
                    </header>
                    <ol class="lista-lecciones">
                      @for (l of lecciones()[c.curso] ?? []; track l.numero) {
                        <li [class.leida]="progreso.esLeida(c.curso, l.numero)">
                          <a [routerLink]="['/curso', c.curso, 'leccion', l.numero]">
                            <span class="check" aria-hidden="true">{{ progreso.esLeida(c.curso, l.numero) ? '✓' : l.numero + '.' }}</span>
                            {{ l.titulo }}
                            @if (progreso.esLeida(c.curso, l.numero)) { <span class="sr-only">(leída)</span> }
                          </a>
                        </li>
                      } @empty {
                        @for (i of [1, 2, 3, 4, 5]; track i) {
                          <li><span class="esq esq-linea"></span></li>
                        }
                      }
                    </ol>
                    @if (!estatico) {
                      <button type="button" class="secundario" (click)="preguntarSobre(c.curso)">Preguntar sobre este curso</button>
                    }
                  </div>
                </div>
              </div>
            }
          </div>
        </section>
      }
    </div>
  `,
})
export class CursosPagina {
  private readonly api = inject(ApiService);
  private readonly chat = inject(ChatStore);
  private readonly router = inject(Router);
  protected readonly progreso = inject(ProgresoService);

  protected readonly estatico = ESTATICO;
  /** ?curso=... (desde el buscador): gira la tarjeta de ese curso y la muestra. */
  readonly curso = input<string>();
  readonly cursos = signal<Curso[]>([]);
  readonly cargado = signal(false);
  readonly girada = signal<string | null>(null);
  readonly lecciones = signal<Partial<Record<string, LeccionResumen[]>>>({});
  readonly error = signal<string | null>(null);

  /** Cursos agrupados en el orden de GRUPOS. */
  readonly secciones = computed<Seccion[]>(() =>
    (Object.keys(GRUPOS) as Grupo[])
      .map((grupo) => ({
        grupo,
        ...GRUPOS[grupo],
        cursos: this.cursos().filter((c) => infoCurso(c.curso).grupo === grupo),
      }))
      .filter((s) => s.cursos.length > 0),
  );

  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    this.cargar();
    effect(() => {
      const curso = this.curso();
      const existe = this.cursos().some((c) => c.curso === curso);
      if (!curso || !existe) return;
      untracked(() => this.girar(curso));
      setTimeout(() =>
        this.el.nativeElement
          .querySelector(`[data-curso="${CSS.escape(curso)}"]`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
      );
    });
  }

  cargar(): void {
    this.error.set(null);
    this.cargado.set(false);
    this.api.cursos().subscribe({
      next: (c) => {
        this.cursos.set(c);
        this.cargado.set(true);
      },
      error: (e) => this.error.set(mensajeDeError(e)),
    });
  }

  descripcion(curso: string): string {
    return infoCurso(curso).descripcion;
  }

  /** Gira la tarjeta (solo una a la vez) y carga sus lecciones la primera vez. */
  girar(curso: string): void {
    this.girada.set(curso);
    if (this.lecciones()[curso]) return;
    this.api.lecciones(curso).subscribe({
      next: (l) => this.lecciones.update((m) => ({ ...m, [curso]: l })),
      error: (e) => this.error.set(mensajeDeError(e)),
    });
  }

  /** Esc devuelve al frente la tarjeta girada. */
  @HostListener('document:keydown.escape')
  alEscape(): void {
    this.girada.set(null);
  }

  preguntarSobre(curso: string): void {
    this.chat.enviar(`¿Cuáles son las ideas principales del curso "${curso}"?`);
    this.router.navigateByUrl('/preguntar');
  }
}
