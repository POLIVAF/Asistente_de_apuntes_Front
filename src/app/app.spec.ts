import { HttpErrorResponse } from '@angular/common/http';

import { mensajeDeError } from './core/api.service';
import { MarkdownPipe } from './shared/markdown.pipe';

describe('mensajeDeError', () => {
  it('usa el detail que envía el back', () => {
    const e = new HttpErrorResponse({ status: 401, error: { detail: 'Sin credenciales de Claude' } });
    expect(mensajeDeError(e)).toBe('Sin credenciales de Claude');
  });

  it('avisa cuando no hay conexión con el back', () => {
    expect(mensajeDeError(new HttpErrorResponse({ status: 0 }))).toContain('puerto 8000');
    expect(mensajeDeError(new HttpErrorResponse({ status: 500 }))).toContain('puerto 8000');
  });
});

describe('MarkdownPipe', () => {
  it('convierte Markdown a HTML', () => {
    const html = new MarkdownPipe().transform('**MCP** (Introducción a MCP — Lección 1)');
    expect(html).toContain('<strong>MCP</strong>');
  });

  it('devuelve vacío sin texto', () => {
    expect(new MarkdownPipe().transform(null)).toBe('');
  });
});

describe('búsqueda estática', () => {
  it('normaliza tildes y descarta palabras cortas, como el back', async () => {
    const { palabras } = await import('./core/apuntes-estaticos');
    expect(palabras('Lección de MCP: ¿qué es stop_reason?')).toEqual(['leccion', 'mcp', 'que', 'stop_reason']);
  });
});

describe('formatearNota', () => {
  it('reconoce títulos, listas, sublistas y comandos', async () => {
    const { formatearNota } = await import('./shared/formato-nota');
    const nota = [
      'Lección 1 - Dirigir sesiones largas',
      '',
      'Introducción en una línea.',
      '',
      '',
      'Dirigir mientras trabaja',
      '',
      'Compactar (/compact)',
      '- Resume la conversación.',
      '- Opciones:',
      '    - Restaurar código',
      '    /compact Concéntrate en la API',
      '',
      'El bucle más simple:',
      '1. Enviar mensaje.',
      '2. Repetir.',
    ].join('\n');
    const b = formatearNota(nota);
    expect(b.map((x) => x.tipo)).toEqual(['p', 'h2', 'h3', 'ul', 'code', 'p', 'ol']);
    expect(b[1]).toEqual({ tipo: 'h2', texto: 'Dirigir mientras trabaja', id: 'dirigir-mientras-trabaja' });
    expect(b[3]).toEqual({ tipo: 'ul', items: [{ texto: 'Resume la conversación.', hijos: [] }, { texto: 'Opciones:', hijos: ['Restaurar código'] }] });
    expect(b[4]).toEqual({ tipo: 'code', lineas: ['/compact Concéntrate en la API'] });
  });
});

describe('segmentar', () => {
  it('resalta ignorando tildes y mayúsculas', async () => {
    const { segmentar } = await import('./shared/resaltar');
    expect(segmentar('La Lección de MCP', ['leccion'])).toEqual([
      { texto: 'La ', marca: false },
      { texto: 'Lección', marca: true },
      { texto: ' de MCP', marca: false },
    ]);
  });
});

describe('enlazarCitas', () => {
  it('convierte "(Curso — Lección N)" en un enlace a la lección', async () => {
    const { enlazarCitas } = await import('./shared/citas');
    expect(enlazarCitas('Ver (MCP - Temas avanzados — Lección 3).')).toBe(
      'Ver ([MCP - Temas avanzados — Lección 3](/curso/MCP%20-%20Temas%20avanzados/leccion/3)).',
    );
  });
});

describe('ProgresoService', () => {
  it('guarda lecciones leídas y la última visitada en localStorage', async () => {
    localStorage.clear();
    const { ProgresoService } = await import('./core/progreso.service');
    const p = new ProgresoService();
    p.marcar('Curso A', 2);
    p.marcar('Curso A', 1);
    p.registrarVisita({ curso: 'Curso A', numero: 2, titulo: 'Dos' });
    expect(p.leidas('Curso A')).toBe(2);
    const otra = new ProgresoService();
    expect(otra.esLeida('Curso A', 1)).toBe(true);
    expect(otra.ultima()?.titulo).toBe('Dos');
    otra.marcar('Curso A', 1, false);
    expect(otra.leidas('Curso A')).toBe(1);
  });
});

