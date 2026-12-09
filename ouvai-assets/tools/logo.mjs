// Ou Vai, Ou Racha — logótipo original: letras Bungee (licença OFL) convertidas em contornos, com sombra roxa
// e um raio a rachar a palavra RACHA. Gera SVG só com <path>, para servir também de VectorDrawable no Android.
import { readFileSync } from 'node:fs';
import opentype from 'opentype.js';
import { C, INK } from './avatars.mjs';

const font = opentype.parse(readFileSync(new URL('../fonts/Bungee-Regular.ttf', import.meta.url)).buffer);

/** Texto → dados de caminho, centrado em cx, com a linha de base em y. */
function textPath(text, size, cx, y, tracking = 0) {
  const w = font.getAdvanceWidth(text, size, { letterSpacing: tracking / size });
  return { d: font.getPath(text, cx - w / 2, y, size, { letterSpacing: tracking / size }).toPathData(2), w };
}

const layer = (d, fill, dx = 0, dy = 0, extra = '') => `<path d="${d}" fill="${fill}"${dx || dy ? ` transform="translate(${dx} ${dy})"` : ''}${extra}/>`;
const outlined = (d, fill, shadow) =>
  layer(d, shadow, 5, 6, ` stroke="${shadow}" stroke-width="10" stroke-linejoin="round"`) +
  layer(d, INK, 0, 0, ` stroke="${INK}" stroke-width="10" stroke-linejoin="round"`) +
  layer(d, fill);

export const LOGO_W = 560, LOGO_H = 250;

export function logoSvg({ width = LOGO_W } = {}) {
  const size = 86, gap = 40;
  const wl = font.getAdvanceWidth('OU RA', size), wr = font.getAdvanceWidth('CHA', size);
  const x0 = (LOGO_W - (wl + gap + wr)) / 2;
  const top = textPath('OU VAI,', size, LOGO_W / 2, 102);
  // a segunda linha está rachada ao meio por um raio: «OU RA» sobe um pouco, «CHA» desce
  const left = font.getPath('OU RA', x0, 200, size).toPathData(2);
  const right = font.getPath('CHA', x0 + wl + gap, 210, size).toPathData(2);
  const bx = x0 + wl + gap / 2 - 4; // centro do raio
  const bolt = `M${bx + 10} 106 L${bx - 18} 158 H${bx + 2} L${bx - 14} 228 L${bx + 30} 148 H${bx + 8} L${bx + 26} 106 Z`;
  const sparks = 'M38 44 L42 56 L54 60 L42 64 L38 76 L34 64 L22 60 L34 56 Z M518 18 L521 27 L530 30 L521 33 L518 42 L515 33 L506 30 L515 27 Z M26 214 L28 220 L34 222 L28 224 L26 230 L24 224 L18 222 L24 220 Z';
  const body =
    `<path d="${sparks}" fill="${C.yellow}"/>` +
    outlined(top.d, C.yellow, C.purple) +
    outlined(left, C.orange, C.purple) +
    outlined(right, C.red, C.purple) +
    `<path d="${bolt}" fill="${INK}" stroke="${INK}" stroke-width="12" stroke-linejoin="round"/>` +
    `<path d="${bolt}" fill="${C.white}" stroke="${C.white}" stroke-width="2" stroke-linejoin="round"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${LOGO_W} ${LOGO_H}" width="${width}" height="${(width * LOGO_H) / LOGO_W}">${body}</svg>\n`;
}

/** Ícone da app: fundo escuro, «VAI» por cima e o raio. 108×108 com a zona segura ao centro (ícone adaptável). */
export function iconForegroundSvg() {
  const size = 108;
  const t1 = font.getPath('OU', 0, 0, 22).toPathData(2);
  const w1 = font.getAdvanceWidth('OU', 22);
  const bolt = 'M62 26 L36 58 H51 L44 84 L74 48 H58 Z';
  const body =
    `<path d="${bolt}" fill="${C.purple}" stroke="${C.purple}" stroke-width="6" stroke-linejoin="round" transform="translate(3 3.5)"/>` +
    `<path d="${bolt}" fill="${INK}" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>` +
    `<path d="${bolt}" fill="${C.yellow}"/>` +
    `<path d="${t1}" fill="${C.orange}" transform="translate(${26} ${46})"/>` +
    `<path d="${t1}" fill="${C.white}" transform="translate(${82 - w1} ${78})"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">${body}</svg>\n`;
}
