import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { SwUpdate, VersionReadyEvent } from '@angular/service-worker';
import { filter } from 'rxjs';

import { ApiService, ESTATICO, Salud, VERSION_API_MINIMA } from './core/api.service';
import { ChatStore } from './core/chat.store';
import { TemaService } from './core/tema.service';
import { Buscador } from './shared/buscador';
import { PanelAccesibilidad } from './shared/panel-accesibilidad';
import { ClaudeLogo } from './shared/claude-logo';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ClaudeLogo, Buscador, PanelAccesibilidad],
  templateUrl: './app.html',
})
export class App {
  private readonly api = inject(ApiService);
  protected readonly tema = inject(TemaService);
  /** Para que el logo "piense" mientras el asistente responde. */
  protected readonly chat = inject(ChatStore);

  /** true cuando el service worker ya descargó una versión nueva de la app. */
  protected readonly hayVersionNueva = signal(false);

  /** null = cargando, false = el back no responde. */
  protected readonly salud = signal<Salud | null | false>(null);
  /** El back responde, pero con una versión anterior: quedó abierto un proceso viejo. */
  protected readonly backAntiguo = computed(() => {
    const s = this.salud();
    return !ESTATICO && !!s && (s.version_api ?? 1) < VERSION_API_MINIMA;
  });

  constructor() {
    this.comprobar();
    const sw = inject(SwUpdate);
    if (sw.isEnabled) {
      sw.versionUpdates
        .pipe(filter((e): e is VersionReadyEvent => e.type === 'VERSION_READY'))
        .subscribe(() => this.hayVersionNueva.set(true));
    }
  }

  actualizar(): void {
    location.reload();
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
