// Efeitos do mundo 3D da Pedalada: céu, água, nuvens, partículas no ar, rasto de velocidade e texturas.
import * as THREE from 'three';
import { aleatorio, fbm } from './mundo3d-modelos.js';

// ---------- texturas desenhadas em canvas ----------
export function texturaAsfalto() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 1024;
  const g = c.getContext('2d');
  g.fillStyle = '#54524f';
  g.fillRect(0, 0, 512, 1024);
  const r = aleatorio(7);
  // grão do alcatrão: pedrinhas claras e escuras
  for (let i = 0; i < 60000; i++) {
    const v = 40 + r() * 110;
    g.fillStyle = `rgba(${v + 4},${v + 2},${v},${0.18 + r() * 0.4})`;
    g.fillRect(r() * 512, r() * 1024, 1 + r() * 1.6, 1 + r() * 1.6);
  }
  // manchas largas (remendos, zonas gastas) e rodeiras
  for (let i = 0; i < 26; i++) {
    const x = r() * 512, y = r() * 1024, rad = 30 + r() * 110;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    const esc = r() < 0.55;
    gr.addColorStop(0, esc ? 'rgba(12,12,14,.22)' : 'rgba(120,120,125,.10)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  [150, 362].forEach((x) => { const gr = g.createLinearGradient(x - 34, 0, x + 34, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(10,10,12,.2)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - 34, 0, 68, 1024); });
  // fendas tapadas a alcatrão
  g.strokeStyle = 'rgba(8,8,9,.55)'; g.lineWidth = 2.2;
  for (let i = 0; i < 7; i++) {
    g.beginPath(); let x = 40 + r() * 430, y = r() * 1024; g.moveTo(x, y);
    for (let k = 0; k < 9; k++) { x += (r() - 0.5) * 46; y += 14 + r() * 26; g.lineTo(x, y); }
    g.stroke();
  }
  // linhas: laterais contínuas e a do meio tracejada, com tinta gasta
  function linha(x, w, y0, y1) {
    g.fillStyle = '#f2efe6'; g.fillRect(x, y0, w, y1 - y0);
    for (let i = 0; i < (y1 - y0) * 0.5; i++) { g.fillStyle = `rgba(84,82,79,${0.25 + r() * 0.45})`; g.fillRect(x + r() * w, y0 + r() * (y1 - y0), 1 + r() * 3, 1 + r() * 5); }
  }
  linha(20, 12, 0, 1024); linha(480, 12, 0, 1024); linha(250, 12, 0, 430);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// textura de pormenor do terreno (erva, terra): multiplica as cores por vértice
export function texturaTerreno() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  const img = g.createImageData(256, 256);
  const r = aleatorio(31);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    // ruído que se repete sem costuras
    const a = (x / 256) * Math.PI * 2, b = (y / 256) * Math.PI * 2;
    const n = fbm(Math.cos(a) * 2.2 + 7, Math.sin(a) * 2.2 + Math.cos(b) * 2.2) * 0.5 + fbm(Math.sin(b) * 5 + 3, Math.cos(a) * 5 + Math.sin(a) * 5) * 0.5;
    const v = Math.max(0, Math.min(255, 205 + n * 70 + (r() - 0.5) * 44));
    const o = (y * 256 + x) * 4;
    img.data[o] = v; img.data[o + 1] = v; img.data[o + 2] = v * 0.97; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function texturaNuvem(semente) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  const r = aleatorio(semente || 11);
  for (let i = 0; i < 34; i++) {
    const x = 36 + r() * 184, y = 58 + r() * 34 - Math.abs(x - 128) * 0.02, rad = 14 + r() * 32;
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, 'rgba(255,255,255,.5)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function texturaBrilho() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,.55)'); gr.addColorStop(0.5, 'rgba(255,255,255,.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export function texturaMeta(texto) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 1024, 0);
  gr.addColorStop(0, '#ff5a1f'); gr.addColorStop(0.5, '#ffb347'); gr.addColorStop(1, '#ff5a1f');
  g.fillStyle = gr; g.fillRect(0, 0, 1024, 128);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.fillStyle = (i + j) % 2 ? '#111' : '#fff'; g.fillRect(i * 16, j * 16, 16, 16); g.fillRect(896 + i * 16, j * 16, 16, 16); }
  g.fillStyle = '#1a0d00'; g.font = '900 86px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(texto || 'PEDALADA', 512, 68);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

const cachePlacas = new Map();
// placa de inclinação à entrada das rampas («7 %»), com a cor do gráfico
export function texturaPlaca(texto, cor) {
  const k = texto + cor;
  if (cachePlacas.has(k)) return cachePlacas.get(k);
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#fdfdfb'; g.beginPath(); g.roundRect(6, 6, 244, 244, 30); g.fill();
  g.lineWidth = 16; g.strokeStyle = cor; g.stroke();
  g.fillStyle = '#16181c'; g.font = '900 104px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(texto, 128, 118);
  g.fillStyle = cor; g.beginPath(); g.moveTo(52, 222); g.lineTo(204, 222); g.lineTo(204, 180); g.closePath(); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  cachePlacas.set(k, t);
  return t;
}

// ---------- céu: degradê de três cores, clarão à volta do sol e disco do sol ----------
export function criarCeu() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      cima: { value: new THREE.Color() }, meio: { value: new THREE.Color() }, horizonte: { value: new THREE.Color() },
      corSol: { value: new THREE.Color() }, dirSol: { value: new THREE.Vector3(0, 1, 0) }, forca: { value: 1 },
    },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `
      uniform vec3 cima; uniform vec3 meio; uniform vec3 horizonte; uniform vec3 corSol; uniform vec3 dirSol; uniform float forca;
      varying vec3 vDir;
      void main(){
        vec3 d = normalize(vDir);
        float h = clamp(d.y, -1.0, 1.0);
        float a = pow(max(h, 0.0), 0.5);
        vec3 c = mix(horizonte, meio, smoothstep(0.0, 0.38, a));
        c = mix(c, cima, smoothstep(0.3, 1.0, a));
        float s = max(dot(d, dirSol), 0.0);
        // clarão quente junto ao horizonte do lado do sol
        float faixa = exp(-abs(h) * 5.5);
        c += corSol * (pow(s, 5.0) * 0.55 * faixa + pow(s, 28.0) * 0.5 + pow(s, 240.0) * 1.4) * forca;
        c += vec3(1.0, 0.96, 0.86) * smoothstep(0.99955, 0.99985, s) * 14.0;
        if (h < 0.0) c = mix(c, horizonte * 0.92, smoothstep(0.0, -0.25, h));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const malha = new THREE.Mesh(new THREE.SphereGeometry(8000, 32, 20), mat);
  malha.renderOrder = -10;
  malha.frustumCulled = false;
  return { malha, mat };
}

// ---------- água: ondas, reflexo do céu e brilho do sol ----------
// Água (mar, lagoas, rios): ondulação miúda feita de ruído em várias escalas a correr em sentidos diferentes, reflexo do
// céu que cresce com o ângulo rasante (Fresnel), cor do fundo a escurecer com a profundidade, brilho do sol a faiscar
// e, nos rios (opc.rio), corrente no sentido do leito, espuma junto às margens e margem a desfazer-se na terra.
export function criarMaterialAgua(leve, opc) {
  const rio = !!(opc && opc.rio);
  return new THREE.ShaderMaterial({
    transparent: true, fog: false, depthWrite: !rio,
    uniforms: {
      tempo: { value: 0 }, rasa: { value: new THREE.Color(0x2fd0c8) }, funda: { value: new THREE.Color(0x0b4f8a) },
      ceu: { value: new THREE.Color() }, corSol: { value: new THREE.Color() }, dirSol: { value: new THREE.Vector3() },
      nevCor: { value: new THREE.Color() }, nevPerto: { value: 100 }, nevLonge: { value: 2000 }, centro: { value: new THREE.Vector3() }, raioRaso: { value: 700 },
      corrente: { value: new THREE.Vector2(0, 0) },
    },
    vertexShader: 'varying vec3 vMundo; varying vec2 vUvA; void main(){ vUvA = uv; vec4 w = modelMatrix * vec4(position,1.0); vMundo = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `
      uniform float tempo; uniform vec3 rasa; uniform vec3 funda; uniform vec3 ceu; uniform vec3 corSol; uniform vec3 dirSol;
      uniform vec3 nevCor; uniform float nevPerto; uniform float nevLonge; uniform vec3 centro; uniform float raioRaso; uniform vec2 corrente;
      varying vec3 vMundo; varying vec2 vUvA;
      float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float rd(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
      // altura da ondulação: camadas a andar em sentidos cruzados
      float alt(vec2 p){
        vec2 c = corrente * tempo;
        float a = rd(p * 0.35 + vec2(tempo * 0.22, tempo * 0.13) - c * 0.35) * 0.55;
        a += rd(p * 0.9 + vec2(-tempo * 0.31, tempo * 0.24) - c * 0.9) * 0.3;
        ${leve ? '' : `a += rd(p * 2.3 + vec2(tempo * 0.5, -tempo * 0.42) - c * 2.3) * 0.16;
        a += rd(p * 5.7 + vec2(-tempo * 0.8, -tempo * 0.6) - c * 5.7) * 0.08;`}
        return a;
      }
      void main(){
        vec2 p = ${rio ? 'vec2(vUvA.x * 7.6, vUvA.y * 8.0)' : 'vMundo.xz'};
        float dc = length(cameraPosition - vMundo);
        // longe, a ondulação miúda esbate-se para não cintilar
        float e = 0.18 + dc * 0.004;
        float a0 = alt(p), ax = alt(p + vec2(e, 0.0)), az = alt(p + vec2(0.0, e));
        float forca = ${rio ? '0.5' : '0.75'} / (1.0 + dc * 0.012);
        vec3 n = normalize(vec3((a0 - ax) / e * forca, 1.0, (a0 - az) / e * forca));
        vec3 ver = normalize(cameraPosition - vMundo);
        float fres = 0.02 + 0.98 * pow(1.0 - max(dot(ver, n), 0.0), 5.0);
        ${rio ? `float margem = min(vUvA.x, 1.0 - vUvA.x) * 2.0;
        vec3 base = mix(rasa, funda, smoothstep(0.0, 0.7, margem));`
    : `float dist = length(vMundo.xz - centro.xz);
        vec3 base = mix(rasa, funda, smoothstep(40.0, raioRaso, dist));`}
        base *= 0.8 + 0.4 * a0;
        // reflexo do céu: mais claro para o horizonte
        vec3 refl = reflect(-ver, n);
        vec3 ceuR = mix(nevCor, ceu, pow(clamp(refl.y, 0.0, 1.0), 0.45));
        vec3 c = mix(base, ceuR, clamp(fres, 0.0, 0.85));
        float s = max(dot(refl, dirSol), 0.0);
        c += corSol * (pow(s, 120.0) * 0.9 + pow(s, 900.0) * 7.0);
        float alfa = 0.96;
        ${rio ? `// espuma: junto às margens e em fiadas que descem com a corrente
        float esp = rd(vec2(vUvA.x * 9.0, vUvA.y * 3.0 - tempo * 1.4)) * rd(p * 1.7 - corrente * tempo * 1.7);
        float eb = smoothstep(0.34, 0.0, margem) * smoothstep(0.18, 0.5, esp + 0.2) + smoothstep(0.62, 0.8, esp) * 0.5;
        c = mix(c, vec3(0.93, 0.96, 0.97), clamp(eb, 0.0, 0.85));
        alfa = 0.94 * smoothstep(0.0, 0.14, margem);` : ''}
        c = mix(c, nevCor, smoothstep(nevLonge * 0.35, nevLonge, dc) * 0.7);
        gl_FragColor = vec4(c, alfa);
      }`,
  });
}

// Queda de água: fios brancos a cair, mais abertos em cima, espuma em baixo.
export function criarMaterialQueda() {
  return new THREE.ShaderMaterial({
    transparent: true, fog: false, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { tempo: { value: 0 }, nevCor: { value: new THREE.Color() }, nevLonge: { value: 2000 }, cor: { value: new THREE.Color(0xdfeef2) } },
    vertexShader: 'varying vec3 vMundo; varying vec2 vUvA; void main(){ vUvA = uv; vec4 w = modelMatrix * vec4(position,1.0); vMundo = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `
      uniform float tempo; uniform vec3 nevCor; uniform float nevLonge; uniform vec3 cor;
      varying vec3 vMundo; varying vec2 vUvA;
      float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float rd(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
      void main(){
        // vUvA.y: 0 em cima, 1 em baixo; a água acelera a cair
        float y = vUvA.y, q = y * y * 2.2 + y * 0.6;
        float f = rd(vec2(vUvA.x * 26.0, q * 5.0 - tempo * 3.2)) * 0.6 + rd(vec2(vUvA.x * 61.0, q * 9.0 - tempo * 4.6)) * 0.4;
        float larg = rd(vec2(vUvA.x * 7.0, q * 1.5 - tempo * 1.1));
        float a = smoothstep(0.2, 0.62, f * 0.75 + larg * 0.45);
        float lados = smoothstep(0.0, 0.16, min(vUvA.x, 1.0 - vUvA.x));
        float espuma = smoothstep(0.78, 1.0, y);
        a = clamp(a + espuma * 0.7, 0.0, 1.0) * lados * (0.82 + 0.18 * smoothstep(0.0, 0.06, y));
        vec3 c = mix(cor * 0.72, vec3(1.0), smoothstep(0.45, 0.9, f) * 0.8 + espuma * 0.5);
        float dc = length(cameraPosition - vMundo);
        c = mix(c, nevCor, smoothstep(nevLonge * 0.35, nevLonge, dc) * 0.7);
        gl_FragColor = vec4(c, a * 0.95);
      }`,
  });
}

// ---------- partículas no ar (pólen, folhas, neve, maresia) que passam a correr com a velocidade ----------
export function criarParticulas(n) {
  const L = 46;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(n * 3), fase = new Float32Array(n);
  const r = aleatorio(99);
  for (let i = 0; i < n; i++) { pos[i * 3] = r() * L; pos[i * 3 + 1] = r() * L; pos[i * 3 + 2] = r() * L; fase[i] = r() * 6.28; }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('fase', new THREE.BufferAttribute(fase, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { tempo: { value: 0 }, cor: { value: new THREE.Color(0xffd98a) }, tamanho: { value: 1 }, queda: { value: 0.15 }, vento: { value: new THREE.Vector3(0.6, 0, 0.3) }, brilho: { value: 1 }, escala: { value: 1 }, L: { value: L } },
    vertexShader: `
      uniform float tempo; uniform float tamanho; uniform float queda; uniform vec3 vento; uniform float escala; uniform float L;
      attribute float fase; varying float vA;
      void main(){
        vec3 p = position + vento * tempo;
        p.y -= queda * tempo;
        p.x += sin(tempo * 0.7 + fase) * 0.6; p.y += cos(tempo * 0.5 + fase * 1.7) * 0.4;
        // a nuvem de partículas repete-se num cubo à volta da câmara
        p = mod(p - cameraPosition, L) - L * 0.5 + cameraPosition;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        float d = -mv.z;
        vA = smoothstep(L * 0.5, L * 0.3, d) * smoothstep(0.6, 3.0, d) * (0.55 + 0.45 * sin(tempo * 2.3 + fase * 5.0));
        gl_PointSize = tamanho * escala * (0.6 + 0.6 * fract(fase * 3.7)) / max(d, 0.5);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 cor; uniform float brilho; varying float vA;
      void main(){ vec2 q = gl_PointCoord - 0.5; float r = length(q); float a = smoothstep(0.5, 0.0, r); gl_FragColor = vec4(cor * brilho * (0.6 + a), a * a * vA); }`,
  });
  const pontos = new THREE.Points(geo, mat);
  pontos.frustumCulled = false;
  pontos.renderOrder = 5;
  return { pontos, mat };
}

// riscos de velocidade: aparecem acima dos ~35 km/h e alongam-se com a velocidade
export function criarRiscos(n) {
  const L = 40;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(n * 6), ponta = new Float32Array(n * 2);
  const r = aleatorio(123);
  for (let i = 0; i < n; i++) {
    const x = r() * L, y = r() * L, z = r() * L;
    pos.set([x, y, z, x, y, z], i * 6);
    ponta[i * 2] = 0; ponta[i * 2 + 1] = 1;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('ponta', new THREE.BufferAttribute(ponta, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { frente: { value: new THREE.Vector3(1, 0, 0) }, comprimento: { value: 0 }, forca: { value: 0 }, cor: { value: new THREE.Color(0xfff2d0) }, L: { value: L } },
    vertexShader: `
      uniform vec3 frente; uniform float comprimento; uniform float L; attribute float ponta; varying float vA;
      void main(){
        vec3 p = mod(position - cameraPosition, L) - L * 0.5 + cameraPosition;
        p += frente * ponta * comprimento;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        float d = -mv.z;
        // só nas margens da imagem, para não tapar a estrada
        vec4 pr = projectionMatrix * mv;
        float lado = smoothstep(0.25, 0.8, abs(pr.x / max(pr.w, 0.001)));
        vA = (1.0 - ponta) * smoothstep(L * 0.5, L * 0.25, d) * smoothstep(1.5, 5.0, d) * lado;
        gl_Position = pr;
      }`,
    fragmentShader: 'uniform vec3 cor; uniform float forca; varying float vA; void main(){ gl_FragColor = vec4(cor, vA * forca); }',
  });
  const linhas = new THREE.LineSegments(geo, mat);
  linhas.frustumCulled = false;
  linhas.renderOrder = 6;
  return { linhas, mat };
}

// rasto aerodinâmico atrás do ciclista (só a alta velocidade)
export function criarRasto() {
  const g = new THREE.Group();
  const c = document.createElement('canvas');
  c.width = 256; c.height = 32;
  const x = c.getContext('2d');
  const gr = x.createLinearGradient(0, 0, 256, 0);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.75, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 256, 32);
  const gy = x.createLinearGradient(0, 0, 0, 32);
  gy.addColorStop(0, 'rgba(0,0,0,1)'); gy.addColorStop(0.5, 'rgba(0,0,0,0)'); gy.addColorStop(1, 'rgba(0,0,0,1)');
  x.globalCompositeOperation = 'destination-out'; x.fillStyle = gy; x.fillRect(0, 0, 256, 32);
  const tex = new THREE.CanvasTexture(c);
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, color: 0xffe2b0, opacity: 0, fog: false });
  [[1.25, 0.24, 0], [0.95, 0.2, 0.5], [0.5, 0.16, 0], [1.05, -0.22, -0.4], [0.7, -0.18, 0.9]].forEach((p, i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.16), mat);
    m.position.set(-0.5, p[0], p[1]); m.rotation.x = p[2]; m.userData.fase = i * 1.3;
    g.add(m);
  });
  function atualizar(v, tempo) {
    const f = Math.max(0, Math.min(1, (v - 10) / 9));
    mat.opacity = f * 0.5;
    g.visible = f > 0.01;
    g.children.forEach((m) => {
      const len = (1.2 + f * 3.4) * (0.8 + 0.2 * Math.sin(tempo * 9 + m.userData.fase));
      m.scale.x = len; m.position.x = -0.35 - len / 2;
    });
  }
  return { grupo: g, atualizar };
}

// passe final de cor: mais saturação, contraste suave e vinheta
export const PasseCor = {
  uniforms: { tDiffuse: { value: null }, saturacao: { value: 1.2 }, vinheta: { value: 0.3 }, contraste: { value: 1.06 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float saturacao; uniform float vinheta; uniform float contraste; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(vec3(l), c.rgb, saturacao);
      c.rgb = (c.rgb - 0.18) * contraste + 0.18;
      vec2 q = vUv - 0.5;
      c.rgb *= 1.0 - vinheta * smoothstep(0.25, 0.85, dot(q, q) * 2.0);
      gl_FragColor = vec4(max(c.rgb, 0.0), c.a);
    }`,
};
