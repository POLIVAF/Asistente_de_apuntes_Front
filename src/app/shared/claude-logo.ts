import { Component, input } from '@angular/core';

/**
 * Marca de Claude (destello en color terracota) dibujada en SVG.
 * Es una aproximación propia: si se quiere el archivo oficial, reemplazar este SVG
 * por el de los recursos de marca de Anthropic.
 *
 * Tiene "vida": respira despacio (se expande y contrae con los rayos en oleada) y, con
 * [pensando]="true", gira y late más rápido mientras el asistente trabaja.
 * Con "reducir movimiento" activado en el sistema queda quieto.
 */
@Component({
  selector: 'app-claude-logo',
  template: `
    <svg [attr.width]="tamano()" [attr.height]="tamano()" viewBox="-50 -50 100 100" role="img"
         [attr.aria-label]="pensando() ? 'Claude está pensando' : 'Claude'" [class.pensando]="pensando()">
      <g class="cuerpo" stroke="#D97757" stroke-linecap="round">
        @for (r of rayos; track $index) {
          <line x1="0" y1="0" [attr.x2]="r.x" [attr.y2]="r.y" [attr.stroke-width]="r.grosor"
                [style.animation-delay.s]="r.retraso" />
        }
      </g>
    </svg>
  `,
  styles: `
    :host { display: inline-flex; }
    svg { overflow: visible; }
    .cuerpo { transform-box: view-box; transform-origin: 0 0; animation: respirar 4.5s ease-in-out infinite; }
    line { transform-box: view-box; transform-origin: 0 0; animation: rayo 4.5s ease-in-out infinite; }

    /* Al pasar el mouse se despierta un momento. */
    :host(:hover) .cuerpo { animation: saludar .9s ease-in-out; }

    .pensando .cuerpo { animation: girar 2.4s linear infinite; }
    .pensando line { animation-duration: 1.1s; }

    @keyframes respirar {
      0%, 100% { transform: scale(.92) rotate(-3deg); }
      50% { transform: scale(1.06) rotate(3deg); }
    }
    @keyframes rayo {
      0%, 100% { transform: scale(.86); }
      50% { transform: scale(1); }
    }
    @keyframes girar {
      to { transform: rotate(360deg); }
    }
    @keyframes saludar {
      0% { transform: scale(1) rotate(0); }
      35% { transform: scale(1.15) rotate(20deg); }
      70% { transform: scale(.95) rotate(-8deg); }
      100% { transform: scale(1) rotate(0); }
    }
    @media (prefers-reduced-motion: reduce) {
      .cuerpo, line, :host(:hover) .cuerpo, .pensando .cuerpo { animation: none; }
    }
  `,
})
export class ClaudeLogo {
  readonly tamano = input(28);
  /** true mientras el asistente está trabajando: el destello gira y late más rápido. */
  readonly pensando = input(false);

  /** 12 rayos de largo y grosor irregular, como el destello de Claude; cada uno late un poco después del anterior. */
  protected readonly rayos = [44, 36, 42, 33, 45, 38, 41, 34, 44, 37, 40, 35].map((largo, i) => {
    const angulo = (i * 30 - 90 + (i % 2 ? 6 : 0)) * (Math.PI / 180);
    return {
      x: +(Math.cos(angulo) * largo).toFixed(1),
      y: +(Math.sin(angulo) * largo).toFixed(1),
      grosor: i % 3 === 0 ? 11 : 9,
      retraso: -(i * 0.18),
    };
  });
}
