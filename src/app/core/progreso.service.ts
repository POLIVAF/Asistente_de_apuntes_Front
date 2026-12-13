import { Injectable, signal } from '@angular/core';

export interface UltimaLeccion {
  curso: string;
  numero: number;
  titulo: string;
}

interface Progreso {
  leidas: Record<string, number[]>;
  ultima: UltimaLeccion | null;
}

const CLAVE = 'asistente-de-apuntes.progreso';

/** Progreso de estudio guardado en el navegador (localStorage): funciona igual en local y en GitHub Pages. */
@Injectable({ providedIn: 'root' })
export class ProgresoService {
  private readonly estado = signal<Progreso>(cargar());

  readonly ultima = () => this.estado().ultima;

  leidas(curso: string): number {
    return this.estado().leidas[curso]?.length ?? 0;
  }

  esLeida(curso: string, numero: number): boolean {
    return this.estado().leidas[curso]?.includes(numero) ?? false;
  }

  marcar(curso: string, numero: number, leida = true): void {
    this.actualizar((p) => {
      const actuales = new Set(p.leidas[curso] ?? []);
      if (leida) actuales.add(numero);
      else actuales.delete(numero);
      return { ...p, leidas: { ...p.leidas, [curso]: [...actuales].sort((a, b) => a - b) } };
    });
  }

  registrarVisita(ultima: UltimaLeccion): void {
    this.actualizar((p) => ({ ...p, ultima }));
  }

  private actualizar(cambio: (p: Progreso) => Progreso): void {
    this.estado.update(cambio);
    try {
      localStorage.setItem(CLAVE, JSON.stringify(this.estado()));
    } catch {
      // Navegación privada o almacenamiento lleno: el progreso dura solo esta sesión.
    }
  }
}

function cargar(): Progreso {
  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE) ?? 'null');
    if (guardado && typeof guardado === 'object') return { leidas: guardado.leidas ?? {}, ultima: guardado.ultima ?? null };
  } catch {
    // Dato corrupto: se empieza de cero.
  }
  return { leidas: {}, ultima: null };
}