describe('chat en vivo', () => {
  /** Respuesta SSE falsa, partida en trozos que cortan los eventos por la mitad. */
  function respuestaSSE(eventos: object[]): Response {
    const texto = eventos.map((e) => `data: ${JSON.stringify(e)}\n\n`).join('');
    const trozos = [texto.slice(0, 17), texto.slice(17, 60), texto.slice(60)];
    const cuerpo = new ReadableStream<Uint8Array>({
      start(c) {
        for (const t of trozos) c.enqueue(new TextEncoder().encode(t));
        c.close();
      },
    });
    return new Response(cuerpo, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
  }

  const EVENTOS = [
    { tipo: 'inicio', conversacion_id: 'c1' },
    { tipo: 'paso', numero: 1 },
    { tipo: 'texto', texto: 'Voy a buscar' },
    { tipo: 'herramienta', nombre: 'buscar_notas', entrada: {}, error: false },
    { tipo: 'paso', numero: 2 },
    { tipo: 'texto', texto: 'Hola ' },
    { tipo: 'texto', texto: 'mundo' },
    {
      tipo: 'fin', conversacion_id: 'c1', respuesta: 'Hola mundo', motivo_fin: 'end_turn', pasos: 2,
      herramientas_usadas: [{ nombre: 'buscar_notas', entrada: {}, error: false }],
      uso: { entrada: 1, salida: 2, cache_leida: 0, cache_creada: 0 },
    },
  ];

  it('preguntarEnVivo arma los eventos aunque lleguen partidos', async () => {
    const { preguntarEnVivo } = await import('./core/api.service');
    const original = globalThis.fetch;
    globalThis.fetch = (async () => respuestaSSE(EVENTOS)) as typeof fetch;
    try {
      const recibidos: { tipo: string }[] = [];
      await new Promise<void>((fin, falla) =>
        preguntarEnVivo('hola', null).subscribe({ next: (e) => recibidos.push(e), error: falla, complete: fin }),
      );
      expect(recibidos.map((e) => e.tipo)).toEqual(EVENTOS.map((e) => e.tipo));
    } finally {
      globalThis.fetch = original;
    }
  });

  it('ChatStore muestra el texto en vivo, deja la respuesta final y la guarda', async () => {
    const { TestBed } = await import('@angular/core/testing');
    const { provideHttpClient } = await import('@angular/common/http');
    const { ChatStore } = await import('./core/chat.store');
    localStorage.clear();
    const original = globalThis.fetch;
    globalThis.fetch = (async () => respuestaSSE(EVENTOS)) as typeof fetch;
    try {
      TestBed.configureTestingModule({ providers: [provideHttpClient()] });
      const store = TestBed.inject(ChatStore);
      store.enviar('hola');
      expect(store.cargando()).toBe(true);
      expect(store.mensajes()[1].enVivo).toBe(true);
      await new Promise((r) => setTimeout(r, 50));
      expect(store.cargando()).toBe(false);
      const ultimo = store.mensajes()[1];
      expect(ultimo.texto).toBe('Hola mundo');
      expect(ultimo.herramientas?.length).toBe(1);
      expect(store.conversacionId()).toBe('c1');
      TestBed.tick();
      const guardado = JSON.parse(localStorage.getItem('asistente-de-apuntes.chat')!);
      expect(guardado.conversacionId).toBe('c1');
      expect(guardado.mensajes.length).toBe(2);
    } finally {
      globalThis.fetch = original;
      TestBed.resetTestingModule();
    }
  });
});

describe('AccesibilidadService', () => {
  it('aplica los ajustes como clases en <html>, los guarda y los restablece', async () => {
    localStorage.clear();
    const { AccesibilidadService } = await import('./core/accesibilidad.service');
    const s = new AccesibilidadService();
    const raiz = document.documentElement;
    s.alternar('contraste');
    s.alternar('sinAnimaciones');
    s.siguienteTamano();
    s.siguienteTamano();
    expect(raiz.classList.contains('a11y-contraste')).toBe(true);
    expect(raiz.classList.contains('a11y-sin-animaciones')).toBe(true);
    expect(raiz.style.getPropertyValue('--escala-texto')).toBe('1.3');
    expect(s.activos()).toBe(3);
    // Otra instancia (como al recargar) lee lo guardado.
    expect(new AccesibilidadService().ajustes().texto).toBe(2);
    s.siguienteTamano();
    s.siguienteTamano();
    expect(s.ajustes().texto).toBe(0); // da la vuelta a "normal"
    s.restablecer();
    expect(raiz.classList.contains('a11y-contraste')).toBe(false);
    expect(s.activos()).toBe(0);
  });
});

describe('Back desactualizado', () => {
  it('si /salud no trae version_api, el chat usa /preguntar (sin en vivo)', async () => {
    const { TestBed } = await import('@angular/core/testing');
    const { ApiService } = await import('./core/api.service');
    const { ChatStore } = await import('./core/chat.store');
    const { of } = await import('rxjs');
    localStorage.clear();
    const preguntar = vi.fn(() => of({ respuesta: 'hola', conversacion_id: 'c1', herramientas: [], pasos: 1, motivo_fin: 'end_turn', modelo: 'm', uso: { entrada: 1, salida: 1 } }));
    const api = { versionBack: () => 1, preguntar };
    TestBed.configureTestingModule({ providers: [{ provide: ApiService, useValue: api }] });
    const chat = TestBed.inject(ChatStore);
    chat.enviar('¿qué es MCP?');
    expect(preguntar).toHaveBeenCalledOnce();
    expect(chat.mensajes().at(-1)?.texto).toBe('hola');
    expect(chat.cargando()).toBe(false);
    TestBed.resetTestingModule();
  });
});

describe('formatearNota: código', () => {
  it('conserva la sangría relativa del código', async () => {
    const { formatearNota } = await import('./shared/formato-nota');
    const codigo = (nota: string[]) => formatearNota(['Lección 1 - X', '', 'Ejemplo:', ...nota].join('\n')).find((b) => b.tipo === 'code');
    expect(codigo(['    def f():', '        return 1'])).toEqual({ tipo: 'code', lineas: ['def f():', '    return 1'] });
    // Se quita la sangría común, aunque la primera línea sea la más metida.
    expect(codigo(['          paso: 1', '      raiz:'])).toEqual({ tipo: 'code', lineas: ['    paso: 1', 'raiz:'] });
  });
});

describe('Chat: escribir mientras responde', () => {
  it('Enter no borra lo escrito si la respuesta anterior sigue llegando', async () => {
    const { TestBed } = await import('@angular/core/testing');
    const { provideRouter } = await import('@angular/router');
    const { NEVER } = await import('rxjs');
    const { ApiService } = await import('./core/api.service');
    const { ChatStore } = await import('./core/chat.store');
    const { Chat } = await import('./features/chat/chat');
    localStorage.clear();
    const api = { versionBack: () => 1, preguntar: () => NEVER };
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: ApiService, useValue: api }] });
    const f = TestBed.createComponent(Chat);
    f.detectChanges();
    const chat = f.componentInstance;
    chat.pregunta = 'primera';
    chat.enviar();
    expect(chat.pregunta).toBe('');
    chat.pregunta = 'segunda';
    chat.enviar();
    expect(chat.pregunta).toBe('segunda');
    expect(TestBed.inject(ChatStore).mensajes().filter((m) => m.rol === 'usuario').length).toBe(1);
    TestBed.resetTestingModule();
  });
});

