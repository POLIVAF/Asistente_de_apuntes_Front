import { Injectable, computed, signal } from '@angular/core';

/**
 * Ajustes de accesibilidad del lector. Se aplican como clases en <html> (y una variable para el
 * tamaño del texto), así que funcionan en toda la app solo con CSS. Se guardan en el navegador;
 * index.html los aplica antes de dibujar para que no haya parpadeo al cargar.
 */
export interface Ajustes {
  /** Colores de contraste alto (texto y bordes más marcados). */
  contraste: boolean;
  /** Enlaces y botones de texto subrayados y recuadrados. */
  enlaces: boolean;
  /** 0 = normal; 1, 2 y 3 agrandan el texto 15 %, 30 % y 50 %. */
  texto: number;
  /** Más espacio entre letras, palabras y líneas (criterio WCAG 1.4.12). */
  espaciado: boolean;
  /** Sin animaciones ni transiciones (logo, tarjetas, esqueletos). */
  sinAnimaciones: boolean;
  /** Oculta imágenes e íconos decorativos. */
  sinImagenes: boolean;
  /** Letra sin serifas y más legible (ayuda con la dislexia). */
  fuenteLegible: boolean;
}

export const AJUSTES_INICIALES: Ajustes = {
  contraste: false,
  enlaces: false,
  texto: 0,
  espaciado: false,
  sinAnimaciones: false,
  sinImagenes: false,
  fuenteLegible: false,
};

export const ESCALAS_TEXTO = [1, 1.15, 1.3, 1.5];
const CLAVE = 'asistente-de-apuntes.accesibilidad';

/** Clase de <html> que activa cada ajuste de sí/no. */
const CLASES: Record<Exclude<keyof Ajustes, 'texto'>, string> = {
  contraste: 'a11y-contraste',
  enlaces: 'a11y-enlaces',
  espaciado: 'a11y-espaciado',
  sinAnimaciones: 'a11y-sin-animaciones',
  sinImagenes: 'a11y-sin-imagenes',
  fuenteLegible: 'a11y-fuente',
};

@Injectable({ providedIn: 'root' })
export class AccesibilidadService {
  readonly ajustes = signal<Ajustes>(cargar());
  /** Cuántos ajustes están cambiados (para mostrar un indicador en el botón). */
  readonly activos = computed(() => {
    const a = this.ajustes();
    return (Object.keys(CLASES) as (keyof typeof CLASES)[]).filter((k) => a[k]).length + (a.texto > 0 ? 1 : 0);
  });

  constructor() {
    aplicar(this.ajustes());
  }

  alternar(clave: Exclude<keyof Ajustes, 'texto'>): void {
    this.cambiar({ ...this.ajustes(), [clave]: !this.ajustes()[clave] });
  }

  /** Recorre los tamaños de texto: normal → +15 % → +30 % → +50 % → normal. */
  siguienteTamano(): void {
    this.cambiar({ ...this.ajustes(), texto: (this.ajustes().texto + 1) % ESCALAS_TEXTO.length });
  }

  restablecer(): void {
    this.cambiar({ ...AJUSTES_INICIALES });
  }

  private cambiar(nuevos: Ajustes): void {
    this.ajustes.set(nuevos);
    aplicar(nuevos);
    try {
      localStorage.setItem(CLAVE, JSON.stringify(nuevos));
    } catch {
      // Sin almacenamiento: los ajustes duran solo esta visita.
    }
  }
}

function aplicar(a: Ajustes): void {
  const raiz = document.documentElement;
  for (const [clave, clase] of Object.entries(CLASES)) raiz.classList.toggle(clase, !!a[clave as keyof typeof CLASES]);
  raiz.style.setProperty('--escala-texto', String(ESCALAS_TEXTO[a.texto] ?? 1));
}

function cargar(): Ajustes {
  try {
    const g = JSON.parse(localStorage.getItem(CLAVE) ?? 'null');
    if (g && typeof g === 'object') {
      const texto = Number.isInteger(g.texto) && g.texto >= 0 && g.texto < ESCALAS_TEXTO.length ? g.texto : 0;
      return { ...AJUSTES_INICIALES, ...g, texto };
    }
  } catch {
    // Dato corrupto: se empieza con los valores normales.
  }
  // Si el sistema pide más contraste, se activa desde el principio.
  return { ...AJUSTES_INICIALES, contraste: globalThis.matchMedia?.('(prefers-contrast: more)').matches ?? false };
}
