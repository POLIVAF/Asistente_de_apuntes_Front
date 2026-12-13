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
