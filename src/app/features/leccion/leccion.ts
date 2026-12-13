import { Component, inject, input, signal, effect } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { ApiService, ESTATICO, Leccion, mensajeDeError } from '../../core/api.service';
import { ChatStore } from '../../core/chat.store';

/** Muestra el texto de una lección. Los parámetros llegan desde la ruta /curso/:curso/leccion/:numero. */
@Component({
  selector: 'app-leccion',
  imports: [RouterLink],
  template: `
    <div class="leccion">
      <header class="barra">
        <a [routerLink]="['/']" class="enlace">← Volver a los cursos</a>
        @if (!estatico && leccion(); as l) {
          <button type="button" class="secundario" (click)="preguntarSobre(l)">Preguntar sobre esta lección</button>
        }
      </header>

      @if (error()) {
        <p class="alerta">{{ error() }}</p>
      } @else if (leccion(); as l) {
        <small class="migas">{{ l.curso }} · Lección {{ l.numero }}</small>
        <h1>{{ l.titulo }}</h1>
        <pre class="nota">{{ l.texto }}</pre>
        <nav class="navegacion">
          @if (l.numero > 1) {
            <a [routerLink]="['/curso', l.curso, 'leccion', l.numero - 1]">← Anterior</a>
          }
          <a [routerLink]="['/curso', l.curso, 'leccion', l.numero + 1]">Siguiente →</a>
        </nav>
      } @else {
        <p>Cargando…</p>
      }
    </div>
  `,
})
export class LeccionPagina {
  private readonly api = inject(ApiService);
  private readonly chat = inject(ChatStore);
  private readonly router = inject(Router);

  readonly curso = input.required<string>();
  readonly numero = input.required<string>();

  protected readonly estatico = ESTATICO;
  readonly leccion = signal<Leccion | null>(null);
  readonly error = signal<string | null>(null);

  constructor() {
    effect(() => {
      const curso = this.curso();
      const numero = Number(this.numero());
      this.leccion.set(null);
      this.error.set(null);
      this.api.leccion(curso, numero).subscribe({
        next: (l) => this.leccion.set(l),
        error: (e) => this.error.set(mensajeDeError(e)),
      });
    });
  }

  preguntarSobre(l: Leccion): void {
    this.chat.enviar(`Resúmeme la lección ${l.numero} "${l.titulo}" del curso "${l.curso}".`);
    this.router.navigateByUrl('/preguntar');
  }
}
