// Luz Falsa — o Ilhéu da Bruma: salas, caminhos, alçapões e tarefas.
// Coordenadas num espaço de 1600 × 900 (a TV e o mapa do telemóvel usam as mesmas).

// lit: o feixe do farol passa por ali e mostra na TV quantos vultos lá estão
export const SALAS = {
  farol:    { x: 1330, y: 165, icon: '🗼', lit: false },
  radio:    { x: 1095, y: 250, icon: '📻', lit: false },
  casa:     { x: 1265, y: 420, icon: '🏠', lit: true },
  largo:    { x: 820,  y: 420, icon: '🔔', lit: true },
  moinho:   { x: 445,  y: 215, icon: '🌾', lit: true },
  horta:    { x: 320,  y: 470, icon: '🥬', lit: true },
  cisterna: { x: 590,  y: 650, icon: '💧', lit: true },
  armazem:  { x: 905,  y: 700, icon: '📦', lit: false },
  cais:     { x: 1225, y: 725, icon: '⚓', lit: true },
  gruta:    { x: 290,  y: 750, icon: '🦀', lit: false },
};
export const IDS = Object.keys(SALAS);
export const CAMINHOS = [
  ['farol', 'casa'], ['farol', 'radio'], ['radio', 'largo'], ['casa', 'largo'], ['casa', 'cais'],
  ['largo', 'moinho'], ['largo', 'horta'], ['largo', 'cisterna'], ['largo', 'armazem'], ['moinho', 'horta'],
  ['horta', 'cisterna'], ['horta', 'gruta'], ['cisterna', 'gruta'], ['cisterna', 'armazem'], ['armazem', 'cais'],
];
// alçapões dos contrabandistas: só os naufragadores os usam, de qualquer um para qualquer outro
export const ALCAPOES = ['gruta', 'moinho', 'cais', 'casa'];
export const INICIO = 'largo';

export function vizinhos(sala) {
  const v = [];
  for (const [a, b] of CAMINHOS) { if (a === sala) v.push(b); else if (b === sala) v.push(a); }
  return v;
}

// tipo = minijogo do telemóvel; pair = precisa de duas pessoas na mesma sala
export const TAREFAS = {
  lente:     { sala: 'farol',    tipo: 'rub' },
  pavio:     { sala: 'casa',     tipo: 'hold' },
  cartas:    { sala: 'casa',     tipo: 'order' },
  sintonia:  { sala: 'radio',    tipo: 'tune' },
  bandeiras: { sala: 'radio',    tipo: 'simon' },
  cabo:      { sala: 'cais',     tipo: 'circle' },
  bote:      { sala: 'cais',     tipo: 'pair', pair: true },
  rede:      { sala: 'armazem',  tipo: 'taps' },
  bomba:     { sala: 'cisterna', tipo: 'pump' },
  velas:     { sala: 'moinho',   tipo: 'pair', pair: true },
  milho:     { sala: 'moinho',   tipo: 'circle' },
  regar:     { sala: 'horta',    tipo: 'taps' },
  conchas:   { sala: 'gruta',    tipo: 'taps' },
  lampioes:  { sala: 'largo',    tipo: 'taps' },
};

// Feixe do farol: uma volta a cada BEAM_S segundos, a partir do farol
export const BEAM_S = 14;
export const BEAM_HALF = 0.16; // meia largura do feixe (radianos)
export function anguloSala(sala) {
  const f = SALAS.farol, s = SALAS[sala];
  return Math.atan2(s.y - f.y, s.x - f.x);
}
export function anguloFeixe(segundos) { return ((segundos / BEAM_S) * Math.PI * 2) % (Math.PI * 2); }

// caminho mais curto entre duas salas (lista das salas a percorrer, sem a de partida)
export function caminho(de, para) {
  if (de === para) return [];
  const prev = { [de]: null }, fila = [de];
  while (fila.length) {
    const x = fila.shift();
    for (const y of vizinhos(x)) if (!(y in prev)) { prev[y] = x; fila.push(y); }
  }
  if (!(para in prev)) return [];
  const r = []; for (let x = para; x !== de; x = prev[x]) r.unshift(x);
  return r;
}
