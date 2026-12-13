import { Component, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { ApiService, Salud } from './core/api.service';
import { Buscador } from './shared/buscador';
import { ClaudeLogo } from './shared/claude-logo';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ClaudeLogo, Buscador],
  templateUrl: './app.html',
})
export class App {
  private readonly api = inject(ApiService);

  /** null = cargando, false = el back no responde. */
  protected readonly salud = signal<Salud | null | false>(null);

  constructor() {
    this.comprobar();
  }

  comprobar(): void {
    this.salud.set(null);
    this.api.salud().subscribe({
      next: (s) => this.salud.set(s),
      error: () => this.salud.set(false),
    });
  }

  /** Enlace "Saltar al contenido": lleva el foco al contenido sin cambiar la ruta (las rutas usan # en Pages). */
  saltarAlContenido(evento: Event): void {
    evento.preventDefault();
    document.getElementById('contenido')?.focus();
  }
}