describe('Buscador: Enter antes de que lleguen los resultados', () => {
  async function montar(demora = 0) {
    const { TestBed } = await import('@angular/core/testing');
    const { provideRouter, Router } = await import('@angular/router');
    const { delay, of } = await import('rxjs');
    const { ApiService } = await import('./core/api.service');
    const { Buscador } = await import('./shared/buscador');
    const lista = (q: string) => of([{ curso: 'C', leccion: q === 'mcp' ? 1 : 2, titulo: q, puntaje: 1, extracto: '' }]);
    const buscar = (q: string) => (demora ? lista(q).pipe(delay(demora)) : lista(q));
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: ApiService, useValue: { cursos: () => of([]), buscar } }],
    });
    const f = TestBed.createComponent(Buscador);
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const escribir = (q: string) => {
      f.componentInstance.consulta.set(q);
      f.componentInstance.abierto.set(true);
      f.detectChanges();
    };
    const tecla = (key: string) => f.componentInstance.teclas(new KeyboardEvent('keydown', { key }));
    const esperar = () => new Promise((r) => setTimeout(r, 350));
    escribir('mcp');
    await esperar();
    return { TestBed, navegar, escribir, tecla, esperar };
  }

  it('espera y abre el resultado de lo que está escrito, no el anterior', async () => {
    const { TestBed, navegar, escribir, tecla, esperar } = await montar();
    escribir('hooks');
    tecla('Enter');
    expect(navegar).not.toHaveBeenCalled();
    await esperar();
    expect(navegar).toHaveBeenCalledExactlyOnceWith(['/curso', 'C', 'leccion', 2], { queryParams: { q: 'hooks' } });
    TestBed.resetTestingModule();
  });

  it('una respuesta lenta de la búsqueda anterior no se toma por la nueva', async () => {
    // La de "mcp" llega a los 500 ms, con "hooks" ya escrito pero todavía sin pedir.
    const { TestBed, navegar, escribir, tecla, esperar } = await montar(250);
    escribir('hooks');
    await new Promise((r) => setTimeout(r, 200));
    tecla('Enter');
    expect(navegar).not.toHaveBeenCalled();
    await esperar();
    await esperar();
    expect(navegar).toHaveBeenCalledExactlyOnceWith(['/curso', 'C', 'leccion', 2], { queryParams: { q: 'hooks' } });
    TestBed.resetTestingModule();
  });

  it('no abre nada si después de Enter se cierra o se cambia la búsqueda', async () => {
    const { TestBed, navegar, escribir, tecla, esperar } = await montar();
    escribir('hooks');
    tecla('Enter');
    tecla('Escape');
    await esperar();
    escribir('skills');
    tecla('Enter');
    escribir('agentes');
    await esperar();
    expect(navegar).not.toHaveBeenCalled();
    TestBed.resetTestingModule();
  });

  it('con los resultados al día, Enter abre enseguida', async () => {
    const { TestBed, navegar, tecla } = await montar();
    tecla('Enter');
    expect(navegar).toHaveBeenCalledExactlyOnceWith(['/curso', 'C', 'leccion', 1], { queryParams: { q: 'mcp' } });
    TestBed.resetTestingModule();
  });
});

