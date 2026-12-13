import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { ApiService, ESTATICO, Curso, LeccionResumen, ResultadoBusqueda, mensajeDeError } from '../../core/api.service';
import { ChatStore } from '../../core/chat.store';
import { GRUPOS, Grupo, infoCurso } from '../../core/cursos.meta';

interface Seccion {
  grupo: Grupo;
  titulo: string;
  color: string;
  cursos: Curso[];
}

/** Portada: tarjetas de cursos agrupadas. Al hacer clic, la tarjeta se gira y muestra sus lecciones. */
@Component({
  selector: 'app-cursos',
  imports: [FormsModule, RouterLink],
  template: `
    <div class="portada">
      <section class="intro">
        <h1>Cursos</h1>
        <p>Tus apuntes de Anthropic Academy. Haz clic en un curso para ver sus lecciones.</p>
        <form class="buscador" (ngSubmit)="buscar()">
          <input name="q" [(ngModel)]="consulta" placeholder="Buscar en los apuntes…" aria-label="Buscar en los apuntes" />
          <button type="submit" [disabled]="!consulta.trim()">Buscar</button>
        </form>
      </section>

      @if (resultados(); as lista) {
        <section class="resultados">
          <header>
            <h2>Resultados para "{{ ultimaConsulta }}" ({{ lista.length }})</h2>
            <button class="enlace" type="button" (click)="resultados.set(null)">Cerrar</button>
          </header>
          @for (r of lista; track r.curso + r.leccion) {
            <a class="resultado" [routerLink]="['/curso', r.curso, 'leccion', r.leccion]">
              <strong>{{ r.titulo }}</strong>
              <small>{{ r.curso }} · Lección {{ r.leccion }}</small>
              <span>{{ r.extracto }}…</span>
            </a>
          } @empty {
            <p class="vacio">Sin resultados.</p>
          }
        </section>
      }

      @if (error()) {
        <p class="alerta">{{ error() }}</p>
      }

      @for (s of secciones(); track s.grupo) {
        <section>
          <h2 class="titulo-seccion">{{ s.titulo }}</h2>
          <div class="rejilla">
            @for (c of s.cursos; track c.curso) {
              <div class="tarjeta" [class.girada]="girada() === c.curso" [style.--color]="s.color">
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
                    </div>
                    <div class="pie">
                      <h3>{{ c.curso }}</h3>
                      <p>{{ descripcion(c.curso) }}</p>
                      <small>{{ c.lecciones }} lecciones</small>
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
                        <li><a [routerLink]="['/curso', c.curso, 'leccion', l.numero]">{{ l.numero }}. {{ l.titulo }}</a></li>
                      } @empty {
                        <li class="vacio">Cargando…</li>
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

  readonly cursos = signal<Curso[]>([]);
  readonly girada = signal<string | null>(null);
  readonly lecciones = signal<Partial<Record<string, LeccionResumen[]>>>({});
  readonly resultados = signal<ResultadoBusqueda[] | null>(null);
  readonly error = signal<string | null>(null);
  protected readonly estatico = ESTATICO;
  consulta = '';
  ultimaConsulta = '';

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

  constructor() {
    this.api.cursos().subscribe({
      next: (c) => this.cursos.set(c),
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

  buscar(): void {
    const q = this.consulta.trim();
    if (!q) return;
    this.ultimaConsulta = q;
    this.api.buscar(q).subscribe({
      next: (r) => this.resultados.set(r),
      error: (e) => this.error.set(mensajeDeError(e)),
    });
  }

  preguntarSobre(curso: string): void {
    this.chat.enviar(`¿Cuáles son las ideas principales del curso "${curso}"?`);
    this.router.navigateByUrl('/preguntar');
  }
}
