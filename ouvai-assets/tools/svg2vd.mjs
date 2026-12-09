// Converte os SVG simples deste projeto (path, circle, ellipse, rect) em VectorDrawable do Android.
const attr = (tag, name) => { const m = tag.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`)); return m ? m[1] : undefined; };
const n = (v) => +(+v).toFixed(2);

function circlePath(cx, cy, rx, ry = rx) {
  return `M${n(cx - rx)} ${n(cy)} A${n(rx)} ${n(ry)} 0 1 0 ${n(cx + rx)} ${n(cy)} A${n(rx)} ${n(ry)} 0 1 0 ${n(cx - rx)} ${n(cy)} Z`;
}
function rectPath(x, y, w, h, r = 0) {
  r = Math.min(r, w / 2, h / 2);
  if (!r) return `M${n(x)} ${n(y)} H${n(x + w)} V${n(y + h)} H${n(x)} Z`;
  return `M${n(x + r)} ${n(y)} H${n(x + w - r)} A${n(r)} ${n(r)} 0 0 1 ${n(x + w)} ${n(y + r)} V${n(y + h - r)} A${n(r)} ${n(r)} 0 0 1 ${n(x + w - r)} ${n(y + h)} H${n(x + r)} A${n(r)} ${n(r)} 0 0 1 ${n(x)} ${n(y + h - r)} V${n(y + r)} A${n(r)} ${n(r)} 0 0 1 ${n(x + r)} ${n(y)} Z`;
}

export function svgToVectorDrawable(svg, { dp } = {}) {
  const vb = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
  const [W, H] = [+vb[1], +vb[2]];
  const out = [];
  for (const m of svg.matchAll(/<(path|circle|ellipse|rect)\b([^>]*)\/>/g)) {
    const [, kind, tag] = m;
    const f = (k) => attr(tag, k);
    let d;
    if (kind === 'path') d = f('d');
    else if (kind === 'circle') d = circlePath(+f('cx'), +f('cy'), +f('r'));
    else if (kind === 'ellipse') d = circlePath(+f('cx'), +f('cy'), +f('rx'), +f('ry'));
    else d = rectPath(+f('x'), +f('y'), +f('width'), +f('height'), +(f('rx') ?? 0));
    const a = [`android:pathData="${d}"`];
    const fill = f('fill');
    if (fill && fill !== 'none') a.push(`android:fillColor="${fill}"`);
    if (f('fill-opacity')) a.push(`android:fillAlpha="${f('fill-opacity')}"`);
    const stroke = f('stroke');
    if (stroke && stroke !== 'none') {
      a.push(`android:strokeColor="${stroke}"`, `android:strokeWidth="${f('stroke-width') ?? 1}"`);
      if (f('stroke-opacity')) a.push(`android:strokeAlpha="${f('stroke-opacity')}"`);
      if (f('stroke-linejoin')) a.push(`android:strokeLineJoin="${f('stroke-linejoin')}"`);
      if (f('stroke-linecap')) a.push(`android:strokeLineCap="${f('stroke-linecap')}"`);
    }
    const path = `<path ${a.join(' ')} />`;
    const t = f('transform')?.match(/translate\(([-\d.]+)[ ,]+([-\d.]+)\)/);
    out.push(t ? `    <group android:translateX="${t[1]}" android:translateY="${t[2]}">\n        ${path}\n    </group>` : `    ${path}`);
  }
  const w = dp ?? W, h = dp ? (dp * H) / W : H;
  return `<?xml version="1.0" encoding="utf-8"?>\n<!-- Gerado por ouvai-assets/tools/build.mjs. Não editar à mão. -->\n<vector xmlns:android="http://schemas.android.com/apk/res/android"\n    android:width="${n(w)}dp" android:height="${n(h)}dp"\n    android:viewportWidth="${W}" android:viewportHeight="${H}">\n${out.join('\n')}\n</vector>\n`;
}