describe('Lección: respuestas fuera de orden', () => {
  it('una carga lenta no reemplaza a la lección actual ni cambia "Continuar donde quedaste"', async () => {
    const { TestBed } = await import('@angular/core/testing');
    const { provideRouter } = await import('@angular/router');
    const { Subject, of } = await import('rxjs');
    const { ApiService } = await import('./core/api.service');
    const { ProgresoService } = await import('./core/progreso.service');
    const { LeccionPagina } = await import('./features/leccion/leccion');
    localStorage.clear();
    const cargas = [1, 2, 3].map(() => new Subject<object>());
    const api = { leccion: (_: string, n: number) => cargas[n - 1], lecciones: () => of([1, 2, 3].map((numero) => ({ numero, titulo: `T${numero}` }))) };
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: ApiService, useValue: api }] });
    const f = TestBed.createComponent(LeccionPagina);
    const abrir = (n: string) => {
      f.componentRef.setInput('curso', 'C');
      f.componentRef.setInput('numero', n);
      f.detectChanges();
    };
    const llega = (n: number) => {
      cargas[n - 1].next({ curso: 'C', numero: n, titulo: `T${n}`, texto: 'x' });
      cargas[n - 1].complete();
    };
    const progreso = TestBed.inject(ProgresoService);
    abrir('1');
    abrir('2');
    llega(2);
    llega(1);
    expect(f.componentInstance.leccion()?.numero).toBe(2);
    expect(progreso.ultima()?.numero).toBe(2);
    // Tampoco cuenta como visita si se sale de la página antes de que cargue.
    abrir('3');
    await new Promise((r) => setTimeout(r));
    f.destroy();
    llega(3);
    expect(progreso.ultima()?.numero).toBe(2);
    TestBed.resetTestingModule();
  });
});

