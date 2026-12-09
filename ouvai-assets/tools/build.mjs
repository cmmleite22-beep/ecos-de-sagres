// Gera a identidade visual do Ou Vai, Ou Racha a partir de código:
//   • SVG em ouvai-assets/out/ (para ver) e em public/ouvai/img/ (TV e comando web);
//   • VectorDrawable em android-ouvai/app/src/main/res/drawable/ (app Android).
// Correr com:  cd ouvai-assets && npm install && npm run build
import { mkdirSync, writeFileSync } from 'node:fs';
import { AVATARS, avatarSvg } from './avatars.mjs';
import { iconForegroundSvg, logoSvg } from './logo.mjs';
import { svgToVectorDrawable } from './svg2vd.mjs';

const root = new URL('../../', import.meta.url);
const dir = (p) => { const u = new URL(p, root); mkdirSync(u, { recursive: true }); return u; };
const web = dir('public/ouvai/img/'), res = dir('android-ouvai/app/src/main/res/drawable/');

for (const id of Object.keys(AVATARS)) {
  const svg = avatarSvg(id);
  writeFileSync(new URL(`avatar-${id}.svg`, web), svg);
  writeFileSync(new URL(`ovr_avatar_${id}.xml`, res), svgToVectorDrawable(svg));
}
writeFileSync(new URL('logo.svg', web), logoSvg());
writeFileSync(new URL('ovr_logo.xml', res), svgToVectorDrawable(logoSvg(), { dp: 280 }));
writeFileSync(new URL('ovr_icon_foreground.xml', res), svgToVectorDrawable(iconForegroundSvg()));
console.log(`Gerados ${Object.keys(AVATARS).length} avatares, logótipo e ícone.`);
