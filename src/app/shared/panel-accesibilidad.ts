import { Component, ElementRef, HostListener, inject, signal, viewChild } from '@angular/core';

import { AccesibilidadService, Ajustes, ESCALAS_TEXTO } from '../core/accesibilidad.service';

type Interruptor = Exclude<keyof Ajustes, 'texto'>;

/**
 * Botón y panel de accesibilidad de la cabecera (Alt+A). Cada opción es un botón con
 * aria-pressed, el panel se cierra con Esc o al hacer clic fuera y el foco vuelve al botón.
 */
@Component({
  selector: 'app-panel-accesibilidad',
  host: { class: 'accesibilidad' },
  template: `
    <button #boton type="button" class="boton-a11y" (click)="alternarPanel()"
            [attr.aria-expanded]="abierto()" aria-controls="panel-accesibilidad"
            aria-label="Accesibilidad (Alt+A)" title="Accesibilidad (Alt+A)">
      <!-- Persona en silla de ruedas (símbolo internacional de accesibilidad), dibujo propio. -->
      <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" fill="none" stroke="currentColor"
           stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="10" cy="3.6" r="1.9" fill="currentColor" stroke="none" />
        <path d="M10 7v6.5h6l2.6 5.5" />
        <path d="M10 10h5" />
        <path d="M7.2 10.6a5.6 5.6 0 1 0 7.9 6.8" />
      </svg>
      @if (a11y.activos()) {
        <span class="punto" aria-hidden="true"></span>
      }
    </button>

    @if (abierto()) {
      <section #panel id="panel-accesibilidad" class="panel-a11y" role="dialog" aria-labelledby="titulo-a11y" tabindex="-1">
        <header>
          <h2 id="titulo-a11y">Accesibilidad</h2>
          <button type="button" class="cerrar" (click)="cerrar()" aria-label="Cerrar el panel de accesibilidad">✕</button>
        </header>
        <div class="opciones">
          @for (o of opciones; track o.clave) {
            <button type="button" class="opcion" [attr.aria-pressed]="a11y.ajustes()[o.clave]" (click)="a11y.alternar(o.clave)">
              <span class="icono" aria-hidden="true">{{ o.icono }}</span>
              <span>{{ o.nombre }}</span>
              <small>{{ o.detalle }}</small>
            </button>
          }
          <button type="button" class="opcion" [attr.aria-pressed]="a11y.ajustes().texto > 0" (click)="a11y.siguienteTamano()"
                  [attr.aria-label]="'Agrandar texto. Ahora: ' + tamano()">
            <span class="icono" aria-hidden="true">tT</span>
            <span>Agrandar texto</span>
            <small>{{ tamano() }} · clic para cambiar</small>
          </button>
        </div>
        <footer>
          <button type="button" class="secundario" (click)="a11y.restablecer()" [disabled]="!a11y.activos()">Restablecer todo</button>
          <small>Se guarda en este navegador.</small>
        </footer>
      </section>
    }
  `,
})
export class PanelAccesibilidad {
  protected readonly a11y = inject(AccesibilidadService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly boton = viewChild.required<ElementRef<HTMLButtonElement>>('boton');
  private readonly panel = viewChild<ElementRef<HTMLElement>>('panel');

  readonly abierto = signal(false);

  protected readonly opciones: { clave: Interruptor; nombre: string; detalle: string; icono: string }[] = [
    { clave: 'contraste', nombre: 'Contraste alto', detalle: 'Colores más marcados', icono: '◐' },
    { clave: 'enlaces', nombre: 'Resaltar enlaces', detalle: 'Subrayados y recuadrados', icono: '🔗' },
    { clave: 'espaciado', nombre: 'Espaciado de texto', detalle: 'Más aire entre letras y líneas', icono: '↔' },
    { clave: 'fuenteLegible', nombre: 'Letra legible', detalle: 'Sin serifas, ayuda con la dislexia', icono: 'Aa' },
    { clave: 'sinAnimaciones', nombre: 'Detener animaciones', detalle: 'Logo, tarjetas y efectos quietos', icono: '⏸' },
    { clave: 'sinImagenes', nombre: 'Ocultar imágenes', detalle: 'Quita íconos decorativos', icono: '🖼' },
  ];

  tamano(): string {
    const n = this.a11y.ajustes().texto;
    return n === 0 ? 'normal' : `+${Math.round((ESCALAS_TEXTO[n] - 1) * 100)} %`;
  }

  alternarPanel(): void {
    if (this.abierto()) this.cerrar();
    else this.abrir();
  }

  abrir(): void {
    this.abierto.set(true);
    setTimeout(() => this.panel()?.nativeElement.querySelector<HTMLElement>('.opcion')?.focus());
  }

  cerrar(devolverFoco = true): void {
    if (!this.abierto()) return;
    this.abierto.set(false);
    if (devolverFoco) this.boton().nativeElement.focus();
  }

  @HostListener('document:keydown', ['$event'])
  teclas(evento: KeyboardEvent): void {
    if (evento.altKey && !evento.ctrlKey && !evento.metaKey && evento.key.toLowerCase() === 'a') {
      evento.preventDefault();
      this.alternarPanel();
    } else if (evento.key === 'Escape' && this.abierto()) {
      evento.stopImmediatePropagation();
      this.cerrar();
    }
  }

  @HostListener('document:click', ['$event'])
  clicFuera(evento: MouseEvent): void {
    if (this.abierto() && !this.host.nativeElement.contains(evento.target as Node)) this.cerrar(false);
  }
}
