import { Component, ElementRef, HostListener, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { catchError, debounceTime, distinctUntilChanged, map, of, switchMap } from 'rxjs';

import { ApiService, Curso, ResultadoBusqueda, mensajeDeError } from '../core/api.service';
import { normalizar } from '../core/apuntes-estaticos';
import { Texto, terminosDe } from './resaltar';

/**
 * Buscador de la cabecera: busca mientras se escribe, resalta las coincidencias,
 * filtra por curso y se maneja con el teclado (/ o Ctrl+K, ↑ ↓, Enter, Esc).
 */
@Component({
  selector: 'app-buscador',
  imports: [FormsModule, Texto],
  host: { class: 'buscador-global' },
  template: `
    <div class="caja" role="combobox" [attr.aria-expanded]="abierto()" aria-haspopup="listbox">
      <span class="lupa" aria-hidden="true">⌕</span>
      <input #entrada type="search" placeholder="Buscar en los apuntes…" aria-label="Buscar en los apuntes"
             aria-controls="resultados-busqueda" autocomplete="off"
             [ngModel]="consulta()" (ngModelChange)="consulta.set($event); abierto.set(true)"
             (focus)="abierto.set(true)" (keydown)="teclas($event)" (beforeinput)="antesDeEscribir($event)" />
      <kbd title="También Ctrl+K fuera de la app de Claude">/</kbd>
    </div>

    <!-- Solo con palabras de búsqueda (3 letras o más): con "//" o "a" no hay nada que mostrar. -->
    @if (abierto() && terminos().length) {
      <div class="desplegable" id="resultados-busqueda" role="listbox">
        @if (cursosQueCoinciden().length) {
          <small class="grupo">Cursos</small>
          @for (c of cursosQueCoinciden(); track c.curso) {
            <button type="button" class="resultado curso" (click)="abrirCurso(c.curso)">
              <strong><app-texto [texto]="c.curso" [terminos]="terminos()" /></strong>
              <small>{{ c.lecciones }} lecciones · ver la tarjeta del curso</small>
            </button>
          }
          <small class="grupo">Lecciones</small>
        }
        <div class="filtro">
          <select [ngModel]="curso()" (ngModelChange)="curso.set($event)" aria-label="Buscar solo en un curso">
            <option value="">Buscar en todos los cursos</option>
            @for (c of cursos(); track c.curso) {
              <option [value]="c.curso">{{ c.curso }}</option>
            }
          </select>
          <span>{{ estado() }}</span>
        </div>
        @for (r of resultados(); track r.curso + r.leccion; let i = $index) {
          <button type="button" class="resultado" role="option" [class.activo]="i === activo()"
                  [attr.aria-selected]="i === activo()" (mouseenter)="activo.set(i)" (click)="abrir(r)">
            <strong><app-texto [texto]="r.titulo" [terminos]="terminos()" /></strong>
            <small>{{ r.curso }} · Lección {{ r.leccion }}</small>
            <span><app-texto [texto]="r.extracto + '…'" [terminos]="terminos()" /></span>
          </button>
        }
      </div>
    }
  `,
})
export class Buscador {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly entrada = viewChild.required<ElementRef<HTMLInputElement>>('entrada');

  readonly consulta = signal('');
  readonly curso = signal('');
  readonly abierto = signal(false);
  readonly activo = signal(0);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  readonly cursos = signal<Curso[]>([]);
  readonly resultados = signal<ResultadoBusqueda[]>([]);
  /** Búsqueda a la que corresponden los resultados que se muestran. */
  private resultadosDe = '';
  /** Búsqueda en la que se pulsó Enter antes de que llegaran sus resultados. */
  private enterPendiente: string | null = null;
  /** Identifica la búsqueda escrita ahora: curso + texto. */
  private readonly clave = computed(() => claveDe(this.consulta().trim(), this.curso()));
  readonly terminos = computed(() => terminosDe(this.consulta()));
  /** Cursos cuyo nombre contiene todas las palabras buscadas (por ejemplo "mcp" o "agent skills"). */
  readonly cursosQueCoinciden = computed(() => {
    const t = this.terminos();
    return this.cursos()
      .filter((c) => t.every((p) => normalizar(c.curso).includes(p)))
      .slice(0, 4);
  });
  readonly estado = computed(() => {
    if (this.error()) return this.error();
    if (this.cargando()) return 'Buscando…';
    const n = this.resultados().length;
    return n ? `${n} resultado${n === 1 ? '' : 's'}` : 'Sin resultados';
  });

  constructor() {
    this.cargarCursos();

    // Busca 250 ms después de la última tecla; una búsqueda nueva cancela la anterior.
    const filtros = computed(() => ({ q: this.consulta().trim(), curso: this.curso() }));
    toObservable(filtros)
      .pipe(
        debounceTime(250),
        distinctUntilChanged((a, b) => a.q === b.q && a.curso === b.curso),
        switchMap(({ q, curso }) => {
          const clave = claveDe(q, curso);
          if (q.length < 2) return of({ clave, lista: [] as ResultadoBusqueda[], error: null });
          // El back no respondía al abrir la página: se piden de nuevo para el filtro.
          if (!this.cursos().length) this.cargarCursos();
          this.cargando.set(true);
          return this.api.buscar(q, curso || undefined).pipe(
            map((lista) => ({ clave, lista, error: null as string | null })),
            catchError((e) => of({ clave, lista: [] as ResultadoBusqueda[], error: mensajeDeError(e) })),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe(({ clave, lista, error }) => {
        this.cargando.set(false);
        this.error.set(error);
        this.resultados.set(lista);
        this.activo.set(0);
        this.resultadosDe = clave;
        if (this.enterPendiente !== clave) return;
        this.enterPendiente = null;
        if (lista.length && this.abierto() && this.clave() === clave) this.abrir(lista[0]);
      });
  }

  private cargarCursos(): void {
    // Si falla no se avisa aquí: la búsqueda muestra su propio error y la siguiente lo reintenta.
    this.api.cursos().subscribe({ next: (c) => this.cursos.set(c), error: () => {} });
  }

  /** Lleva a la portada con la tarjeta de ese curso girada. */
  abrirCurso(curso: string): void {
    this.abierto.set(false);
    this.entrada().nativeElement.blur();
    this.router.navigate(['/'], { queryParams: { curso } });
  }

  abrir(r: ResultadoBusqueda): void {
    this.abierto.set(false);
    this.entrada().nativeElement.blur();
    this.router.navigate(['/curso', r.curso, 'leccion', r.leccion], { queryParams: { q: this.consulta().trim() } });
  }

  teclas(evento: KeyboardEvent): void {
    const total = this.resultados().length;
    if (evento.key === 'ArrowDown' && total) {
      evento.preventDefault();
      this.activo.update((i) => (i + 1) % total);
    } else if (evento.key === 'ArrowUp' && total) {
      evento.preventDefault();
      this.activo.update((i) => (i - 1 + total) % total);
    } else if (evento.key === 'Enter' && this.resultadosDe !== this.clave()) {
      // Los resultados visibles son de la búsqueda anterior: se abre el primero cuando lleguen los nuevos.
      evento.preventDefault();
      this.enterPendiente = this.clave();
    } else if (evento.key === 'Enter' && total) {
      evento.preventDefault();
      this.abrir(this.resultados()[this.activo()]);
    } else if (evento.key === 'Escape') {
      evento.stopPropagation();
      this.abierto.set(false);
      this.entrada().nativeElement.blur();
    }
  }

  /**
   * "/" abre el buscador (como en GitHub o YouTube). Ctrl+K también, salvo dentro de la app de
   * escritorio de Claude, que usa Ctrl+K para su propio buscador antes de que llegue a la página.
   */
  @HostListener('document:keydown', ['$event'])
  atajo(evento: KeyboardEvent): void {
    const enCampo = (evento.target as HTMLElement | null)?.closest('input, textarea, select, [contenteditable="true"]');
    const barra = evento.key === '/' && !enCampo && !evento.ctrlKey && !evento.metaKey && !evento.altKey;
    if (barra || ((evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === 'k')) {
      evento.preventDefault();
      if (barra) this.barraPendiente = Date.now();
      this.entrada().nativeElement.focus();
      this.entrada().nativeElement.select();
      this.abierto.set(true);
    }
  }

  /** Momento en que "/" abrió el buscador; sirve para no escribir esa misma "/" en el cuadro. */
  private barraPendiente = 0;

  /**
   * Algunos navegadores (por ejemplo el panel de la app de Claude) escriben el carácter aparte de la
   * pulsación, así que cancelar la tecla no alcanza: se descarta la "/" que llega justo después de abrir.
   */
  antesDeEscribir(evento: InputEvent): void {
    if (evento.data === '/' && Date.now() - this.barraPendiente < 300) evento.preventDefault();
    this.barraPendiente = 0;
  }

  @HostListener('document:click', ['$event'])
  clicFuera(evento: MouseEvent): void {
    if (!this.host.nativeElement.contains(evento.target as Node)) this.abierto.set(false);
  }
}

function claveDe(q: string, curso: string): string {
  return `${curso}\n${q}`;
}
