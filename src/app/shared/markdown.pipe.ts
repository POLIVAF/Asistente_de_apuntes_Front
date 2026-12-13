import { Pipe, PipeTransform } from '@angular/core';
import { marked } from 'marked';

/**
 * Convierte el Markdown de las respuestas de Claude a HTML.
 * Se usa con [innerHTML], y Angular sanitiza el resultado (quita scripts y atributos peligrosos).
 */
@Pipe({ name: 'markdown' })
export class MarkdownPipe implements PipeTransform {
  transform(texto: string | null | undefined): string {
    return texto ? (marked.parse(texto, { async: false, gfm: true, breaks: true }) as string) : '';
  }
}
