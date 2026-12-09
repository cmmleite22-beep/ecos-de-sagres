// Ou Vai, Ou Racha — avatares originais, desenhados aqui em SVG (96×96) e usados na app Android, na TV e no comando web.
// Só usa <path>, <circle>, <ellipse>, <rect> e <polygon>, para se converterem em VectorDrawable do Android (svg2vd.mjs).
export const INK = '#11101C';
export const C = { purple: '#7B45FF', orange: '#FF7138', yellow: '#FFD447', green: '#28C88A', red: '#F04E62', white: '#FFFFFF', bg: '#11101C' };

const o = `stroke="${INK}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"`;
const eye = (x, y, r = 6.5, look = 1) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="#FFFFFF" stroke="${INK}" stroke-width="2.5"/><circle cx="${x + look * r * 0.25}" cy="${y + r * 0.1}" r="${r * 0.48}" fill="${INK}"/>`;
const eyes = (x1, x2, y, r, look) => eye(x1, y, r, look) + eye(x2, y, r, look);
const smile = (x, y, w, d = 6) => `<path d="M${x - w / 2} ${y} Q${x} ${y + d * 2} ${x + w / 2} ${y}" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>`;
const grin = (x, y, w, h = 9) => `<path d="M${x - w / 2} ${y} Q${x} ${y + h * 2} ${x + w / 2} ${y} Z" fill="${INK}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>`;
const cheeks = (x1, x2, y, col = C.red) => `<ellipse cx="${x1}" cy="${y}" rx="4.5" ry="3" fill="${col}" fill-opacity="0.75"/><ellipse cx="${x2}" cy="${y}" rx="4.5" ry="3" fill="${col}" fill-opacity="0.75"/>`;

