// Pequenas ajudas para construir o ecrã sem bibliotecas. O texto entra sempre como texto (nunca como HTML),
// por isso um nome de jogador nunca consegue injetar código na TV nem no comando.
type Attrs = Record<string, string | boolean | undefined>;

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K, attrs: Attrs = {}, ...children: (Node | string | null | undefined | false)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const k of Object.keys(attrs)) {
    const v = attrs[k];
    if (v === undefined || v === false) continue;
    if (k === 'class') el.className = String(v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children) if (c) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  return el;
}

export function mount(root: HTMLElement, ...children: (Node | null | undefined | false)[]): void {
  while (root.firstChild) root.removeChild(root.firstChild);
  for (const c of children) if (c) root.appendChild(c);
}

export const avatarUrl = (id: string) => `../img/avatar-${id}.svg`;
