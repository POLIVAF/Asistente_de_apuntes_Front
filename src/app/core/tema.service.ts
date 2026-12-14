import { Injectable, signal } from '@angular/core';

export type Tema = 'claro' | 'oscuro';
const CLAVE = 'asistente-de-apuntes.tema';

/** Tema claro/oscuro. index.html aplica el inicial; aquí solo se cambia y se recuerda. */
@Injectable({ providedIn: 'root' })
export class TemaService {
  readonly tema = signal<Tema>(document.documentElement.dataset['tema'] === 'claro' ? 'claro' : 'oscuro');

  alternar(): void {
    const nuevo: Tema = this.tema() === 'claro' ? 'oscuro' : 'claro';
    this.tema.set(nuevo);
    document.documentElement.dataset['tema'] = nuevo;
    try {
      localStorage.setItem(CLAVE, nuevo);
    } catch {
      // Sin almacenamiento: el cambio dura solo esta visita.
    }
  }
}