export const AVATARS = {
  raio: `
    <path d="M58 5 L16 52 H38 L30 91 L80 38 H56 Z" fill="${C.yellow}" ${o}/>
    <path d="M52 16 L28 46 H40" fill="none" stroke="#FFFFFF" stroke-opacity="0.7" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
    ${eyes(42, 58, 45, 6)}${smile(49, 55, 12, 4)}`,
  cometa: `
    <path d="M92 6 L50 30 L74 52 Z" fill="${C.yellow}" ${o}/>
    <path d="M84 8 L44 40 M92 20 L66 56" fill="none" stroke="${C.red}" stroke-width="4" stroke-linecap="round"/>
    <circle cx="40" cy="58" r="28" fill="${C.orange}" ${o}/>
    <path d="M22 50 Q26 36 40 34" fill="none" stroke="#FFFFFF" stroke-opacity="0.7" stroke-width="3.5" stroke-linecap="round"/>
    ${eyes(31, 49, 56, 7, -1)}${grin(40, 67, 16, 6)}`,
  polvo: `
    <path d="M16 50 A32 32 0 0 1 80 50 V66 Q80 86 72 86 Q66 86 66 74 Q66 88 57 88 Q49 88 48 76 Q47 88 39 88 Q30 88 30 74 Q30 86 24 86 Q16 86 16 66 Z" fill="${C.purple}" ${o}/>
    <path d="M26 40 Q30 26 44 24" fill="none" stroke="#FFFFFF" stroke-opacity="0.6" stroke-width="3.5" stroke-linecap="round"/>
    ${eyes(36, 60, 48, 8)}${smile(48, 60, 14, 4)}${cheeks(26, 70, 58, '#FF9BD0')}`,
  cacto: `
    <path d="M22 44 V56 Q22 64 30 64 H38" fill="none" stroke="${INK}" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M22 44 V56 Q22 64 30 64 H38" fill="none" stroke="${C.green}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M76 34 V46 Q76 54 68 54 H58" fill="none" stroke="${INK}" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M76 34 V46 Q76 54 68 54 H58" fill="none" stroke="${C.green}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="32" y="16" width="32" height="74" rx="16" fill="${C.green}" ${o}/>
    <path d="M40 26 V36" fill="none" stroke="#FFFFFF" stroke-opacity="0.65" stroke-width="3.5" stroke-linecap="round"/>
    <circle cx="48" cy="13" r="7" fill="${C.red}" ${o}/><circle cx="48" cy="13" r="2.5" fill="${C.yellow}"/>
    ${eyes(41, 55, 44, 6)}${smile(48, 54, 12, 4)}`,
  robo: `
    <path d="M48 22 V10" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
    <circle cx="48" cy="9" r="5.5" fill="${C.red}" ${o}/>
    <rect x="8" y="42" width="12" height="20" rx="5" fill="${C.orange}" ${o}/><rect x="76" y="42" width="12" height="20" rx="5" fill="${C.orange}" ${o}/>
    <rect x="16" y="22" width="64" height="62" rx="14" fill="#E9E6FF" ${o}/>
    <rect x="24" y="32" width="48" height="24" rx="10" fill="${C.purple}" stroke="${INK}" stroke-width="3"/>
    <circle cx="37" cy="44" r="6" fill="${C.yellow}"/><circle cx="59" cy="44" r="6" fill="${C.yellow}"/>
    <rect x="32" y="64" width="32" height="10" rx="4" fill="${INK}"/>
    <path d="M40 65 V73 M48 65 V73 M56 65 V73" fill="none" stroke="#E9E6FF" stroke-width="2.5"/>`,
  gata: `
    <path d="M18 44 L16 10 L42 26 Z" fill="${C.red}" ${o}/><path d="M78 44 L80 10 L54 26 Z" fill="${C.red}" ${o}/>
    <path d="M23 22 L24 34 L33 27 Z" fill="#FFB3BF"/><path d="M73 22 L72 34 L63 27 Z" fill="#FFB3BF"/>
    <ellipse cx="48" cy="56" rx="34" ry="30" fill="${C.red}" ${o}/>
    ${eyes(35, 61, 52, 7.5)}
    <path d="M44 62 H52 L48 67 Z" fill="${INK}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <path d="M48 67 Q44 74 39 70 M48 67 Q52 74 57 70" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
    <path d="M8 58 L22 62 M8 70 L22 67 M88 58 L74 62 M88 70 L74 67" fill="none" stroke="${INK}" stroke-width="2.5" stroke-linecap="round"/>`,
  coroa: `
    <path d="M12 76 L10 28 L30 46 L48 16 L66 46 L86 28 L84 76 Z" fill="${C.yellow}" ${o}/>
    <rect x="12" y="68" width="72" height="16" rx="6" fill="${C.orange}" ${o}/>
    <circle cx="10" cy="26" r="6" fill="${C.red}" ${o}/><circle cx="48" cy="14" r="7" fill="${C.purple}" ${o}/><circle cx="86" cy="26" r="6" fill="${C.green}" ${o}/>
    <circle cx="30" cy="76" r="3.5" fill="#FFFFFF"/><circle cx="48" cy="76" r="3.5" fill="#FFFFFF"/><circle cx="66" cy="76" r="3.5" fill="#FFFFFF"/>
    ${eyes(38, 58, 50, 6.5)}${smile(48, 59, 12, 3.5)}`,
  fantasma: `
    <path d="M16 48 A32 32 0 0 1 80 48 V88 L69 79 L59 88 L48 79 L37 88 L27 79 L16 88 Z" fill="#FFFFFF" ${o}/>
    <ellipse cx="36" cy="46" rx="6" ry="8.5" fill="${INK}"/><ellipse cx="60" cy="46" rx="6" ry="8.5" fill="${INK}"/>
    <circle cx="38" cy="43" r="2.2" fill="#FFFFFF"/><circle cx="62" cy="43" r="2.2" fill="#FFFFFF"/>
    <ellipse cx="48" cy="63" rx="6" ry="7" fill="${INK}"/>
    ${cheeks(25, 71, 57, C.purple)}`,
  dino: `
    <path d="M22 30 L30 10 L42 24 Z" fill="${C.orange}" ${o}/><path d="M40 22 L50 4 L60 22 Z" fill="${C.orange}" ${o}/><path d="M58 24 L70 10 L76 32 Z" fill="${C.orange}" ${o}/>
    <path d="M14 52 A34 30 0 0 1 82 52 V62 Q82 86 48 86 Q14 86 14 62 Z" fill="${C.green}" ${o}/>
    <path d="M22 68 H74" fill="none" stroke="${INK}" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M28 68 L32 75 L36 68 Z M44 68 L48 75 L52 68 Z M60 68 L64 75 L68 68 Z" fill="#FFFFFF" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="42" cy="59" r="1.8" fill="${INK}"/><circle cx="54" cy="59" r="1.8" fill="${INK}"/>
    ${eyes(34, 62, 45, 8)}`,
  astro: `
    <rect x="6" y="44" width="12" height="22" rx="5" fill="${C.orange}" ${o}/><rect x="78" y="44" width="12" height="22" rx="5" fill="${C.orange}" ${o}/>
    <circle cx="48" cy="50" r="38" fill="#FFFFFF" ${o}/>
    <rect x="20" y="30" width="56" height="40" rx="20" fill="${C.purple}" stroke="${INK}" stroke-width="3.5"/>
    <path d="M30 44 Q34 36 44 36" fill="none" stroke="#FFFFFF" stroke-opacity="0.75" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M62 44 L64.2 49.8 L70 52 L64.2 54.2 L62 60 L59.8 54.2 L54 52 L59.8 49.8 Z" fill="${C.yellow}"/>
    <circle cx="48" cy="80" r="3" fill="${C.red}"/>`,
  pizza: `
    <path d="M10 26 Q48 6 86 26 L48 92 Z" fill="${C.yellow}" ${o}/>
    <path d="M10 26 Q48 6 86 26" fill="none" stroke="${INK}" stroke-width="15" stroke-linecap="round"/>
    <path d="M10 26 Q48 6 86 26" fill="none" stroke="${C.orange}" stroke-width="8" stroke-linecap="round"/>
    <circle cx="30" cy="36" r="5.5" fill="${C.red}" stroke="${INK}" stroke-width="2.5"/><circle cx="67" cy="38" r="5.5" fill="${C.red}" stroke="${INK}" stroke-width="2.5"/><circle cx="48" cy="74" r="5" fill="${C.red}" stroke="${INK}" stroke-width="2.5"/>
    ${eyes(41, 56, 44, 6)}${smile(48.5, 54, 12, 4)}`,
  disco: `
    <path d="M48 12 V4" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>
    <circle cx="48" cy="52" r="38" fill="${C.purple}" ${o}/>
    <path d="M12 42 H84 M11 62 H85 M48 14 V90 M30 18 Q22 52 30 86 M66 18 Q74 52 66 86" fill="none" stroke="#C9B5FF" stroke-opacity="0.8" stroke-width="2.5"/>
    <rect x="18" y="40" width="26" height="18" rx="7" fill="${INK}"/><rect x="52" y="40" width="26" height="18" rx="7" fill="${INK}"/>
    <path d="M44 46 H52" fill="none" stroke="${INK}" stroke-width="4"/>
    <path d="M24 46 L32 46 M58 46 L66 46" fill="none" stroke="#FFFFFF" stroke-opacity="0.8" stroke-width="3" stroke-linecap="round"/>
    ${grin(48, 68, 18, 5)}
    <path d="M82 12 L84 18 L90 20 L84 22 L82 28 L80 22 L74 20 L80 18 Z" fill="${C.yellow}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`,
};

export const avatarSvg = (id) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">${AVATARS[id].replace(/\n\s*/g, '')}</svg>\n`;
