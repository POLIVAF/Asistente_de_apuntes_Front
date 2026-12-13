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
