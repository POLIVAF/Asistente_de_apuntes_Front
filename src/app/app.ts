import { Component, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { ApiService, Salud } from './core/api.service';
import { ClaudeLogo } from './shared/claude-logo';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ClaudeLogo],
  templateUrl: './app.html',
})
export class App {
  private readonly api = inject(ApiService);

  /** null = cargando, false = el back no responde. */
  protected readonly salud = signal<Salud | null | false>(null);

  constructor() {
    this.api.salud().subscribe({
      next: (s) => this.salud.set(s),
      error: () => this.salud.set(false),
    });
  }
}
