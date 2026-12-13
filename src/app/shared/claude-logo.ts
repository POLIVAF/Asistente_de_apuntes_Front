import { Component, input } from '@angular/core';

/**
 * Marca de Claude (destello en color terracota) dibujada en SVG.
 * Es una aproximación propia: si se quiere el archivo oficial, reemplazar este SVG
 * por el de los recursos de marca de Anthropic.
 */
@Component({
  selector: 'app-claude-logo',
  template: `
    <svg [attr.width]="tamano()" [attr.height]="tamano()" viewBox="-50 -50 100 100" role="img" aria-label="Claude">
      <g stroke="#D97757" stroke-linecap="round">
        @for (r of rayos; track $index) {
          <line x1="0" y1="0" [attr.x2]="r.x" [attr.y2]="r.y" [attr.stroke-width]="r.grosor" />
        }
      </g>
    </svg>
  `,
  styles: `:host { display: inline-flex; }`,
})
export class ClaudeLogo {
  readonly tamano = input(28);

  /** 12 rayos de largo y grosor irregular, como el destello de Claude. */
  protected readonly rayos = [44, 36, 42, 33, 45, 38, 41, 34, 44, 37, 40, 35].map((largo, i) => {
    const angulo = (i * 30 - 90 + (i % 2 ? 6 : 0)) * (Math.PI / 180);
    return { x: +(Math.cos(angulo) * largo).toFixed(1), y: +(Math.sin(angulo) * largo).toFixed(1), grosor: i % 3 === 0 ? 11 : 9 };
  });
}