describe('formatearNota: listas numeradas cortadas', () => {
  it('siguen con su número después de un texto o un comando', async () => {
    const { formatearNota } = await import('./shared/formato-nota');
    const listas = formatearNota('Lección 1 - X\n\nPasos:\n1. Instala.\n    npm i\n2. Levanta.\n3. Abre.\n\nOtros:\n1. Uno.').filter((b) => b.tipo === 'ol');
    expect(listas.map((l) => [l.inicio, l.items.length])).toEqual([[1, 1], [2, 2], [1, 1]]);
  });

  it('la lección las muestra con ese número', async () => {
    const { TestBed } = await import('@angular/core/testing');
    const { provideRouter } = await import('@angular/router');
    const { of } = await import('rxjs');
    const { ApiService } = await import('./core/api.service');
    const { LeccionPagina } = await import('./features/leccion/leccion');
    localStorage.clear();
    const texto = 'Lección 1 - X\n\nPasos:\n1. Instala.\n    npm i\n2. Levanta.';
    const api = { leccion: () => of({ curso: 'C', numero: 1, titulo: 'X', texto }), lecciones: () => of([{ numero: 1, titulo: 'X' }]) };
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: ApiService, useValue: api }] });
    const f = TestBed.createComponent(LeccionPagina);
    f.componentRef.setInput('curso', 'C');
    f.componentRef.setInput('numero', '1');
    f.detectChanges();
    await f.whenStable();
    f.detectChanges();
    const listas = [...(f.nativeElement as HTMLElement).querySelectorAll('ol')];
    expect(listas.map((l) => l.start)).toEqual([1, 2]);
    TestBed.resetTestingModule();
  });
});

describe('Buscador: el back arranca después que el front', () => {
  it('vuelve a pedir los cursos al buscar, y deja de pedirlos cuando ya los tiene', async () => {
    const { TestBed } = await import('@angular/core/testing');
    const { provideRouter } = await import('@angular/router');
    const { of, throwError } = await import('rxjs');
    const { ApiService } = await import('./core/api.service');
    const { Buscador } = await import('./shared/buscador');
    let vivo = false;
    const cursos = vi.fn(() => (vivo ? of([{ curso: 'C', lecciones: 1 }]) : throwError(() => new Error('sin back'))));
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: ApiService, useValue: { cursos, buscar: () => of([]) } }],
    });
    const f = TestBed.createComponent(Buscador);
    const buscar = async (q: string) => {
      f.componentInstance.consulta.set(q);
      f.detectChanges();
      await new Promise((r) => setTimeout(r, 350));
    };
    await buscar('mcp');
    expect(f.componentInstance.cursos()).toEqual([]);
    vivo = true;
    await buscar('hooks');
    expect(f.componentInstance.cursos()).toEqual([{ curso: 'C', lecciones: 1 }]);
    const pedidos = cursos.mock.calls.length;
    await buscar('skills');
    expect(cursos).toHaveBeenCalledTimes(pedidos);
    TestBed.resetTestingModule();
  });
});

describe('Búsqueda de la versión pública', () => {
  it('cuenta las apariciones, el título pesa el triple y repetir la búsqueda da lo mismo', async () => {
    const { TestBed } = await import('@angular/core/testing');
    const { HttpClient } = await import('@angular/common/http');
    const { of } = await import('rxjs');
    const { ApuntesEstaticos } = await import('./core/apuntes-estaticos');
    const lecciones = [
      { numero: 1, titulo: 'Inicio', texto: 'Skills y skills. SKILLS otra vez' },
      { numero: 2, titulo: 'Skills', texto: 'Una skills aquí, constructor' },
      { numero: 3, titulo: 'Nada', texto: 'Otro tema' },
    ];
    const http = { get: () => of({ generado: '', cursos: [{ curso: 'C', lecciones }] }) };
    TestBed.configureTestingModule({ providers: [{ provide: HttpClient, useValue: http }] });
    const servicio = TestBed.inject(ApuntesEstaticos);
    const buscar = (q: string) => {
      let r: [number, number][] = [];
      servicio.buscar(q).subscribe((x) => (r = x.map((y) => [y.leccion, y.puntaje])));
      return r;
    };
    expect(buscar('skills')).toEqual([[2, 4], [1, 3]]);
    expect(buscar('skills')).toEqual([[2, 4], [1, 3]]);
    expect(buscar('constructor')).toEqual([[2, 1]]);
    expect(buscar('tostring')).toEqual([]);
    TestBed.resetTestingModule();
  });
});

describe('Copiar', () => {
  it('marca lo copiado un momento, y no marca nada si no hay permiso', async () => {
    const { crearCopiador } = await import('./shared/copiar');
    const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('sin permiso'));
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    vi.useFakeTimers();
    try {
      const { copiado, copiar } = crearCopiador();
      await copiar('hola', 2);
      expect(writeText).toHaveBeenCalledWith('hola');
      expect(copiado()).toBe(2);
      vi.advanceTimersByTime(1500);
      expect(copiado()).toBe(null);
      await copiar('chao', 1);
      expect(copiado()).toBe(null);
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });
});
