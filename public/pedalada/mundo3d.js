// Mundo 3D da Pedalada (Three.js). A estrada segue o perfil do circuito (com o relevo ampliado para
// se sentir a subir e a descer), e cada circuito tem a sua luz, vegetação, casas e monumentos.
// Usado no telemóvel e na TV (Chromecast, em modo leve). O mundo é gerado aos troços de 400 m.
import * as THREE from 'three';
import { TEMAS } from './mundo3d-temas.js';
import { h2, ruido, fbm, suave, aleatorio, modelo, ehPlanta, criarRotor, criarCiclista, criarPeao, Construtor, definirDetalhe } from './mundo3d-modelos.js';
import { carregarCorpos } from './mundo3d-corpo-real.js';
// ciclistas realistas: ligados por omissão; ?corpos=antigos volta aos de antes
const CORPOS_NOVOS = new URLSearchParams(location.search).get('corpos') !== 'antigos';
import * as FX from './mundo3d-efeitos.js';
import * as REAL from './mundo3d-real.js';
import * as CIDADE from './mundo3d-cidade.js';
import * as AGUA from './mundo3d-agua.js';
import * as MAPA from './mundo3d-mapa.js';
const BASE_MAPA = new URL('./', import.meta.url).href;

const P = (window.Pedalada = window.Pedalada || {});
const C = P.Circuitos;

const TROCO = 400; // metros por troço de mundo
let EX = 1.8; // (os circuitos reais pedem menos: «exagero»)  ampliação vertical do relevo da estrada: 5 % vê-se como 9 %
const LATS_BASE = [-560, -400, -290, -205, -145, -100, -68, -46, -31, -27.5, -24, -21, -14, -9.5, -5.9, 5.9, 9.5, 14, 21, 24, 27.5, 31, 46, 68, 100, 145, 205, 290, 400, 560];
// gráficos novos: mais uma coluna de cada lado, a descer, para as encostas ao longe terem corpo de serra e não parecerem folhas soltas
// números de camisola dos outros ciclistas (só algarismos que se leem bem ao espelho; o 8 fica para quem pedala)
const NUMEROS = [1, 10, 11, 18, 80, 81, 88, 101, 108, 110, 111, 118, 181, 188];
// árvores antigas que têm par nos gráficos novos (alamedas e árvores soltas)
const NOVAS = { cipreste: 'r_cipreste', palmeira: 'r_palmeira', manso: 'r_manso', oliveira: 'r_oliveira', flor: 'r_flor', folhosa: 'r_folhosa', pinheiro: 'r_pinheiro' };
// cidade de um circuito real: malha mais fina até 100 m, para o cais, os jardins e as praças do mapa ficarem com o feitio certo
const LATS_MAPA_C = (() => { const l = [5.9, 9.5, 14, 19, 24, 29, 34, 40, 46, 53, 60, 68, 78, 90, 104, 122, 145, 205, 290, 400, 560]; return l.map((x) => -x).reverse().concat(l); })();
const LARGO_MARCO = { basilica: 58, forte: 92, farol: 24, chafariz: 9, igreja: 30, capelaNeiva: 9 };
const LATS_REAL = [-900].concat(LATS_BASE, [900]);
// trilho de BTT: o terreno chega até 2,5 m do eixo (o caminho tem 3 m e uma borda de folhas)
// (mais colunas junto ao caminho para a falésia cair a pique e a parede de rocha subir logo a seguir à borda)
// secção da levada, de dentro (lado do caminho) para fora: [distância à borda do caminho, altura] em metros
const PERFIL_LEVADA = [[0.02, 0], [0.02, 0.12], [0.14, 0.12], [0.14, -0.18], [0.62, -0.18], [0.62, 0.2], [0.76, 0.2], [0.76, -0.25]];
const LATS_TRILHO = LATS_REAL.flatMap((l) => (l === -5.9 ? [-6.5, -4.2, -3, -2.5] : l === 5.9 ? [2.5, 3, 4.2, 6.5] : [l]));
const CAMARAS = ['seguir', 'longe', 'perto', 'guiador', 'lado', 'drone', 'frente'];
const NOMES_CAMARAS = { seguir: 'Atrás', longe: 'Atrás, de longe', perto: 'Rente à estrada', guiador: 'Guiador', lado: 'De lado', drone: 'Aérea', frente: 'De frente' };

const CORES_CAMISOLAS = [0x2a7de1, 0xf2c94c, 0x27ae60, 0x8e44ad, 0x111111, 0xffffff, 0xe67e22, 0x16a085, 0xc0392b, 0xff4fa3];
const CORES_PELE = [0xf1c7a0, 0xe0ac80, 0xc68642, 0x8d5524, 0xf5d5bc];

async function carregarBloom() {
  // os passes de pós-processamento vêm do Three.js (pasta addons); se faltarem, a app funciona sem brilho
  const [a, b, c, d, e] = await Promise.all([
    import('three/addons/postprocessing/EffectComposer.js'), import('three/addons/postprocessing/RenderPass.js'),
    import('three/addons/postprocessing/UnrealBloomPass.js'), import('three/addons/postprocessing/OutputPass.js'),
    import('three/addons/postprocessing/ShaderPass.js'),
  ]);
  return { EffectComposer: a.EffectComposer, RenderPass: b.RenderPass, UnrealBloomPass: c.UnrealBloomPass, OutputPass: d.OutputPass, ShaderPass: e.ShaderPass };
}
let PP = null, ppFalhou = false;
const ppPronto = carregarBloom().then((m) => { PP = m; }, (e) => { ppFalhou = true; console.warn('Sem pós-processamento:', e && e.message); });

function criarMundo(canvas, opcoes) {
  opcoes = opcoes || {};
  const leve = !!opcoes.leve;
  // qualidade: 0 = leve (Chromecast), 1 = média, 2 = alta. Em «auto» desce sozinha se o aparelho não aguentar.
  let qualidade = leve ? 0 : opcoes.qualidade === 'media' ? 1 : 2;
  definirDetalhe(leve ? 0 : 1);
  const qualidadeFixa = leve || !!opcoes.qualidade;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const dpr = window.devicePixelRatio || 1;
  const prDe = (q) => Math.min(dpr, q === 2 ? 1.6 : q === 1 ? 1.2 : 1);
  renderer.setPixelRatio(prDe(qualidade));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = !leve;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const cena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(58, 1, 0.25, 12000);
  const hemi = new THREE.HemisphereLight(0xdfefff, 0x4a5a3a, 1.0);
  const sol = new THREE.DirectionalLight(0xfff1d6, 3);
  const dirSol = new THREE.Vector3(0.45, 0.4, 0.35).normalize();
  sol.castShadow = !leve;
  sol.shadow.mapSize.set(2048, 2048);
  Object.assign(sol.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, near: 1, far: 320 });
  sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.06;
  cena.add(hemi, sol, sol.target);

  const ceu = FX.criarCeu();
  cena.add(ceu.malha);
  const brilhoSol = new THREE.Sprite(new THREE.SpriteMaterial({ map: FX.texturaBrilho(), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, fog: false, transparent: true }));
  brilhoSol.scale.setScalar(2600); brilhoSol.renderOrder = -9;
  cena.add(brilhoSol);

  // reflexos (metal da bicicleta, vidros, água): mapa de ambiente tirado do próprio céu
  const pmrem = leve ? null : new THREE.PMREMGenerator(renderer);
  let ambiente = null;

  // nuvens
  const nuvens = new THREE.Group();
  const texNuvens = [FX.texturaNuvem(11), FX.texturaNuvem(29), FX.texturaNuvem(47)];
  cena.add(nuvens);
  // camadas de serras ao longe
  const aneis = new THREE.Group();
  cena.add(aneis);
  // balões de ar quente
  const baloes = new THREE.Group();
  cena.add(baloes);

  // mar / rio e lagoas
  const matAgua = FX.criarMaterialAgua(leve);
  const mar = new THREE.Mesh(new THREE.PlaneGeometry(24000, 24000), matAgua);
  mar.rotation.x = -Math.PI / 2; mar.visible = false; mar.renderOrder = 1;
  cena.add(mar);
  const lagos = new THREE.Group();
  cena.add(lagos);
  const materiaisAgua = [matAgua];
  // mar de nuvens (Madeira): sobe-se através dele
  const matMarNuvens = new THREE.MeshBasicMaterial({ map: (() => { const t = FX.texturaNuvem(71); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(26, 40); return t; })(), transparent: true, depthWrite: false, fog: false, opacity: 0.96 });
  const marNuvens = new THREE.Mesh(new THREE.PlaneGeometry(26000, 26000), matMarNuvens);
  marNuvens.rotation.x = -Math.PI / 2; marNuvens.visible = false; marNuvens.renderOrder = 2;
  const fundoNuvens = new THREE.Mesh(new THREE.PlaneGeometry(26000, 26000), new THREE.MeshBasicMaterial({ fog: false }));
  fundoNuvens.rotation.x = -Math.PI / 2; fundoNuvens.visible = false;
  cena.add(marNuvens, fundoNuvens);

  // materiais partilhados
  const STD = (o) => (leve ? new THREE.MeshLambertMaterial({ color: o.color, map: o.map, vertexColors: o.vertexColors, side: o.side }) : new THREE.MeshStandardMaterial(o));
  const texAsfalto = FX.texturaAsfalto();
  const matEstrada = STD({ map: texAsfalto, roughness: 0.86, metalness: 0.0, envMapIntensity: 0.12 });
  const matTerreno = STD({ vertexColors: true, map: FX.texturaTerreno(), roughness: 0.95, metalness: 0, envMapIntensity: 0.25 });
  const matPasseio = STD({ color: 0xe2d2b0, roughness: 0.9, envMapIntensity: 0.1 });
  const matLancil = new THREE.MeshBasicMaterial({ vertexColors: true });
  const matObj = STD({ vertexColors: true, roughness: 0.82, metalness: 0.02, envMapIntensity: 0.35 });
  // monumentos de granito: o mesmo material com aparelho de cantaria desenhado no sombreador (fiadas de 46 cm, juntas
  // desencontradas, cada pedra com o seu tom). Só pinta as partes cinzentas do modelo: vidros, madeiras, cal e telhas ficam como são.
  const matPedra = matObj.clone();
  matPedra.roughness = 0.9;
  matPedra.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPosO; varying vec3 vNorO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPosO = position; vNorO = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPosO; varying vec3 vNorO;').replace('#include <color_fragment>', `#include <color_fragment>
      {
        vec3 nA = abs(vNorO);
        vec2 q = nA.y > 0.7 ? vPosO.xz : (nA.x > nA.z ? vPosO.zy : vPosO.xy);
        vec2 bl = vec2(0.92, 0.46);
        float fila = floor(q.y / bl.y), ux = q.x / bl.x + 0.5 * mod(fila, 2.0);
        vec2 f = vec2(fract(ux), fract(q.y / bl.y));
        float longe = smoothstep(0.1, 0.4, max(fwidth(q.x), fwidth(q.y)));
        float junta = smoothstep(0.0, 0.04, f.x) * smoothstep(1.0, 0.96, f.x) * smoothstep(0.0, 0.08, f.y) * smoothstep(1.0, 0.92, f.y);
        float tom = fract(sin(dot(vec2(floor(ux), fila), vec2(12.9898, 78.233))) * 43758.5453);
        float mancha = 0.5 + 0.5 * sin(q.x * 0.37 + sin(q.y * 0.23) * 2.0) * sin(q.y * 0.31 + q.x * 0.11);
        vec3 cP = diffuseColor.rgb;
        float sat = max(max(cP.r, cP.g), cP.b) - min(min(cP.r, cP.g), cP.b), lum = dot(cP, vec3(0.3, 0.59, 0.11));
        float mk = (1.0 - smoothstep(0.13, 0.19, sat)) * smoothstep(0.24, 0.32, lum) * (1.0 - smoothstep(0.76, 0.86, lum));
        float ped = mix((0.66 + 0.34 * junta) * (0.84 + 0.3 * tom), 0.97, longe) * (0.86 + 0.2 * mancha);
        // o granito de Viana é quente (amarelado), com pátina mais escura
        diffuseColor.rgb = mix(cP, cP * ped * vec3(0.98, 0.94, 0.85), mk);
      }`);
  };
  matPedra.customProgramCacheKey = () => 'pedraCantaria';
  const DE_PEDRA = { basilicaSantaLuzia: 1, forteSantiago: 1, farolMontedor: 1, chafarizViana: 1, vasoFlores: 1 };
  const matFolha = STD({ vertexColors: true, roughness: 0.9, metalness: 0, envMapIntensity: 0.2, side: THREE.DoubleSide });
  const matLuz = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true });
  const matOlho = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.9, 1.2) });
  const geoOlho = new THREE.BoxGeometry(0.12, 0.03, 0.2); geoOlho.userData.partilhada = true;
  const texMeta = FX.texturaMeta('PEDALADA');
  const matMeta = new THREE.MeshBasicMaterial({ map: texMeta, side: THREE.DoubleSide });
  const matArco = STD({ color: 0xff5a1f, roughness: 0.4, metalness: 0.2 });
  const geoArco = new THREE.CylinderGeometry(0.32, 0.32, 1, 12); geoArco.userData.partilhada = true;
  const geoFaixa = new THREE.PlaneGeometry(10.6, 1.3); geoFaixa.userData.partilhada = true;
  const geoPlaca = new THREE.PlaneGeometry(1.5, 1.5); geoPlaca.userData.partilhada = true;
  const geoBaliza = new THREE.BoxGeometry(0.07, 0.62, 0.11); geoBaliza.translate(0, 0.31, 0); geoBaliza.userData.partilhada = true;
  const geoPoste = new THREE.BoxGeometry(0.2, 1.1, 0.14); geoPoste.translate(0, 0.55, 0); geoPoste.userData.partilhada = true;
  const matPoste = STD({ color: 0xf6f6f2, roughness: 0.6 });
  const matPosteTopo = STD({ color: 0xd32f2f, roughness: 0.5 });
  const matRotor = STD({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide });

  if (opcoes.real !== false) {
    REAL.carregar(renderer, { leve }).then((r) => {
      real = r; cena.add(r.ceu.malha);
      if (perfil && tema.real) definirCircuito(perfil);
    }, (e) => { realFalhou = true; console.warn('Sem gráficos novos:', e && e.message); });
  }

  // partículas, riscos de velocidade e rasto do ciclista
  const particulas = FX.criarParticulas(leve ? 140 : 520);
  cena.add(particulas.pontos);
  const riscos = leve ? null : FX.criarRiscos(110);
  if (riscos) cena.add(riscos.linhas);
  const rasto = FX.criarRasto();

  // corpos realistas: carregam em segundo plano (no modo leve e na TV só a versão reduzida); a imagem espera por eles
  // e, quando chegam, o ciclista e os bots são refeitos com os corpos novos
  let corposEstado = CORPOS_NOVOS ? 'a carregar' : 'desligado';
  if (CORPOS_NOVOS) carregarCorpos({ soLeve: leve }).then(() => { corposEstado = 'ok'; refazerGente(); }, (e) => { corposEstado = 'falhou'; console.warn('Sem corpos novos:', e && e.message); });
  let ultimoCiclista = null;
  function refazerGente() { definirCiclista(ultimoCiclista); trocarBicisBots(); }
  // se a imagem ficar lenta com os corpos novos, os bots (e depois quem joga) passam à versão reduzida
  let forcarLeve = 0, medT = 0, medN = 0, medDesde = 0;
  function medirFluidez(dt) {
    if (corposEstado !== 'ok' || leve || forcarLeve >= 2) return;
    medDesde += dt; if (medDesde < 6) return; // ignora o arranque
    medT += dt; medN++;
    if (medT >= 8) {
      const fps = medN / medT; medT = 0; medN = 0;
      if (fps < 26) { forcarLeve++; console.warn('Fluidez baixa (' + fps.toFixed(1) + ' fps): corpos reduzidos, nível ' + forcarLeve); if (forcarLeve >= 2 && ciclista.detalhe) ciclista.detalhe(true); }
    }
  }
  let ciclista = criarCiclista({ sombras: !leve, rico: !leve, simples: leve });
  // o ciclista recebe as sombras das árvores e das casas, para assentar na cena
  const assentar = (c) => { if (!leve) c.grupo.traverse((o) => { if (o.isMesh && o.material && o.material.isMeshStandardMaterial) o.receiveShadow = true; }); };
  assentar(ciclista);
  ciclista.grupo.add(rasto.grupo);
  cena.add(ciclista.grupo);
  // troca o ciclista (homem, mulher ou criança, com as cores escolhidas no perfil)
  function definirCiclista(o) {
    ultimoCiclista = o;
    o = o || {};
    cena.remove(ciclista.grupo);
    ciclista = criarCiclista({ sombras: !leve, rico: !leve, simples: leve, btt: !!(tema.trilho || tema.btt), tipo: o.tipo, cores: { camisola: o.camisola, pele: o.pele, cabelo: o.cabelo, quadro: o.quadro } });
    if (forcarLeve >= 2 && ciclista.detalhe) ciclista.detalhe(true);
    assentar(ciclista);
    ciclista.grupo.add(rasto.grupo);
    cena.add(ciclista.grupo);
    ciclista.grupo.visible = modoMundo === 'bici';
    modoAnt = '';
    cfgCic = o;
    if (corredor) { cena.remove(corredor.grupo); corredor = null; }
    const cr = /^(crianca|menin)/.test(o.tipo || '');
    if (cr !== comCriancas) { comCriancas = cr; trocarBicisBots(); trocarPeoes(); }
  }
  // modo 'corrida' (passadeira): o jogador é um corredor na estrada, com outros corredores e ciclistas à volta
  let modoMundo = 'bici', corredor = null, cfgCic = {}, faseCorrida = 0;
  function criarCorredor() {
    const o = cfgCic || {};
    corredor = criarPeao({ tipo: o.tipo || 'homem', camisola: o.camisola || '#e63946', calcas: 0x1b1b1b, pele: o.pele || '#e8b896', cabelo: o.cabelo || '#3a2a1c', correr: true, sombras: !leve });
    cena.add(corredor.grupo);
  }
  function definirModo(m) {
    m = m === 'corrida' || m === 'caminhada' ? m : 'bici';
    if (m === modoMundo) return;
    modoMundo = m;
    ciclista.grupo.visible = m === 'bici';
    if (corredor) corredor.grupo.visible = m !== 'bici';
    bots.forEach((b) => { b.ativo = false; });
    modoAnt = '';
  }

  // bots: ciclistas na estrada (nos dois sentidos) e peões a caminhar ou a correr no passeio
  const rBot = aleatorio(4242);
  const escolher = (l) => l[Math.floor(rBot() * l.length)];
  const bots = [];
  const nCic = leve ? 3 : 6, nPeoes = leve ? 6 : 14;
  // homens e mulheres; só há crianças entre os outros quando quem joga escolheu um ciclista criança
  const TIPOS_BOT = ['homem', 'mulher', 'homem', 'mulher', 'homem', 'mulher'], TIPOS_BOT_CRIANCA = ['homem', 'mulher', 'menina', 'menino', 'mulher', 'menino'];
  let comCriancas = false;
  const tipoBot = (i) => (comCriancas ? TIPOS_BOT_CRIANCA : TIPOS_BOT)[i % TIPOS_BOT.length];
  const ciclistaBot = (i, btt) => criarCiclista({ sombras: !leve, simples: leve, btt, tipo: tipoBot(i), numero: NUMEROS[(i * 5 + 3) % NUMEROS.length], cores: { camisola: CORES_CAMISOLAS[(i * 7 + 2) % CORES_CAMISOLAS.length], camisola2: CORES_CAMISOLAS[(i * 3 + 5) % CORES_CAMISOLAS.length], quadro: CORES_CAMISOLAS[(i * 5 + 1) % CORES_CAMISOLAS.length], pele: CORES_PELE[i % CORES_PELE.length], capacete: CORES_CAMISOLAS[(i * 11 + 4) % CORES_CAMISOLAS.length], acento: CORES_CAMISOLAS[(i * 13 + 3) % CORES_CAMISOLAS.length] } });
  for (let i = 0; i < nCic; i++) {
    const m = ciclistaBot(i, false);
    cena.add(m.grupo);
    const base = rBot();
    bots.push({ tipo: 'bici', i, m, base, sentido: i % 3 === 2 ? -1 : 1, potencia: 120 + base * 160, s: 0, v: 6, pedal: rBot() * 6, roda: 0, lat: 0, ativo: false });
  }
  function trocarBicisBots() {
    for (const b of bots) if (b.tipo === 'bici') {
      cena.remove(b.m.grupo); b.m = ciclistaBot(b.i, !!tema.trilho); cena.add(b.m.grupo);
      b.potencia = /^men/.test(tipoBot(b.i)) ? 60 + b.base * 50 : 120 + b.base * 160; // as crianças pedalam mais devagar
    }
  }
  function trocarPeoes() {
    for (const b of bots) if (b.peao) {
      const vis = b.m.grupo.visible; cena.remove(b.m.grupo);
      b.m = criarPeao(Object.assign({}, b.peao, { tipo: comCriancas && b.peao.correr === false && b.k % 3 === 0 ? (b.k % 2 ? 'menino' : 'menina') : undefined }));
      b.m.grupo.scale.setScalar(b.esc); b.m.grupo.visible = vis; cena.add(b.m.grupo);
    }
  }
  for (let i = 0; i < nPeoes; i++) {
    const correr = i % 2 === 1;
    const peao = { camisola: escolher(CORES_CAMISOLAS), calcas: correr ? 0x1b1b1b : escolher([0x34495e, 0x2c3e50, 0x7f8c8d, 0x5d4037, 0x1a237e]), pele: escolher(CORES_PELE), cabelo: escolher([0x2b1b10, 0x5a3a20, 0xd9b26f, 0x111111, 0x8a4b2a]), correr, sombras: !leve, variante: Math.floor(rBot() * 20) };
    const m = criarPeao(peao), esc = 0.92 + rBot() * 0.16;
    m.grupo.scale.setScalar(esc);
    cena.add(m.grupo);
    bots.push({ tipo: correr ? 'correr' : 'andar', m, peao, esc, k: i, sentido: rBot() < 0.5 ? 1 : -1, v: correr ? 2.6 + rBot() * 1.2 : 1.1 + rBot() * 0.5, s: 0, fase: rBot() * 6, lat: 0, ativo: false });
  }

  // gráficos novos (texturas fotográficas, árvores com folhagem): carregam em segundo plano e só entram nos temas que os pedem
  let real = null, realFalhou = opcoes.real === false, cidFalhou = false;
  // ao arrancar, a imagem só aparece quando os gráficos novos (e a cidade, e o brilho) estão prontos:
  // antes via-se por instantes o aspeto antigo, que depois era trocado pelo novo
  let inicioEspera = 0, aMostrar = true;
  function esconderAteCarregar() { aMostrar = false; inicioEspera = performance.now(); canvas.style.transition = 'none'; canvas.style.opacity = '0'; }
  esconderAteCarregar();
  function aCarregar() {
    if (performance.now() - inicioEspera > 15000) return false; // nunca fica às escuras por muito tempo
    if (corposEstado === 'a carregar') return true;
    if (usarBloom && !leve && !PP && !ppFalhou) return true;
    if (perfil && C.dadosReais && C.dadosReais(perfil.info) && !mapa && !mapaFalhou) return true;
    if (!tema.real || realFalhou) return false;
    if (!real) return true;
    return !!(tema.real.cidade && !cid && !cidFalhou);
  }
  const usarReal = () => !!(real && tema.real);
  // cidades: as texturas e os materiais só se preparam quando se escolhe um circuito de cidade
  let cid = null, cidAPedir = false;
  const cidadeDoTema = () => (usarReal() && tema.real.cidade && cid ? CIDADE.CIDADES[tema.real.cidade] : null);
  function pedirCidade() {
    if (cid || cidAPedir || !real) return;
    cidAPedir = true;
    esconderAteCarregar(); // a primeira volta numa cidade também espera pelas texturas da cidade
    REAL.carregarCidade(real, renderer).then(() => { cid = CIDADE.preparar(real, { leve }); if (perfil && tema.real && tema.real.cidade) definirCircuito(perfil); },
      (e) => { cidFalhou = true; console.warn('Sem cidade:', e && e.message); });
  }
  // circuitos reais (relevo e edifícios de mapas): os dados carregam quando se escolhe o circuito
  let mapa = null, mapaFalhou = false, malhaLonge = null;
  const mapas = new Map();
  function pedirMapa(p) {
    const R = C.dadosReais ? C.dadosReais(p.info) : null, id = p.info.id;
    mapa = null; mapaFalhou = false;
    if (!R) return;
    const m = mapas.get(id);
    if (m && m !== 'a pedir' && m !== 'falhou') { mapa = m; return; }
    if (m === 'falhou') { mapaFalhou = true; return; }
    if (m === 'a pedir') return;
    mapas.set(id, 'a pedir');
    esconderAteCarregar();
    (R.rede ? MAPA.carregarRede : MAPA.carregar)(R, p, C, BASE_MAPA).then((x) => { mapas.set(id, x); if (perfil && perfil.info.id === id) definirCircuito(perfil); },
      (e) => { mapas.set(id, 'falhou'); console.warn('Sem mapa:', e && e.message); if (perfil && perfil.info.id === id) definirCircuito(perfil); });
  }
  // cada zona do percurso (cidade, aldeia, campo, floresta, costa) pode mudar a vegetação do tema
  const _temasZona = new Map();
  function temaDoTroco(s0, s1) {
    if (!mapa || !tema.zonas) return tema;
    const z = mapa.zonaDoTroco(s0, s1), ch = (perfil.info.cenario || '') + z;
    if (!_temasZona.has(ch)) { const o = tema.zonas[z] || {}; _temasZona.set(ch, Object.assign({}, tema, o, { real: Object.assign({}, tema.real, o.real || {}) })); }
    return _temasZona.get(ch);
  }
  // quanto de um piso do mapa ('p' paralelo, 't' terra) há em s: 1 dentro do troço desse piso, a passar a 0 em 40 m nas mudanças
  function pesoPisoMapa(s, tipo) {
    // (mapa livre: o piso vem do caminho em que se vai; 'e' estradão de terra, 's' trilho estreito)
    if (mapa.rede) return C.pesoPisoEm(perfil, s, tipo === 'p' ? 'paralelo' : tipo === 'e' ? 'estradao' : tipo === 's' ? 'single' : '-');
    const P = mapa.R.piso, n = P.length, m = C.naVolta(perfil, s), c = Math.min(n - 1, Math.floor(m / 100)), f = m - c * 100;
    const de = (i) => (P.charAt((i + n) % n) === tipo ? 1 : 0);
    if (f < 20) { const t = suave(0, 1, 0.5 + f / 40); return de(c) * t + de(c - 1) * (1 - t); }
    if (f > 80) { const t = suave(0, 1, 0.5 - (100 - f) / 40); return de(c + 1) * t + de(c) * (1 - t); }
    return de(c);
  }
  // terreno de um circuito real: a altitude do mapa, a encostar à estrada (a qualquer parte dela) junto à berma
  function alturaMapa(wx, wz) {
    let h = (mapa.altEm(wx, wz) - alt0) * EX + fbm(wx * 0.02, wz * 0.02) * 0.45;
    const e = mapa.estradaPerto(wx, wz);
    if (mapa.rede) {
      // mapa livre: o chão encosta ao caminho mais próximo, seja ele qual for (à altitude e com a largura que tem no mapa)
      if (e.d < 24) { const a = e.meia + 1.4, t = suave(a, a + 19, e.d); h = ((e.alt - alt0) * EX - 0.05 - 0.14 * suave(a - 1, a + 1.5, e.d) * (1 - suave(a + 2, a + 9, e.d))) * (1 - t) + h * t; }
      return h;
    }
    if (e.d < 34) {
      const yR = (C.altitudeEm(perfil, e.s) - alt0) * EX, t = suave(6.2, 34, e.d);
      h = (yR - 0.05 - 0.3 * suave(6, 8.5, e.d) * (1 - suave(9, 18, e.d))) * (1 - t) + Math.max(h, aguaY - 4) * t;
    }
    // cais da cidade: a linha de água do mapa é mais fina do que o relevo; em terra o chão fica à altura do cais e, logo a seguir ao muro, cai para a água
    const mg = mapa.margem(wx, wz);
    if (mg && mg.cais) {
      // (o chão cai 3 m antes do muro: essa faixa é tapada pelo lajeado do cais, feito em mundo3d-cidade.js)
      if (mg.d < -0.4 || (mg.d < 3 && e.d > 6.5)) h = Math.min(h, aguaY - 2.5 - Math.min(3, Math.max(0, 3 - mg.d) * 0.4));
      else if (e.d > 5) h = Math.max(h, (2.3 - alt0) * EX * (1 - suave(16, 26, mg.d)) + h * suave(16, 26, mg.d));
    }
    return h;
  }
  let perfil = null, tema = TEMAS.campo, alt0 = 0, versao = -1, semente = 1, aguaY = 0, temMar = false, cumeS = 0;
  const trocos = new Map();
  const animados = new Set();
  // ponto da estrada no mundo: y já ampliado e relativo à partida
  function pt(m) { const p = C.pontoEm(perfil, m); p.alt = p.y; p.y = (p.y - alt0) * EX; return p; }

  function colocarBot(b, d, inicio) {
    if (modoMundo !== 'bici') {
      // a pé anda-se devagar: os outros aparecem mais perto, e quem é mais rápido vem de trás
      const rapido = b.sentido === 1 && (b.tipo === 'bici' || b.v > vel + 0.3);
      const frente = inicio ? 12 + rBot() * 260 : 140 + rBot() * 220;
      b.s = rapido && !inicio ? d - 35 - rBot() * 70 : d + frente;
      if (b.tipo === 'bici') b.lat = b.sentido === 1 ? 0.4 : -1.9;
      else if (b.tipo === 'correr') b.lat = b.sentido === 1 ? (rBot() < 0.5 ? 0.5 : 2.6) + rBot() * 0.3 : -1.2 - rBot() * 1.2; // corredores na estrada
      else if (modoMundo === 'caminhada') b.lat = rBot() < 0.65 ? 5.25 + rBot() * 0.45 : -(4.6 + rBot() * 0.8); // no passeio, ao lado de quem joga
      else b.lat = (rBot() < 0.6 ? 1 : -1) * (4.6 + rBot() * 0.8); // quem caminha vai no passeio
      b.ativo = true;
      return;
    }
    if (tema.trilho && b.tipo !== 'bici') { b.ativo = false; b.m.grupo.visible = false; return; } // no trilho não há peões
    if (perfil.rede && b.tipo !== 'bici' && b.k % 3) { b.ativo = false; b.m.grupo.visible = false; return; } // nos caminhos da aldeia anda pouca gente
    const frente = inicio ? 30 + rBot() * 700 : 450 + rBot() * 300;
    b.s = b.tipo === 'bici' && b.sentido === 1 && b.potencia > 230 && !inicio ? d - 120 - rBot() * 60 : d + frente;
    if (b.tipo === 'bici') b.lat = tema.trilho ? (b.sentido === 1 ? 0.3 : -0.85) : b.sentido === 1 ? 1.6 : -1.7;
    else b.lat = (rBot() < 0.7 ? 1 : -1) * (4.6 + rBot() * 0.8);
    b.ativo = true;
  }
  function atualizarBots(d, dt) {
    for (const b of bots) {
      if (!b.ativo) colocarBot(b, d, true);
      if (!b.ativo) continue;
      b.m.grupo.visible = true;
      if (b.tipo === 'bici') {
        const g = C.inclinacaoEm(perfil, b.s) * b.sentido;
        const alvo = Math.min(tema.trilho && perfil.pisos ? C.PISOS[C.pisoEm(perfil, b.s) || 'single'].vmax : 99, C.velocidadeDaPotencia(b.potencia, g, 82, tema.trilho && perfil.pisos ? C.PISOS[C.pisoEm(perfil, b.s) || 'single'].crr : tema.trilho ? 0.012 : 0));
        b.v += (alvo - b.v) * Math.min(1, dt * 0.5);
        b.s += b.v * b.sentido * dt;
        b.pedal += (b.v > 1 ? 75 + b.potencia / 10 : 0) / 60 * Math.PI * 2 * dt;
        b.roda += (b.v / 0.335) * dt;
        const perto = b.sentido === 1 && Math.abs(b.s - d) < 6;
        b.latAlvo = modoMundo !== 'bici' ? (b.sentido === 1 ? 0.4 : -1.9) : tema.trilho ? (b.sentido === 1 ? (perto ? 0.95 : 0.3) : -0.85) : b.sentido === 1 ? (perto ? 0.1 : 1.6) : -1.7;
        // no trilho os outros nunca saem do caminho (na levada iam para cima do canal): ficam dentro da largura do piso
        if ((tema.trilho || perfil.rede) && modoMundo === 'bici' && perfil.pisos) { const wl = Math.max(0.3, C.larguraEm(perfil, b.s) - 0.22); b.latAlvo = Math.max(-wl, Math.min(wl, b.latAlvo)); }
        b.lat += (b.latAlvo - b.lat) * Math.min(1, dt * 1.5);
      } else {
        b.s += b.v * b.sentido * dt;
        b.fase += b.v * dt * (b.tipo === 'correr' ? 3.2 : 4.6);
      }
      const tras = modoMundo !== 'bici' ? 130 : 200, longe = modoMundo !== 'bici' ? 480 : 900;
      if (b.s < d - tras || b.s > d + longe || (perfil.info.livre && (b.s > perfil.distancia || b.s < 0))) { colocarBot(b, d, false); continue; }
      const c = pt(b.s), f = pt(b.s + b.sentido * 1.2), t = pt(b.s - b.sentido * 1.2);
      const yaw = Math.PI / 2 - c.rumo + (b.sentido === -1 ? Math.PI : 0);
      // (mapa livre: os caminhos são estreitos e não têm passeio; quem anda a pé vai pela berma)
      const latB = perfil.rede && b.tipo !== 'bici' && Math.abs(b.lat) > 4 ? Math.sign(b.lat) * (C.larguraEm(perfil, b.s) + 0.7) : b.lat;
      const x = c.x + Math.cos(c.rumo) * latB, z = c.z + Math.sin(c.rumo) * latB;
      if (b.tipo === 'bici') {
        b.m.grupo.position.set(x, c.y + 0.04, z);
        b.m.grupo.rotation.set(0, yaw, Math.atan2(f.y - t.y, 2.4), 'YZX');
        b.m.animar({ angPedal: b.pedal, angRoda: b.roda, dePe: g0(b) > 8 && b.potencia > 200, encolhido: !tema.trilho && g0(b) < -4, aero: (b.v * 3.6 - 30) / 26 }, dt);
        if (b.m.detalhe) b.m.detalhe(forcarLeve > 0 || b.m.grupo.position.distanceTo(camara.position) > 22);
      } else {
        b.m.grupo.position.set(x, c.y + (Math.abs(b.lat) > 4 ? 0.14 : 0.03), z);
        b.m.grupo.rotation.set(0, yaw, 0);
        b.m.animar(b.fase, b.tipo === 'correr');
      }
    }
  }
  const g0 = (b) => C.inclinacaoEm(perfil, b.s) * b.sentido;

  // equipa chamada para dar ânimo: três colegas; de bicicleta vão em pelotão junto de quem joga e esticam em fila
  // quando puxam (no trilho sempre em fila); a correr e a caminhar vão lado a lado. O ritmo é decidido pela app; aqui só se desenham.
  let equipa = [], equipaModo = '';
  const CORES_EQUIPA = ['#1d6fd8', '#f4b400', '#20a464'];
  function criarEquipa() {
    equipa.forEach((m) => cena.remove(m.m.grupo));
    equipa = [];
    equipaModo = modoMundo;
    for (let i = 0; i < 3; i++) {
      const cor = CORES_EQUIPA[i];
      const m = modoMundo === 'bici'
        ? criarCiclista({ sombras: !leve, simples: leve, btt: !!(tema.trilho || tema.btt), numero: NUMEROS[(i * 3 + 1) % NUMEROS.length], cores: { camisola: cor, camisola2: '#ffffff', quadro: cor, pele: CORES_PELE[(i * 2 + 1) % CORES_PELE.length], capacete: cor } })
        : criarPeao({ camisola: cor, calcas: 0x1b1b1b, pele: CORES_PELE[(i * 2 + 1) % CORES_PELE.length], cabelo: [0x2b1b10, 0x5a3a20, 0x111111][i], correr: modoMundo === 'corrida', sombras: !leve, variante: i * 7 + 2 });
      cena.add(m.grupo);
      equipa.push({ m, pedal: i * 2.1, roda: 0, fase: i * 1.7 });
    }
  }
  let eqS = null, eqV = 0;
  function atualizarEquipa(eq, d, dt) {
    if (!eq) { if (equipa.length) { equipa.forEach((m) => cena.remove(m.m.grupo)); equipa = []; } eqS = null; return; }
    if (!equipa.length || equipaModo !== modoMundo) criarEquipa();
    // a posição da equipa chega aos saltos (na TV, 4 vezes por segundo): avança-se à velocidade dela e corrige-se
    // aos poucos para o valor recebido, como se faz com quem joga; assim o grupo anda sem solavancos
    const alvo = d + (eq.gap || 0), vAlvo = Math.max(0, eq.v || 0);
    if (eqS == null || Math.abs(alvo - eqS) > 30) { eqS = alvo; eqV = vAlvo; }
    eqV += (vAlvo - eqV) * Math.min(1, dt * 2);
    eqS += eqV * dt;
    eqS += (alvo - eqS) * Math.min(1, dt * 1.5);
    const v = eqV, base = eqS, gapS = eqS - d;
    // posições na formação: [à frente do último, lateral]
    // lado a lado, ligeiramente desencontrados (como um grupo a sério, e não em fila)
    // no trilho estreito vão em fila, uns atrás dos outros
    const forma = modoMundo === 'bici' && tema.trilho ? [[0, 0], [2.6, 0.12], [5.2, -0.1]] : modoMundo === 'bici' ? [[0, 1.5], [2.2, 1.72], [4.4, 1.55]]
      : modoMundo === 'corrida' ? [[0, 0.35], [0.9, 1.6], [0.3, 2.85]] : [[0, 3.95], [1.1, 4.6], [0.4, 5.2]];
    // na estrada, de bicicleta: a acompanhar vão em pelotão junto de quem joga (dois à frente lado a lado mas
    // desencontrados, um ao lado, também desencontrado); a puxar (a ganhar distância) o grupo estica e fica em fila
    const pelotao = modoMundo === 'bici' && !tema.trilho;
    const juntos = [[2.4, 1.12], [3.15, 2.05], [0.75, 2.45]];
    const esticar = suave(8, 13, gapS);
    const compacto = pelotao ? (1 - esticar) * suave(-4, 1, gapS) : 0;
    equipa.forEach((m, i) => {
      let s = base + forma[i][0] + Math.sin(tempo * 0.25 + i * 2) * 0.2;
      let lat = forma[i][1] + Math.sin(tempo * 0.3 + i) * 0.12;
      if (compacto > 0) {
        s += (d + juntos[i][0] + Math.sin(tempo * 0.25 + i * 2) * 0.15 - s) * compacto;
        lat += (juntos[i][1] + Math.sin(tempo * 0.3 + i) * 0.08 - lat) * compacto;
      }
      // ao passar por quem joga (a chegar ou a ficar para trás) desviam-se para o lado
      const latJ = modoMundo === 'caminhada' ? 4.45 : tema.trilho ? 0 : 1.6, dl = lat - latJ, perto = 1 - suave(1.5, 3.5, Math.abs(s - d));
      if (perto > 0 && Math.abs(dl) < 1) lat = latJ + (dl >= 0 ? 1 : -1) * (Math.abs(dl) + (1 - Math.abs(dl)) * perto);
      const c = pt(s), f = pt(s + 1.2), t = pt(s - 1.2);
      const x = c.x + Math.cos(c.rumo) * lat, z = c.z + Math.sin(c.rumo) * lat, yaw = Math.PI / 2 - c.rumo;
      if (modoMundo === 'bici') {
        const g = C.inclinacaoEm(perfil, s);
        // cadência a acompanhar a velocidade, alisada (as pernas não mudam de ritmo de repente)
        const cadAlvo = v > 1 ? Math.max(60, Math.min(95, 50 + v * 3.6 * 1.3)) + i * 3 : 0;
        m.cad = (m.cad || 0) + (cadAlvo - (m.cad || 0)) * Math.min(1, dt * 1.5);
        m.pedal += m.cad / 60 * Math.PI * 2 * dt;
        m.roda += (v / 0.335) * dt;
        m.m.grupo.position.set(x, c.y + 0.04, z);
        m.m.grupo.rotation.set(0, yaw, Math.atan2(f.y - t.y, 2.4), 'YZX');
        m.m.animar({ angPedal: m.pedal, angRoda: m.roda, dePe: g > 8, encolhido: g < -4, parado: v < 0.3, aero: (v * 3.6 - 30) / 26 }, dt);
        if (m.m.detalhe) m.m.detalhe(forcarLeve > 0 || m.m.grupo.position.distanceTo(camara.position) > 22);
      } else {
        const aCorrer = v > 1.9;
        m.fase += v * dt * (aCorrer ? 3.2 : 4.6);
        m.m.grupo.position.set(x, c.y + (lat > 4 ? 0.14 : 0.03), z);
        m.m.grupo.rotation.set(0, yaw, 0);
        m.m.animar(v > 0.15 ? m.fase : 0.0001, aCorrer);
      }
    });
  }

  // ---------- terreno ----------
  function pesoDoMar(s) {
    const info = perfil.info;
    const lim0 = info.marEsquerda ? info.marEsquerda : info.marDireita;
    if (!lim0) return 0;
    const limite = lim0 <= 1 ? lim0 * perfil.volta : lim0;
    const sv = C.naVolta(perfil, s);
    return Math.max(1 - suave(limite, limite + 400, sv), limite < perfil.volta ? suave(perfil.volta - 400, perfil.volta, sv) : 0);
  }
  // até onde o terreno de cada ponto da estrada se pode afastar para cada lado: só até meio caminho de outra parte
  // do percurso (ou do centro da curva). Sem isto as faixas dobravam-se umas sobre as outras e a serra ficava às escamas.
  let _estrAm = null, _estrRede = null;
  function amostrasEstrada(sRef) {
    // mapa livre: a linha vai-se escrevendo; comparam-se só as partes dela à volta de onde se está
    if (mapa && mapa.rede) {
      const c = Math.floor((sRef || 0) / TROCO);
      if (!_estrRede || _estrRede.c !== c || _estrRede.v !== perfil.versao) { const l = []; for (let s = Math.max(0, c * TROCO - 1000); s < c * TROCO + 1400; s += 5) { const p = pt(s); l.push({ x: p.x, z: p.z, s, r: p.rumo }); } _estrRede = { c, v: perfil.versao, l }; }
      return _estrRede.l;
    }
    // o treino livre não tem volta: não há outras partes do percurso com que comparar
    if (!_estrAm) { _estrAm = []; for (let s = 0; isFinite(perfil.volta) && !perfil.info.livre && perfil.volta < 200000 && s < perfil.volta; s += 20) { const p = pt(s); _estrAm.push({ x: p.x, z: p.z, s }); } }
    return _estrAm;
  }
  function limiteLateral(s) {
    const p = pt(s), lx = Math.cos(p.rumo), lz = Math.sin(p.rumo), sv = ((s % perfil.volta) + perfil.volta) % perfil.volta;
    let neg = 2000, posi = 2000;
    if (mapa && mapa.rede) {
      // mapa livre: nos cruzamentos vira-se em poucos metros. O terreno de cada ponto da linha vai só até meio caminho
      // do resto dela (mesmo do que está logo a seguir à esquina), senão as faixas dobravam-se por dentro das curvas
      for (const q of amostrasEstrada(s)) {
        if (Math.abs(q.s - s) < 9) continue;
        const dx = q.x - p.x, dz = q.z - p.z, d2 = dx * dx + dz * dz, e = lx * dx + lz * dz;
        if (d2 < 196 && Math.abs(Math.cos(q.r - p.rumo)) > 0.9) continue; // (ida e volta pelo mesmo caminho não se limitam uma à outra)
        if (e > 1e-3) posi = Math.min(posi, d2 / (2 * e)); else if (e < -1e-3) neg = Math.min(neg, d2 / (-2 * e));
      }
      return [Math.max(6, neg * 0.97), Math.max(6, posi * 0.97)];
    }
    for (const q of amostrasEstrada(s)) {
      const ds = Math.abs(q.s - sv); if (Math.min(ds, perfil.volta - ds) < 30) continue;
      const dx = q.x - p.x, dz = q.z - p.z, d2 = dx * dx + dz * dz, e = lx * dx + lz * dz;
      if (e > 1e-3) posi = Math.min(posi, d2 / (2 * e)); else if (e < -1e-3) neg = Math.min(neg, d2 / (-2 * e));
    }
    return [Math.max(40, neg * 0.97), Math.max(40, posi * 0.97)];
  }
  // o sítio (x, z) pertence a este troço? Não, se houver outra parte do percurso mais perto dele.
  function sitioDoTroco(x, z, s0, s1) {
    let melhor = 1e18, sm = 0;
    for (const q of amostrasEstrada(s0)) { const d = (q.x - x) * (q.x - x) + (q.z - z) * (q.z - z); if (d < melhor) { melhor = d; sm = q.s; } }
    if (melhor < 400 || melhor > 1e17) return true;
    const a = ((s0 % perfil.volta) + perfil.volta) % perfil.volta, comp = s1 - s0;
    const rel = (((sm - a) % perfil.volta) + perfil.volta) % perfil.volta;
    return rel < comp + 120 || rel > perfil.volta - 120;
  }
  let aguas = [], matsAgua = null, tremorPiso = 1;
  function alturaTerreno(s, lat, wx, wz, yE) {
    const h = alturaBase(s, lat, wx, wz, yE);
    return aguas.length ? AGUA.ajustar(aguas, perfil.volta, h, s, lat) : h;
  }
  // lado da parede de rocha na falésia (1 = direita): o lado para onde a encosta sobe
  const ladoFalesia = (s) => (Math.sin(s / 1300 + semente) >= 0 ? 1 : -1);
  function alturaBase(s, lat, wx, wz, yE) {
    if (mapa) return alturaMapa(wx, wz);
    const a = Math.abs(lat);
    // no trilho de BTT o terreno começa logo a seguir ao caminho (a estrada precisa de 7 m planos para cada lado)
    const t = tema.trilho ? suave(2.6, 70, a) : suave(7, 120, a);
    let h = yE - 0.05 - (tema.trilho ? 0.12 * suave(1.6, 2.6, a) : 0.35 * suave(6, 8.5, a) * (1 - suave(9, 18, a)));
    let n = fbm(wx * 0.0032 + 13 + semente, wz * 0.0032 + 7);
    if (tema.rugoso) { const cr = 1 - Math.abs(fbm(wx * 0.0021 + 31, wz * 0.0021 + 17)) * 2; n = n * (1 - tema.rugoso * 0.6) + cr * tema.rugoso * 0.75; }
    const n2 = fbm(wx * 0.015, wz * 0.015);
    // encosta: um lado sobe e o outro desce, como numa estrada de montanha
    const lado = Math.sin(s / 1300 + semente);
    const encosta = tema.amp * 0.0036 * lat * lado;
    h += t * (n * tema.amp + n2 * tema.amp * 0.11 + encosta + a * 0.045 * tema.amp / 50);
    if (tema.socalcos && a > 16) { const de = 3.6, b = h / de, fl = Math.floor(b); h = (fl + suave(0.72, 1, b - fl)) * de; }
    const ladoMar = perfil.info.marEsquerda ? -1 : 1;
    const peso = temMar ? pesoDoMar(s) : 0;
    if (peso > 0 && lat * ladoMar > 20) {
      const pr = tema.precipicio || 0, m = a - 20;
      const queda = pr * (m < 16 ? m * 4.2 : 67 + (m - 16) * 0.25) + (1 - pr) * m * 0.4;
      h -= peso * (queda + t * Math.max(0, n * tema.amp + a * 0.045 * tema.amp / 50) + 5 + Math.max(0, yE - aguaY) * suave(20, 70, a));
    } else if (temMar) h = Math.max(h, aguaY + 1.4 + Math.min(a, 40) * 0.05);
    for (const l of perfil.lagosMundo || []) {
      const d = Math.hypot(wx - l.x, wz - l.z);
      if (d < l.raio * 1.7 && a > 18) h = Math.min(h, l.nivel - 12 + (h - l.nivel + 12) * suave(l.raio * 0.7, l.raio * 1.7, d));
    }
    // BTT, troço junto à falésia: do lado de baixo o terreno cai a pique logo a seguir à borda do caminho,
    // do lado de cima levanta-se uma parede de rocha
    if (tema.trilho && perfil.pisos && a > 2.6) {
      const pf = C.pesoPisoEm(perfil, s, 'falesia');
      // levada (Madeira): a vereda vai a meia encosta, com a levada do lado de cima e a ribanceira do outro
      const pl = C.pesoPisoEm(perfil, s, 'levada');
      if (pl > 0) {
        if (lat * ladoFalesia(s) < 0) h -= pl * (Math.min(a - 2.6, 7) * 3.2 * (0.8 + 0.4 * fbm(wx * 0.07 + 3, wz * 0.07)) + Math.max(0, a - 9.6) * 0.5);
        else h += pl * 4.5 * suave(2.8, 7, a);
      }
      if (pf > 0) {
        if (lat * ladoFalesia(s) < 0) h -= pf * (Math.min(a - 2.6, 7) * 4.6 * (0.8 + 0.45 * fbm(wx * 0.07 + 5, wz * 0.07)) + Math.max(0, a - 9.6) * 0.35); // a pique e recortada
        else h += pf * 7.5 * suave(2.7, 5.5, a) * (0.85 + 0.4 * fbm(wx * 0.09 + 9, wz * 0.09));
      }
    }
    return h;
  }

  const corTmp = new THREE.Color(), corAux = new THREE.Color();
  const cores = { erva: [], campos: [], rocha: new THREE.Color(), berma: new THREE.Color(), neve: new THREE.Color(0xf6f9ff), areia: new THREE.Color(0xf0dca8), calcada: new THREE.Color(0xa6a297), relva: new THREE.Color(0x5c9a3c) };
  let espT = 0;
  function corTerreno(h, inclin, wx, wz, a, altReal) {
    espT = 0;
    const n = (fbm(wx * 0.018 + 3, wz * 0.018 + 9) + 1) / 2;
    const e = cores.erva;
    corTmp.copy(e[0]).lerp(e[1], n);
    if (n > 0.58) corTmp.lerp(e[2], Math.min(1, (n - 0.58) * 2.6));
    corTmp.multiplyScalar(0.86 + 0.28 * h2(Math.floor(wx / 9), Math.floor(wz / 9)));
    // retalhos de campos cultivados (searas, girassóis, alfazema…)
    if (cores.campos.length && a > 26 && inclin < 0.6) {
      const u = (wx * 0.8 + wz * 0.6) / 95, v = (wz * 0.8 - wx * 0.6) / 70;
      const id = h2(Math.floor(u) * 1.7 + 3, Math.floor(v) * 2.3 + 11);
      const borda = Math.min(Math.min(u - Math.floor(u), 1 - (u - Math.floor(u))) * 95, Math.min(v - Math.floor(v), 1 - (v - Math.floor(v))) * 70);
      if (id > 0.25) {
        const cc = cores.campos[Math.floor(id * 97) % cores.campos.length];
        const risca = 0.9 + 0.1 * Math.sin((wx * 0.8 + wz * 0.6) * 1.4);
        corAux.copy(cc).multiplyScalar(risca);
        const pc = 0.85 * suave(0, 5, borda) * suave(26, 44, a) * (1 - suave(0.4, 0.6, inclin));
        corTmp.lerp(corAux, pc); espT = pc * 0.8;
      }
    }
    if (tema.trilho) { if (a < 3.5) corTmp.lerp(cores.berma, 0.5 * (1 - suave(2.4, 3.5, a))); } else if (a < 9 && !(mapa && mapa.rede)) corTmp.lerp(cores.berma, 0.55 * (1 - suave(6, 9, a)));
    if (inclin > 0.5) corTmp.lerp(cores.rocha, Math.min(1, (inclin - 0.5) * 2.2));
    if (tema.neve && altReal > tema.neve) { const pn = Math.min(1, (altReal - tema.neve) / 110); corTmp.lerp(cores.neve, pn); espT = Math.max(espT * (1 - pn), pn); }
    if (tema.socalcos && a > 14) {
      const b = ((h / 3.6) % 1 + 1) % 1;
      if (b > 0.72) { corTmp.lerp(cores.rocha, 0.8); espT = 0.7; }
    }
    if (temMar && h < aguaY + (mapa ? 1.5 : 3) && h > aguaY - 8 && !(tema.precipicio > 0.6)) { const pa = 1 - suave(aguaY + (mapa ? 0.5 : 0.8), aguaY + (mapa ? 1.5 : 3), h); corTmp.lerp(cores.areia, pa); espT = Math.max(espT, pa); }
    // circuitos reais: onde há casas o chão é calcetado (ruas, largos, quintais)
    if (mapa && h > aguaY + 0.4) {
      const cz = mapa.chaoEm(wx, wz);
      // jardins e relvados do mapa: relva aparada; praças: calçada
      if (cz === 'j' || cz === 'r' || cz === 'f') { corTmp.copy(cores.relva).multiplyScalar(0.9 + 0.16 * h2(Math.floor(wx / 3), Math.floor(wz / 3))); espT = 0; return corTmp; }
      if (cz === 'p') { corTmp.copy(cores.calcada); espT = 0.9; return corTmp; }
      const mg = mapa.margem(wx, wz);
      if (mg && mg.cais && mg.d > -0.5 && mg.d < 9) { corTmp.lerp(cores.calcada, 0.92); espT = 0.9; return corTmp; }
    }
    if (mapa && !mapa.rede && h > aguaY + 0.4) { const u = mapa.urbano(wx, wz); if (u > 0.3) { const pu = Math.min(1, (u - 0.3) * 2.4) * 0.92; corTmp.lerp(cores.calcada, pu); espT = Math.max(espT, pu); } }
    return corTmp;
  }

  const _mat = new THREE.Matrix4(), _q = new THREE.Quaternion(), _esc = new THREE.Vector3(), _p3 = new THREE.Vector3(), _eu = new THREE.Euler(), _cor = new THREE.Color();
  function escolherPeso(lista, r) {
    let tot = 0; for (const x of lista) tot += x[1];
    let v = r * tot;
    for (const x of lista) { v -= x[1]; if (v <= 0) return x[0]; }
    return lista[0][0];
  }

  function construirTroco(k) {
    const s0 = k * TROCO;
    const s1 = perfil.circular ? s0 + TROCO : Math.min(s0 + TROCO, perfil.distancia);
    if (s0 >= s1) return null;
    const g = new THREE.Group(), perto = new THREE.Group(), longe = new THREE.Group();
    g.userData.perto = perto; g.userData.longe = longe; g.userData.animados = [];
    g.add(perto, longe);
    const tema = temaDoTroco(s0, s1); // (a zona do percurso pode mudar a vegetação: esconde o tema geral dentro deste troço)
    const passo = mapa ? 5 : 10;
    const linhas = Math.round((s1 - s0) / passo) + 1;
    // cidade: o anel é pequeno e do lado de dentro o terreno fica estreito, para não tapar as ruas do outro lado da volta
    const ladoFora = perfil.info.marDireita ? 1 : -1;
    const cddG = cidadeDoTema(), zonaT = mapa ? mapa.zonaDoTroco(s0, s1) : null, pisoT = mapa ? mapa.pisoDoTroco(s0, s1) : null;
    const cdd = cddG && (!mapa || zonaT === 'c') ? cddG : null;
    const extraK = mapa ? (mapa.rede ? mapa.extraDoTroco(s0, s1) : mapa.extra(Math.floor(C.naVolta(perfil, s0 + 1) / mapa.trocoDados))) : null;
    const rd = !!(mapa && mapa.rede);
    const LATS = rd ? LATS_MAPA_C : mapa ? (zonaT === 'c' || extraK.margens.length || extraK.zonas.length ? LATS_MAPA_C : LATS_BASE) : cdd ? LATS_REAL.filter((l) => l * ladoFora > 0 || Math.abs(l) <= 205) : usarReal() ? (tema.trilho ? LATS_TRILHO : LATS_REAL) : LATS_BASE;
    const nc = LATS.length;
    const posE = [], uvE = [], corE = [], posP = [], uvP = [], posL = [], corL = [], posT = [], corT = [];
    const rl = usarReal();
    const tri = !!(tema.trilho && rl);
    const centros = [];
    for (let i = 0; i < linhas; i++) { const s = Math.min(s0 + i * passo, s1), p = pt(s); centros.push({ s, p, dx: Math.cos(p.rumo), dz: Math.sin(p.rumo), yE: p.y, w: rd ? C.larguraEm(perfil, s) : 3.6 }); }
    // linhas do terreno: de 10 em 10 m; no trilho, de metro a metro junto às ribeiras (o leito e as margens são estreitos)
    let filas = centros;
    if (tri && perfil.pontes && perfil.pontes.length) {
      const ss = centros.map((c) => c.s);
      for (const b of perfil.pontes) for (let n = Math.floor(s0 / perfil.volta) - 1; n <= Math.floor(s1 / perfil.volta) + 1; n++) {
        for (let dd = -16; dd <= 16; dd += Math.abs(dd) < 8 ? 0.5 : 1) { const x = n * perfil.volta + b.s + dd; if (x > s0 + 0.2 && x < s1 - 0.2) ss.push(x); }
      }
      ss.sort((a, b) => a - b);
      filas = ss.filter((x, i) => i === 0 || x - ss[i - 1] > 0.3).map((x) => { const p = pt(x); return { s: x, p, dx: Math.cos(p.rumo), dz: Math.sin(p.rumo), yE: p.y }; });
    }
    const nl = filas.length;
    const pos = new Float32Array(nl * nc * 3), cor = new Float32Array(nl * nc * 3), uv = new Float32Array(nl * nc * 2), esp = new Float32Array(nl * nc);
    for (let i = 0; i < nl; i++) {
      const { s, p, dx, dz } = filas[i];
      const lim = rl ? limiteLateral(s) : null;
      for (let j = 0; j < nc; j++) {
        let lat = LATS[j];
        // por dentro das curvas o terreno não passa do centro da curva: as faixas dobravam-se umas sobre as outras e a serra ficava às escamas
        if (lim) lat = lat < 0 ? Math.max(lat, -lim[0]) : Math.min(lat, lim[1]);
        const wx = p.x + dx * lat, wz = p.z + dz * lat;
        const o = (i * nc + j) * 3;
        pos[o] = wx; pos[o + 2] = wz;
        if (Math.abs(LATS[j]) > 600) { const l5 = Math.sign(lat) * Math.min(560, Math.abs(lat)); pos[o + 1] = alturaTerreno(s, l5, p.x + dx * l5, p.z + dz * l5, p.y) - 320; }
        else pos[o + 1] = rd && Math.abs(LATS[j]) < 6 ? p.y - 0.06 : alturaTerreno(s, lat, wx, wz, p.y);
        uv[(i * nc + j) * 2] = wx / 14; uv[(i * nc + j) * 2 + 1] = wz / 14;
      }
      // faixa de rodagem (7,2 m), lancil pintado com a cor da inclinação e passeio
      const wE = rd ? filas[i].w : 3.6;
      if (tri) { /* o caminho do BTT faz-se à parte, com mais detalhe (ver mais abaixo) */ } else [-wE, wE].forEach((lat, j) => { posE.push(p.x + dx * lat, p.y + 0.04, p.z + dz * lat); uvE.push(j, s / 14); });
      _cor.set(C.corInclinacao(C.inclinacaoEm(perfil, s)));
      if (tri) { /* idem */ } else if (cdd) {
        // cidade: lancil com a cor da inclinação e passeio de calçada até às fachadas
        const fr = (cdd.frente || 7.5) + 0.25;
        [-3.76, -3.6, 3.6, 3.76].forEach((lat) => { posL.push(p.x + dx * lat, p.y + (Math.abs(lat) > 3.7 ? 0.15 : 0.03), p.z + dz * lat); corL.push(_cor.r * 0.7, _cor.g * 0.7, _cor.b * 0.7); });
        [-fr, -3.76, 3.76, fr].forEach((lat) => { posP.push(p.x + dx * lat, p.y + 0.15, p.z + dz * lat); uvP.push(lat / 2.4, s / 2.4); });
      } else if (rd) {
        // mapa livre: caminhos estreitos, sem passeio; a linha da inclinação, uma orla de gravilha e a erva até ao terreno
        [-wE - 0.12, -wE, wE, wE + 0.12].forEach((lat) => { posL.push(p.x + dx * lat, p.y + 0.046, p.z + dz * lat); corL.push(_cor.r * 0.62, _cor.g * 0.62, _cor.b * 0.62); });
        [-wE - 0.65, -wE - 0.12, wE + 0.12, wE + 0.65].forEach((lat) => { posP.push(p.x + dx * lat, p.y + (Math.abs(lat) > wE + 0.3 ? -0.02 : 0.04), p.z + dz * lat); uvP.push(lat / 2.6, s / 2.6); });
        [-5.9, -wE - 0.65, wE + 0.65, 5.9].forEach((lat) => { posT.push(p.x + dx * lat, p.y + (Math.abs(lat) > 5 ? -0.06 : -0.02), p.z + dz * lat); corT.push(cores.erva[0].r, cores.erva[0].g, cores.erva[0].b); });
      } else if (rl) {
        // gráficos novos: a cor da inclinação fica numa linha pintada de 14 cm e a berma é estreita, de gravilha, a descer para a erva
        [-3.74, -3.6, 3.6, 3.74].forEach((lat) => { posL.push(p.x + dx * lat, p.y + 0.046, p.z + dz * lat); corL.push(_cor.r * 0.62, _cor.g * 0.62, _cor.b * 0.62); });
        [-4.7, -3.74, 3.74, 4.7].forEach((lat) => { posP.push(p.x + dx * lat, p.y + (Math.abs(lat) > 4 ? -0.01 : 0.045), p.z + dz * lat); uvP.push(lat / 2.6, s / 2.6); });
        [-5.9, -4.7, 4.7, 5.9].forEach((lat) => { posT.push(p.x + dx * lat, p.y + (Math.abs(lat) > 5 ? -0.05 : -0.01), p.z + dz * lat); corT.push(cores.erva[0].r, cores.erva[0].g, cores.erva[0].b); });
      } else {
        [-3.84, -3.6, 3.6, 3.84].forEach((lat) => { posL.push(p.x + dx * lat, p.y + (Math.abs(lat) > 3.7 ? 0.13 : 0.05), p.z + dz * lat); corL.push(_cor.r * 0.85, _cor.g * 0.85, _cor.b * 0.85); });
        [-5.9, -3.84, 3.84, 5.9].forEach((lat) => { posP.push(p.x + dx * lat, p.y + 0.13, p.z + dz * lat); uvP.push(lat / 2.6, s / 2.6); });
      }
    }
    for (let i = 0; i < nl; i++) {
      const altReal = filas[i].p.alt;
      for (let j = 0; j < nc; j++) {
        const o = (i * nc + j) * 3;
        const o2 = (i * nc + Math.min(nc - 1, j + 1)) * 3, o1 = (i * nc + Math.max(0, j - 1)) * 3;
        const dl = Math.hypot(pos[o2] - pos[o1], pos[o2 + 2] - pos[o1 + 2]) || 1;
        const inc = Math.abs(pos[o2 + 1] - pos[o1 + 1]) / dl;
        const c = corTerreno(pos[o + 1], inc, pos[o], pos[o + 2], Math.abs(LATS[j]), altReal + (pos[o + 1] - filas[i].yE));
        cor[o] = c.r; cor[o + 1] = c.g; cor[o + 2] = c.b; esp[i * nc + j] = espT;
      }
    }
    const idx = [];
    for (let i = 0; i < nl - 1; i++) for (let j = 0; j < nc - 1; j++) {
      // (no trilho o terreno passa também por baixo do caminho: nas pontes vê-se o leito da ribeira)
      if (LATS[j] < 0 && LATS[j + 1] > 0 && !tri) continue;
      const a = i * nc + j, b = a + 1, c = a + nc, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(cor, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (rl) geo.setAttribute('esp', new THREE.BufferAttribute(esp, 1));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const terreno = new THREE.Mesh(geo, rl ? real.matTerreno : matTerreno);
    terreno.receiveShadow = !leve;
    g.add(terreno);
    if (aguas.length) g.add(AGUA.construir(aguas, matsAgua, { s0, s1, volta: perfil.volta, pt }));
    function fita(posicoes, colunas, pares, mat, extra) {
      const ix = [];
      for (let i = 0; i < linhas - 1; i++) for (const c0 of pares) { const a = i * colunas + c0; ix.push(a, a + 1, a + colunas, a + 1, a + colunas + 1, a + colunas); }
      const ge = new THREE.BufferGeometry();
      ge.setAttribute('position', new THREE.Float32BufferAttribute(posicoes, 3));
      if (extra) for (const n in extra) ge.setAttribute(n, new THREE.Float32BufferAttribute(extra[n], n === 'uv' ? 2 : 3));
      ge.setIndex(ix);
      ge.computeVertexNormals();
      const m = new THREE.Mesh(ge, mat);
      m.receiveShadow = !leve;
      g.add(m);
      return m;
    }
    // caminho do BTT, de 2 em 2 m: a largura e o piso mudam ao longo do percurso (singletrack, estradão, gravilha,
    // laje de xisto, raízes, tábuas das pontes); dos lados, uma borda de folhas até ao terreno, que começa a 2,5 m
    // troços de pedra: a rocha-mãe aflora no caminho em placas e degraus (relevo a sério, não só desenhado na textura);
    // mais baixa ao meio, onde as rodas passam, e a afundar nas bordas e nas pontas do troço
    function rochaDoTrilho() {
      const passoR = leve ? 0.5 : 0.25, nc = leve ? 8 : 14, P2 = [], U2 = [], I2 = [];
      let linhas = 0, dentro = false;
      const fecha = () => { dentro = false; };
      for (let x = Math.ceil(s0 / passoR) * passoR; x <= s1 + 1e-6; x += passoR) {
        const pz = C.pisoEm(perfil, x);
        const peso = pz === 'pedra' || pz === 'falesia' ? Math.max(C.pesoPisoEm(perfil, x, 'pedra'), C.pesoPisoEm(perfil, x, 'falesia')) : 0;
        if (peso <= 0) { fecha(); continue; }
        const p = pt(x), dx = Math.cos(p.rumo), dz = Math.sin(p.rumo), w = C.larguraEm(perfil, x);
        for (let j = 0; j <= nc; j++) {
          const lat = -w + (2 * w * j) / nc, a = Math.abs(lat), wx = p.x + dx * lat, wz = p.z + dz * lat;
          const q = (fbm(wx * 0.9 + 31, wz * 0.9 + 7) * 0.5 + 0.5) * 4.2, fl = Math.floor(q);
          let h = (fl + suave(0.78, 1, q - fl)) * 0.032 + fbm(wx * 5.3, wz * 5.3) * 0.012;
          h *= (0.4 + 0.6 * suave(0.12 * w, 0.65 * w, a)) * Math.min(1, peso * 1.6);
          h -= 0.06 * suave(0.82 * w, w, a);
          P2.push(wx, p.y + 0.05 + h, wz); U2.push(lat / 2.2, x / 2.2);
        }
        if (dentro) { const b = (linhas - 1) * (nc + 1), c = linhas * (nc + 1); for (let j = 0; j < nc; j++) I2.push(b + j, b + j + 1, c + j, b + j + 1, c + j + 1, c + j); }
        linhas++; dentro = true;
      }
      if (!I2.length) return;
      const gr = new THREE.BufferGeometry();
      gr.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3)); gr.setAttribute('uv', new THREE.Float32BufferAttribute(U2, 2));
      gr.setIndex(I2); gr.computeVertexNormals();
      const mr = new THREE.Mesh(gr, real.matPisos.pedra); mr.receiveShadow = !leve; mr.castShadow = !leve; g.add(mr);
    }
    function caminhoBTT() {
      const ss = [];
      for (let x = s0; x < s1 - 0.5; x += 2) ss.push(x);
      ss.push(s1);
      for (const b of perfil.pontes || []) for (let n = Math.floor(s0 / perfil.volta) - 1; n <= Math.floor(s1 / perfil.volta) + 1; n++) for (const x of [n * perfil.volta + b.s - b.meia, n * perfil.volta + b.s + b.meia]) if (x > s0 + 0.1 && x < s1 - 0.1) ss.push(x);
      ss.sort((a, b) => a - b);
      const lin = ss.filter((x, i) => i === 0 || x - ss[i - 1] > 0.15);
      // cada cenário pode tingir os pisos (terra vermelha no Alentejo, calcário claro na Arrábida, terra escura na Madeira)
      const tintas = (tema.real && tema.real.pisos) || {};
      for (const k in real.matPisos) { const m = real.matPisos[k], t = tintas[k]; m.color.copy(m.userData.base); if (t) m.color.multiply(_cor.setRGB(t[0], t[1], t[2])); }
      const P = [], U = [], CC = [], B = [], UB = [], LV = [], LA = [], UV = [], UA = [];
      for (const x of lin) {
        const p = pt(x), dx = Math.cos(p.rumo), dz = Math.sin(p.rumo), w = C.larguraEm(perfil, x), ponte = C.pisoEm(perfil, x) === 'ponte';
        [-w, -0.37 * w, 0.37 * w, w].forEach((lat) => {
          const y = p.y + 0.04 + (ponte ? 0 : Math.sin(x * 0.9 + lat * 3) * 0.012);
          P.push(p.x + dx * lat, y, p.z + dz * lat); U.push(lat / 2.2, x / 2.2);
          const m = Math.abs(lat) < w * 0.5 ? 1 : 0; CC.push(1 - 0.18 * m, 1 - 0.32 * m, 1 - 0.45 * m);
        });
        [-2.5, -w + 0.05, w - 0.05, 2.5].forEach((lat) => { const wx = p.x + dx * lat, wz = p.z + dz * lat; B.push(wx, Math.abs(lat) > 2.4 ? alturaTerreno(x, lat, wx, wz, p.y) + 0.01 : p.y + 0.02, wz); UB.push(lat / 2.2, x / 2.2); });
        // levada: canal de cimento do lado de cima da vereda, com a água a correr (perfil da secção, de dentro para fora)
        const lf = ladoFalesia(x);
        let uAc = 0, ant = null;
        PERFIL_LEVADA.forEach(([l, dy]) => {
          const lat = lf * (w + l); LV.push(p.x + dx * lat, p.y + 0.04 + dy, p.z + dz * lat);
          if (ant) uAc += Math.hypot(l - ant[0], dy - ant[1]); ant = [l, dy]; UV.push(uAc / 1.2, x / 1.2);
        });
        [0.14, 0.62].forEach((l, k) => { const lat = lf * (w + l); LA.push(p.x + dx * lat, p.y + 0.1, p.z + dz * lat); UA.push(k, x); });
      }
      const porPiso = new Map(), ib = [], il = [], ileito = [], itopo = [], ia = [];
      for (let i = 0; i < lin.length - 1; i++) {
        const pz = C.pisoEm(perfil, (lin[i] + lin[i + 1]) / 2) || 'single';
        if (!porPiso.has(pz)) porPiso.set(pz, []);
        const l = porPiso.get(pz);
        for (const c0 of [0, 1, 2]) { const a = i * 4 + c0; l.push(a, a + 1, a + 4, a + 1, a + 5, a + 4); }
        // (na ponte não há borda; na levada, do lado do canal também não)
        const ladoCanal = pz === 'levada' ? (ladoFalesia(lin[i]) > 0 ? 2 : 0) : -1;
        if (pz !== 'ponte') for (const c0 of [0, 2]) { if (c0 === ladoCanal) continue; const a = i * 4 + c0; ib.push(a, a + 1, a + 4, a + 1, a + 5, a + 4); }
        if (pz === 'levada') {
          for (let k = 0; k < 7; k++) { const a = i * 8 + k; (k === 3 ? ileito : k === 1 || k === 5 ? itopo : il).push(a, a + 1, a + 8, a + 1, a + 9, a + 8); }
          const a = i * 2; ia.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      }
      const ge = new THREE.BufferGeometry(), mats = [], ix = [];
      ge.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); ge.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); ge.setAttribute('color', new THREE.Float32BufferAttribute(CC, 3));
      for (const [pz, l] of porPiso) { ge.addGroup(ix.length, l.length, mats.length); mats.push(real.matPisos[pz] || real.matTrilho); ix.push(...l); }
      ge.setIndex(ix); ge.computeVertexNormals();
      const m = new THREE.Mesh(ge, mats); m.receiveShadow = !leve; g.add(m);
      rochaDoTrilho();
      const gb = new THREE.BufferGeometry();
      gb.setAttribute('position', new THREE.Float32BufferAttribute(B, 3)); gb.setAttribute('uv', new THREE.Float32BufferAttribute(UB, 2));
      gb.setIndex(ib); gb.computeVertexNormals();
      const mb = new THREE.Mesh(gb, real.matFolhada); mb.receiveShadow = !leve; g.add(mb);
      if (il.length) {
        // muros de pedra com o topo de cimento, fundo de pedra com musgo e água corrente (texturas de ondulação do three.js)
        const gl = new THREE.BufferGeometry(); gl.setAttribute('position', new THREE.Float32BufferAttribute(LV, 3)); gl.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
        gl.setIndex(il.concat(ileito, itopo)); gl.addGroup(0, il.length, 0); gl.addGroup(il.length, ileito.length, 1); gl.addGroup(il.length + ileito.length, itopo.length, 2); gl.computeVertexNormals();
        const ml = new THREE.Mesh(gl, [real.matCanal, real.matLeito, real.matCanalTopo]); ml.castShadow = ml.receiveShadow = !leve; g.add(ml);
        const ga = new THREE.BufferGeometry(); ga.setAttribute('position', new THREE.Float32BufferAttribute(LA, 3)); ga.setAttribute('uv', new THREE.Float32BufferAttribute(UA, 2)); ga.setIndex(ia); ga.computeVertexNormals();
        const ma = new THREE.Mesh(ga, real.matAguaLevada); ma.renderOrder = 2; g.add(ma);
      }
    }
    // mapa livre: os outros caminhos que se veem deste troço (aqueles por onde não se vai), cada um com o seu piso
    let vizDepois = null;
    function caminhosVizinhos(transp) {
      const porPiso = {};
      // a malha do terreno é larga longe da linha (colunas a 20–100 m): entre duas colunas o chão é uma reta e podia ficar
      // por cima do caminho e tapá-lo. Por isso cada ponto do caminho assenta no mais alto entre a sua altitude e a malha.
      const malha = (c, lat) => {
        const lim = limRow.get(c.s) || (limRow.set(c.s, limiteLateral(c.s)), limRow.get(c.s));
        const col = (l) => (lim ? (l < 0 ? Math.max(l, -lim[0]) : Math.min(l, lim[1])) : l), hNo = (l) => alturaTerreno(c.s, l, c.p.x + c.dx * l, c.p.z + c.dz * l, c.yE);
        for (let j = 0; j + 1 < LATS.length; j++) { const l0 = col(LATS[j]), l1 = col(LATS[j + 1]); if (lat >= l0 && lat <= l1 && l1 - l0 > 1e-3) { const t = (lat - l0) / (l1 - l0); return hNo(l0) * (1 - t) + hNo(l1) * t; } }
        return -1e9;
      };
      const assente = (x, z, y) => {
        const q = mapa.rotaPerto(x, z, s0 - 10, s1 + 10), i = Math.max(0, Math.min(centros.length - 1, Math.round((q.s - s0) / passo)));
        let h = -1e9;
        for (let k = Math.max(0, i - 1); k <= Math.min(centros.length - 1, i + 1); k++) { const c = centros[k]; h = Math.max(h, malha(c, (x - c.p.x) * c.dx + (z - c.p.z) * c.dz)); }
        return Math.max(y, h + 0.06);
      };
      for (const cm of mapa.caminhosDoTroco(s0, s1)) {
        const o = porPiso[cm.piso] || (porPiso[cm.piso] = { pos: [], uv: [], ix: [], cor: [] }), P = cm.pts, n = P.length, rep = cm.piso === 'A' || cm.piso === 'P' ? 14 : 2.2;
        let dist = 0;
        const b0 = o.pos.length / 3;
        for (let i = 0; i < n; i++) {
          const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l;
          if (i) dist += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
          const y = (P[i][2] - alt0) * EX + 0.03 + Math.max(0, Math.min(0.5, ((P[i][3] || 0) - 40) * 0.005));
          for (const sg of [-1, 1]) { const vx = P[i][0] + nx * cm.meia * sg, vz = P[i][1] + nz * cm.meia * sg; o.pos.push(vx, assente(vx, vz, y), vz); o.uv.push(rep === 14 ? (sg + 1) / 2 : (sg * cm.meia) / rep, dist / rep); o.cor.push(1, 1, 1); }
          if (i) { const q = b0 + (i - 1) * 2; o.ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
        }
      }
      const base = { A: real.matEstrada, P: cid ? cid.matParalelo : real.matEstrada, E: real.matPisos.estradao, S: real.matPisos.single };
      for (const pz in porPiso) {
        const o = porPiso[pz], ge = new THREE.BufferGeometry();
        ge.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3)); ge.setAttribute('uv', new THREE.Float32BufferAttribute(o.uv, 2)); ge.setAttribute('color', new THREE.Float32BufferAttribute(o.cor, 3));
        ge.setIndex(o.ix); ge.computeVertexNormals();
        const dono = pz === 'P' && cid ? cid : real, nm = 'matViz' + pz;
        const mat = dono[nm] || (dono[nm] = Object.assign(base[pz].clone(), { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
        const m = new THREE.Mesh(ge, mat); m.receiveShadow = !leve; g.add(m);
      }
    }
    if (tri) caminhoBTT();
    else if (mapa && rl) {
      // circuito real: o alcatrão fica por baixo e o paralelo e a terra batida entram e saem aos poucos (uns 40 m), sem corte
      fita(posE, 2, [0], real.matEstrada, { uv: uvE });
      const camada = (tipo, mat, repU, repV) => {
        const pos = [], uv = [], cor = []; let algum = false;
        for (let i = 0; i < linhas; i++) {
          const c = centros[i], w = pesoPisoMapa(c.s, tipo); if (w > 0.01) algum = true;
          // (a orla é irregular, pedra a pedra, para a passagem não ser uma linha direita)
          [-c.w, c.w].forEach((lat, j) => { pos.push(c.p.x + c.dx * lat, c.p.y + 0.052, c.p.z + c.dz * lat); uv.push(j * repU, c.s / repV); cor.push(1, 1, 1, Math.max(0, Math.min(1, w * 1.15 + (w > 0.02 && w < 0.98 ? (h2(c.s * 0.37, j * 7.1) - 0.5) * 0.35 : 0)))); });
        }
        if (!algum) return;
        const ix = [];
        for (let i = 0; i < linhas - 1; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        const ge = new THREE.BufferGeometry();
        ge.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ge.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); ge.setAttribute('color', new THREE.Float32BufferAttribute(cor, 4));
        ge.setIndex(ix); ge.computeVertexNormals();
        const m = new THREE.Mesh(ge, mat); m.receiveShadow = !leve; m.renderOrder = 1; g.add(m);
      };
      const transp = (dono, nome, base) => dono[nome] || (dono[nome] = Object.assign(base.clone(), { transparent: true, vertexColors: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      if (cid) camada('p', transp(cid, 'matParaleloT', cid.matParalelo), 1, 14);
      if (rd) { camada('e', transp(real, 'matEstradaoT', real.matPisos.estradao), 2.2, 2.2); camada('s', transp(real, 'matSingleT', real.matPisos.single), 2.2, 2.2); vizDepois = transp; }
      else camada('t', transp(real, 'matBermaT', real.matBerma), 2.8, 2.6);
    } else fita(posE, 2, [0], (mapa ? pisoT === 'p' && cid : cdd && cdd.estrada === 'paralelo') ? cid.matParalelo : rl ? real.matEstrada : matEstrada, { uv: uvE });
    if (!tri) fita(posL, 4, [0, 2], matLancil, { color: corL });
    if (!tri) fita(posP, 4, [0, 2], cdd ? cid.matPasseio : rl ? real.matBerma : matPasseio, rl ? { uv: uvP } : null);
    if (rl && !cdd && !tri) fita(posT, 4, [0, 2], real.matTerreno, { color: corT });

    // ---------- vegetação, casas e objetos ----------
    const rnd = aleatorio(semente * 7919 + k * 104729);
    const comp = (s1 - s0) / TROCO;
    const lotes = new Map();
    function por(nome, variante, x, y, z, ry, esc, cor2, escY, pertoSo, livre) {
      // rochas e lajes: um dos quatro feitios, conforme o sítio (para não serem todas iguais)
      if (rl && (nome === 'r_rocha' || nome === 'r_laje')) { const k = Math.floor(h2(x * 0.731 + z * 0.117, z * 0.913) * 4); if (k) nome += k; }
      const chave = nome + '|' + (variante ? JSON.stringify(variante) : '') + (pertoSo ? '|p' : '');
      let l = lotes.get(chave);
      if (!l) { l = { nome, variante, itens: [], pertoSo }; lotes.set(chave, l); }
      if (rl && !cdd && !livre && !sitioDoTroco(x, z, s0, s1)) return false;
      // circuitos reais: nada nasce dentro de um edifício nem em cima de outra parte da estrada
      if (mapa && !livre && (nome.startsWith('r_') || ehPlanta(nome))) {
        const arv = /^r_(folhosa|pinheiro|manso|cedro|sobreiro|oliveira|cipreste|palmeira|sequoia|flor)/.test(nome) || ehPlanta(nome);
        if (mapa.ocupado(x, z, arv ? 3 : 0.5)) return false;
        // os monumentos ficam desafogados: nem árvores nem mato no adro da basílica, no forte ou à volta do farol
        const M = mapa.R.marcos;
        for (const nm in LARGO_MARCO) if (M[nm] && Math.hypot(M[nm][0] - x, M[nm][1] - z) < LARGO_MARCO[nm]) return false;
        if (mapa.estradaPerto(x, z).d < (arv ? 5.6 : 4.3)) return false;
      }
      if (aguas.length && AGUA.dentro(aguas, x, z)) return false;
      l.itens.push([x, y, z, ry, esc, cor2, escY || esc]);
      return true;
    }
    const centroEm = (s) => centros[Math.max(0, Math.min(centros.length - 1, Math.round((s - s0) / passo)))];
    // altura do chão onde se pousa um objeto: a da malha do terreno, não a da fórmula. Entre duas colunas da malha
    // o terreno é uma reta; com a fórmula, nas lombas os arbustos e as árvores ficavam a flutuar acima da erva.
    const limRow = new Map();
    function chao(s, lat) {
      const c = centroEm(s);
      const wx = c.p.x + c.dx * lat, wz = c.p.z + c.dz * lat;
      const hNo = (l) => alturaTerreno(c.s, l, c.p.x + c.dx * l, c.p.z + c.dz * l, c.yE);
      let h;
      if (Math.abs(lat) <= 5.9 || rd) h = alturaTerreno(c.s, lat, wx, wz, c.yE); // (no mapa livre o chão é o do mapa, em qualquer sítio)
      else {
        let lim = null;
        if (rl) { lim = limRow.get(c.s); if (!lim) { lim = limiteLateral(c.s); limRow.set(c.s, lim); } }
        const col = (l) => (lim ? (l < 0 ? Math.max(l, -lim[0]) : Math.min(l, lim[1])) : l);
        let a0 = null, a1 = null;
        for (let j = 0; j + 1 < LATS.length; j++) {
          const l0 = col(LATS[j]), l1 = col(LATS[j + 1]);
          if (lat >= l0 && lat <= l1 && Math.abs(LATS[j]) <= 600 && Math.abs(LATS[j + 1]) <= 600) { a0 = l0; a1 = l1; break; }
        }
        if (a0 === null || a1 - a0 < 1e-3) h = alturaTerreno(c.s, lat, wx, wz, c.yE);
        else { const t = (lat - a0) / (a1 - a0); h = hNo(a0) * (1 - t) + hNo(a1) * t; }
      }
      return { c, wx, wz, h, alt: c.p.alt };
    }
    if (vizDepois) caminhosVizinhos(vizDepois);
    if (cdd && !cdd.real) {
      const ladoRio = perfil.info.marEsquerda ? -1 : 1;
      g.add(CIDADE.construir(cid, {
        cfg: cdd, s0, s1, k, semente, pt, chao, por, aguaY, ladoRio, volta: perfil.volta,
        temRio: (s, lado) => temMar && lado === ladoRio && pesoDoMar(s) > 0.25,
        fracao: (s) => C.naVolta(perfil, s) / perfil.volta,
        marcos: (f) => { const l = []; for (let n = Math.floor(s0 / perfil.volta); n * perfil.volta + f * perfil.volta < s1; n++) { const s = (n + f) * perfil.volta; if (s >= s0) l.push(s); } return l; },
      }));
    }
    if (mapa && cid) {
      g.add(CIDADE.construirReais(cid, {
        cfg: cddG || CIDADE.CIDADES.viana, lista: rd ? mapa.edificiosDoTroco(s0, s1) : mapa.edificios(Math.floor(C.naVolta(perfil, s0 + 1) / mapa.trocoDados)), k, semente, leve, por, aguaY, alt0, EX, marcos: mapa.R.marcos,
        altura: alturaMapa, estrada: mapa.estradaPerto, zona: mapa.zona, zonaT, extra: extraK, margem: mapa.margem, dentro: mapa.dentro, chaoEm: mapa.chaoEm, urbano: mapa.urbano, yCais: (2.3 - alt0) * EX, arv: (n, v) => (rl ? 'r_' + n + (v ? 1 : 0) : n), lod: rl ? 'lod' : false, ocupado: mapa.ocupado, pt, s0, s1, sNoTroco: (sm) => { const a = C.naVolta(perfil, s0); return sm >= a && sm < a + (s1 - s0); },
      }));
    }
    const debaixoDeAgua = (q) => (temMar && q.h < aguaY + (mapa ? 0.5 : 2.5)) || (perfil.lagosMundo || []).some((l) => q.h < l.nivel + 2 && Math.hypot(q.wx - l.x, q.wz - l.z) < l.raio * 1.5);
    const zona = (s, f, fase) => ruido(C.naVolta(perfil, s) / f + semente * 3.1 + fase, fase * 1.7);
    const naAldeia = (s, alt) => !mapa && tema.aldeia && zona(s, 1100, 7) > tema.aldeia.limiar && !(tema.aldeia.altMax && alt > tema.aldeia.altMax);
    const fq = qualidade === 0 ? 0.45 : qualidade === 1 ? 0.75 : 1;
    const rumoObj = (c) => Math.PI / 2 - c.p.rumo;

    // árvores (em bosques e clareiras, conforme o ruído)
    const tr = rl ? tema.real : null;
    const nArv = Math.round((tr ? tr.dens : tema.dens) * comp * fq);
    for (let i = 0; i < nArv; i++) {
      const s = s0 + rnd() * (s1 - s0);
      const lado = rnd() < 0.5 ? -1 : 1;
      const lat = lado * ((tri ? tema.longeTrilho || 3.2 : tr ? 7.4 : 10.5) + Math.pow(rnd(), tema.junto || 1.5) * 300);
      const q = chao(s, lat);
      const fb = fbm(q.wx * 0.0052 + semente, q.wz * 0.0052 + 3);
      if (rnd() > 0.5 + fb * tema.bosque * 1.6) continue;
      if (debaixoDeAgua(q)) continue;
      if (tema.limiteArvores && q.alt > tema.limiteArvores - rnd() * 200) continue;
      if (naAldeia(s, q.alt) && Math.abs(lat) < 34) continue;
      if (tr) {
        // árvores novas: perto com folhagem inteira, ao longe como cartão fotografado
        const nome = escolherPeso(tr.arvores, rnd()) + (rnd() < 0.5 ? 0 : 1);
        // os cedros têm ramos até ao chão: perto da estrada entravam pela câmara dentro
        if (nome.startsWith('r_cedro') && Math.abs(lat) < 13) continue;
        if (tri && Math.abs(lat) < 6 && !nome.startsWith('r_folhosa') && !nome.startsWith('r_sobreiro')) continue; // junto ao trilho só árvores de tronco limpo
        if (tri && Math.abs(lat) < (lat * ladoFalesia(s) < 0 ? 90 : 8) && C.pesoPisoEm(perfil, s, 'falesia') > 0.15) continue; // a falésia fica à vista
        if (tri && lat * ladoFalesia(s) < 0 && Math.abs(lat) < 30 && C.pesoPisoEm(perfil, s, 'levada') > 0.15) continue; // e a ribanceira da levada também
        const esc = 0.75 + rnd() * 0.6, br = 0.72 + rnd() * 0.38;
        _cor.setRGB(br * (0.92 + rnd() * 0.16), br, br * (0.82 + rnd() * 0.2));
        por(nome, null, q.wx, q.h - 0.1, q.wz, rnd() * 6.28, esc, _cor.getHex(), esc * (0.9 + rnd() * 0.25), Math.abs(lat) < 75 ? 'lod' : 'longe');
        continue;
      }
      const nome = escolherPeso(tema.arvores, rnd());
      const esc = (0.8 + rnd() * 0.8) * (tema.alturaArv || 1);
      _cor.setHSL(0, 0, 0.82 + rnd() * 0.3);
      if (nome === 'flor' && tema.coresFlor) _cor.set(tema.coresFlor[Math.floor(rnd() * tema.coresFlor.length)]).multiplyScalar(1.15);
      por(nome, null, q.wx, q.h - 0.25, q.wz, rnd() * 6.28, esc, _cor.getHex(), esc * (0.85 + rnd() * 0.4));
    }
    // circuito real: as árvores isoladas que estão no mapa (praças, jardins, alamedas) ficam no sítio delas
    if (mapa) {
      const la = (mapa.arvores || {})[Math.floor(C.naVolta(perfil, s0 + 1) / mapa.trocoDados)] || [];
      for (let i = 0; i + 1 < la.length; i += 2) {
        const x = la[i], z = la[i + 1];
        if (mapa.ocupado(x, z, 1.5) || mapa.estradaPerto(x, z).d < 4.6) continue;
        const esc = 0.95 + h2(x * 0.37, z * 0.53) * 0.5;
        por(rl ? 'r_folhosa' + (h2(z * 0.71, x * 0.29) < 0.5 ? 0 : 1) : 'folhosa', null, x, alturaMapa(x, z) - 0.15, z, h2(x, z) * 6.28, esc, 0xe6e6e6, esc, rl ? 'lod' : false, true);
      }
    }
    // gráficos novos: árvores grandes coladas à estrada, com as copas por cima de quem passa
    if (tr && tr.aleia) {
      const al = tr.aleia;
      for (let s = Math.ceil(s0 / al.passo) * al.passo; s < s1; s += al.passo) for (const lado of [-1, 1]) {
        if (zona(s, 380, 21 + lado * 3) < al.limiar || h2(s * 0.7, lado * 5) < 0.22) continue;
        const nome = escolherPeso(al.modelos, h2(s, lado * 11));
        const lat = lado * (al.lat[0] + (nome === 'r_sequoia' ? 1.8 : nome === 'r_cedro' ? 3.2 : 0) + h2(s, lado * 13) * (al.lat[1] - al.lat[0]));
        const sj = Math.max(s0, Math.min(s1 - 0.5, s + (h2(s, lado * 17) - 0.5) * al.passo * 0.7));
        if (tri && C.pesoPisoEm(perfil, sj, 'falesia') > 0.15) continue; // junto à falésia não há árvores coladas ao caminho
        if (tri && lat * ladoFalesia(sj) < 0 && C.pesoPisoEm(perfil, sj, 'levada') > 0.15) continue; // nem do lado da ribanceira da levada (a copa tapava a vista)
        const q = chao(sj, lat);
        if (debaixoDeAgua(q) || naAldeia(sj, q.alt) || (tema.limiteArvores && q.alt > tema.limiteArvores - 150)) continue;
        const esc = al.esc[0] + h2(s, lado * 19) * (al.esc[1] - al.esc[0]), br = 0.78 + h2(s, lado * 23) * 0.3;
        por(nome + (h2(s, lado * 29) < 0.5 ? 0 : 1), null, q.wx, q.h - 0.15, q.wz, h2(s, 31) * 6.28, esc, _cor.setRGB(Math.min(1, br), Math.min(1, br), br * 0.88).getHex(), esc * (0.95 + h2(s, 37) * 0.2), 'lod');
      }
    }
    // filas ao longo da estrada: alameda de árvores ou sebe de hortênsias
    if (tema.alameda) {
      const al = tema.alameda;
      for (let s = Math.ceil(s0 / al.passo) * al.passo; s < s1; s += al.passo) {
        for (const lado of al.lado ? [al.lado] : [-1, 1]) {
          if (zona(s, 650, 3 + lado) < al.limiar) continue;
          const lat = lado * (al.lat + (al.sebe ? (h2(s, lado) - 0.5) * 0.8 : 0));
          const q = chao(s, lat);
          if (debaixoDeAgua(q)) continue;
          if (al.sebe) _cor.set(tema.coresFlor[Math.floor(h2(Math.floor(s / 40), lado * 3) * tema.coresFlor.length)]).multiplyScalar(1.1);
          else _cor.setHSL(0, 0, 0.9 + h2(s, 2) * 0.2);
          const esc = al.sebe ? 0.95 + h2(s, 5) * 0.5 : 0.95 + h2(s, 5) * 0.25;
          if (rl && al.sebe) { por('r_hortensia', null, q.wx, q.h - 0.05, q.wz, h2(s, 9) * 6.28, esc * 1.15, _cor.multiplyScalar(0.8).getHex(), esc * 1.15, true); continue; }
          const nova = rl && NOVAS[al.modelo];
          if (nova) { const br = 0.8 + h2(s, 2) * 0.25; por(nova + (h2(s, 4) < 0.5 ? 0 : 1), null, q.wx, q.h - 0.1, q.wz, h2(s, 9) * 6.28, esc * 0.9, _cor.setRGB(br, br, br * 0.9).getHex(), esc * 0.95, 'lod'); continue; }
          por(al.modelo, null, q.wx, q.h - 0.12, q.wz, h2(s, 9) * 6.28, esc, _cor.getHex(), esc, al.sebe);
        }
      }
    }
    // muros, vedações e rails
    if (tema.linha) {
      for (let s = Math.ceil(s0 / 6) * 6; s < s1; s += 6) {
        for (const lado of [-1, 1]) {
          const mar0 = temMar && lado === (perfil.info.marEsquerda ? -1 : 1) && pesoDoMar(s) > 0.5;
          const nome = mar0 ? 'rail' : rl && tema.linha.modelo === 'muro' ? 'r_muro' : tema.linha.modelo;
          const vl = nome === 'rail' || nome === 'r_muro' ? null : tema.linha.variante;
          if (!mar0 && zona(s, 520, 11 + lado * 2) < tema.linha.limiar) continue;
          const c = centroEm(s), lat = lado * 6.55;
          const f = centroEm(s + 3), t = centroEm(s - 3);
          if (!por(nome, vl, c.p.x + c.dx * lat, c.yE + 0.02, c.p.z + c.dz * lat, rumoObj(c) + (lado < 0 ? Math.PI : 0), 1, 0xffffff, 1, true)) continue;
          lotes.get(nome + '|' + (vl ? JSON.stringify(vl) : '') + '|p').itens.at(-1).push(Math.atan2(f.yE - t.yE, 6) * (lado < 0 ? -1 : 1));
        }
      }
    }
    // erva, flores e pedras junto à estrada
    for (const [nome, n0, espalha] of tr ? tr.bermas : tema.bermas) {
      const n = Math.round(n0 * comp * fq);
      for (let i = 0; i < n; i++) {
        const s = s0 + rnd() * (s1 - s0);
        const lat = (rnd() < 0.5 ? -1 : 1) * ((tri ? 2.2 : tr ? 6.15 : 6.9) + Math.pow(rnd(), tr ? 1.7 : 2) * (espalha || (nome === 'rocha' ? 30 : 16)));
        const q = chao(s, lat);
        if (debaixoDeAgua(q)) continue;
        if (tri && lat * ladoFalesia(s) < 0 && Math.abs(lat) < 14 && C.pesoPisoEm(perfil, s, 'falesia') > 0.3) continue;
        let esc = 0.7 + rnd() * 0.7;
        if (tr) {
          const br = 0.7 + rnd() * 0.4;
          const et = tr.ervaTom || [1, 1, 1];
          if (nome === 'r_erva' || nome === 'r_ervabaixa') _cor.setRGB(Math.min(1, br * 0.78 * et[0]), Math.min(1, br * et[1]), br * 0.5 * et[2]);
          else if (nome === 'r_arbusto') { _cor.setRGB(br * 0.5, br * 0.72, br * 0.4); esc *= 1.3; }
          else if (nome === 'r_rocha') { _cor.setRGB(br, br, br); esc *= 0.5 + rnd() * 1.4; }
          else _cor.setRGB(br * 0.9, br, br * 0.8);
          por(nome, null, q.wx, q.h - (nome === 'r_rocha' ? 0.1 * esc : 0.04), q.wz, rnd() * 6.28, esc, _cor.getHex(), esc * (0.8 + rnd() * 0.5), true);
          continue;
        }
        if (nome === 'flores') _cor.set(tema.flores[Math.floor(rnd() * tema.flores.length)]).multiplyScalar(1.25);
        else if (nome === 'hortensia') _cor.set((tema.coresFlor || tema.flores)[Math.floor(rnd() * (tema.coresFlor || tema.flores).length)]);
        else if (nome === 'tufo') { _cor.copy(cores.erva[2]).lerp(cores.erva[0], rnd()).multiplyScalar(1.5); esc *= 1.2; }
        else _cor.setHSL(0, 0, 0.8 + rnd() * 0.3);
        por(nome, null, q.wx, q.h - 0.05, q.wz, rnd() * 6.28, esc, _cor.getHex(), esc, true);
      }
    }
    // BTT: pedras e lajes de xisto nos troços técnicos, raízes a atravessar o caminho, rochas na borda da falésia
    if (tri) {
      for (let s = Math.ceil(s0 / 1.5) * 1.5; s < s1; s += 1.5) {
        const pz = C.pisoEm(perfil, s);
        if (pz === 'ponte' || pz === 'single') continue;
        const p = pt(s), dx = Math.cos(p.rumo), dz = Math.sin(p.rumo), w = C.larguraEm(perfil, s);
        const em = (lat, sv) => { const q = pt(sv); return [q.x + Math.cos(q.rumo) * lat, q.y, q.z + Math.sin(q.rumo) * lat]; };
        const r1 = h2(s * 1.31, 3), r2 = h2(s * 0.77, 5), r3 = h2(s * 2.13, 7);
        if (pz === 'raizes') {
          if (r1 < 0.75) {
            const lat = (r2 - 0.5) * 0.6, sv = s + (r3 - 0.5);
            const [x, y, z] = em(lat, sv);
            const esc = 0.55 + r3 * 0.35;
            por('r_raiz' + Math.floor(r2 * 2.99), null, x, y + 0.01, z, -p.rumo + (r1 - 0.3) * 1.3, esc, _cor.setRGB(0.75 + r2 * 0.3, 0.7 + r2 * 0.25, 0.62 + r2 * 0.2).getHex(), esc, true);
          }
          continue;
        }
        if (pz === 'pedra' || pz === 'falesia') {
          // lajes soltas no caminho (pequenas ao meio, onde passam as rodas) e pedras maiores nas bordas
          for (let k = 0; k < 3; k++) {
            const a = h2(s * 3.7 + k, 11), b = h2(s * 1.9 + k, 13), c = h2(s * 5.3 + k, 17);
            const lat = (a * 2 - 1) * (w + 0.2), sv = s + (b - 0.5) * 1.4;
            const meio = Math.abs(lat) < w * 0.55;
            const esc = meio ? 0.12 + c * 0.13 : 0.18 + c * 0.3;
            const [x, y, z] = em(lat, sv);
            const br = 0.62 + b * 0.35;
            por(c < 0.75 ? 'r_laje' : 'r_rocha', null, x, y + 0.04 - esc * 0.12, z, a * 6.28, esc, _cor.setRGB(br, br * 0.98, br * 0.94).getHex(), esc * (0.7 + b * 0.5), true);
          }
          // lajedo: placas grandes e chatas da rocha-mãe, encaixadas no caminho, umas mais salientes do que outras (degraus)
          if (h2(s * 0.53, 19) < 0.7) {
            const a = h2(s * 1.7, 23), b = h2(s * 2.9, 29), lat = (a * 2 - 1) * w * 0.75, [x, y, z] = em(lat, s + (b - 0.5));
            const esc = 0.45 + b * 0.5, escY = esc * (0.35 + a * 0.4), sobe = 0.015 + h2(s * 4.1, 31) * 0.08;
            const br = 0.7 + a * 0.3;
            por('r_laje', null, x, y + 0.04 + sobe - 0.55 * 0.27 * escY, z, b * 6.28, esc, _cor.setRGB(br, br * 0.97, br * 0.92).getHex(), escY, true);
          }
          if (r1 < 0.35) { const lado = r2 < 0.5 ? -1 : 1, lat = lado * (w + 0.5 + r3 * 0.6), [x, y, z] = em(lat, s); const esc = 0.35 + r3 * 0.45; por('r_rocha', null, x, y - 0.08, z, r1 * 30, esc, _cor.setRGB(0.8, 0.79, 0.76).getHex(), esc * 0.8, true); }
          if (pz === 'falesia') {
            const lf = ladoFalesia(s);
            // borda da falésia: rochas soltas, com intervalos
            if (r2 < 0.45) { const lat = -lf * (2.55 + r3 * 0.5), [x, , z] = em(lat, s), q = chao(s, lat), esc = 0.35 + r1 * 0.6; por('r_rocha', null, x, Math.max(q.h, p.y - 0.3) - 0.1, z, r3 * 20, esc, _cor.setRGB(0.78, 0.77, 0.74).getHex(), esc * (0.6 + r2), true); }
            // parede de rocha do lado de cima
            if (r3 < 0.5) { const lat = lf * (3.2 + r1 * 1.8), [x, , z] = em(lat, s), q = chao(s, lat), esc = 0.8 + r2 * 1.4; por('r_rocha', null, x, q.h - esc * 0.25, z, r1 * 20, esc, _cor.setRGB(0.72, 0.7, 0.68).getHex(), esc * (0.9 + r3), true); }
          }
          continue;
        }
        if (pz === 'gravilha' && r1 < 0.25) { const lat = (r2 * 2 - 1) * (w + 0.4), [x, y, z] = em(lat, s), esc = 0.12 + r3 * 0.15; por('r_rocha', null, x, y + 0.02 - esc * 0.1, z, r1 * 30, esc, _cor.setRGB(0.85, 0.83, 0.8).getHex(), esc * 0.7, true); }
        if (pz === 'estradao' && r1 < 0.12) { const lado = r2 < 0.5 ? -1 : 1, lat = lado * (w + 0.15 + r3 * 0.3), [x, y, z] = em(lat, s), esc = 0.25 + r3 * 0.4; por('r_rocha', null, x, y - 0.06, z, r1 * 30, esc, _cor.setRGB(0.8, 0.76, 0.7).getHex(), esc * 0.7, true); }
      }
    }
    // vinhas em socalcos
    if (tema.vinhas) {
      const n = Math.round(tema.vinhas.n * comp * fq);
      // gráficos novos: bardos alinhados, em parcelas cheias (cada parcela com a sua cor de outono)
      for (let i = 0; rl && i < n * 12; i++) {
        const s = Math.round((s0 + rnd() * (s1 - s0)) / 6.2) * 6.2;
        const lat = Math.round((rnd() < 0.5 ? -1 : 1) * (13 + Math.pow(rnd(), 1.5) * 200) / 2.3) * 2.3;
        if (s < s0 || s >= s1) continue;
        const q = chao(s, lat);
        const parcela = h2(Math.floor(q.wx / 64), Math.floor(q.wz / 64));
        if (parcela < 0.42 || debaixoDeAgua(q) || naAldeia(s, q.alt)) continue;
        _cor.set(tema.vinhas.cores[Math.floor(parcela * 37) % tema.vinhas.cores.length]).multiplyScalar(0.8 + rnd() * 0.2);
        por('r_vinha', null, q.wx, q.h - 0.05, q.wz, rumoObj(q.c), 1, _cor.getHex(), 0.85 + rnd() * 0.25);
      }
      for (let i = 0; !rl && i < n; i++) {
        const s = s0 + rnd() * (s1 - s0);
        const lat = (rnd() < 0.5 ? -1 : 1) * (15 + Math.pow(rnd(), 1.3) * 230);
        const q = chao(s, lat);
        if (debaixoDeAgua(q)) continue;
        _cor.set(tema.vinhas.cores[Math.floor(h2(Math.floor(q.wx / 60), Math.floor(q.wz / 60)) * tema.vinhas.cores.length)]).multiplyScalar(0.9 + rnd() * 0.3);
        por('vinha', null, q.wx, q.h, q.wz, rumoObj(q.c), 1.3, _cor.getHex(), 1.3);
      }
    }
    // casa de aldeia dos gráficos novos: estilo da região, uma de quatro variantes, cor da casa e o que a rodeia
    // (muro de pedra ou sebe à frente com a entrada aberta, árvore no quintal, arbustos ou hortênsias junto à fachada)
    const CORES_MADEIRA = [0x6b4a2e, 0x456b3f, 0x7a3a2a, 0x2f4f6f], CORES_ACORES = [0x3f8a4a, 0xb8322a, 0x2a62b8, 0x2f2f33, 0xd9b23a];
    function casaComEnvolvente(s, lado, v, grande, lat, q, ry) {
      const ad = tema.aldeia, estilos = ad.estilos || ['terrea'];
      const t = grande ? 'dois' : estilos[Math.floor(h2(s * 1.7, lado * 11) * estilos.length)];
      const k = Math.floor(h2(s * 2.3, lado * 13) * 4), nome = 'r_casa_' + t + k, mod = real.modelos[nome];
      if (!mod) return;
      const larg = mod.larg || 8, latC = lat + lado * (larg > 14 ? 4 : 0), qc = latC === lat ? q : chao(s, latC);
      if (Math.abs(qc.h - q.h) > 3) return;
      const cor = grande ? 0xd8d2c4 : t === 'xisto' ? CORES_MADEIRA[Math.floor(h2(s, lado * 19) * 4)] : t === 'acores' ? CORES_ACORES[Math.floor(h2(s, lado * 19) * 5)] : v.barra || 0x2a62b8;
      if (!por(nome, null, qc.wx, qc.h - 0.3, qc.wz, ry, grande ? 1.1 : 1 + h2(s, 3) * 0.12, cor)) return;
      const e = h2(s * 3.1, lado * 17), meio = larg / 2 + 1.5, latF = latC - lado * 6.2;
      // muro de pedra ou sebe entre a casa e a estrada, com uma abertura à frente da porta
      if (e < (ad.muro ?? 0.45)) {
        for (let off = -meio + 3; off <= meio - 2.9; off += 6) {
          if (Math.abs(off) < 2.5) continue;
          const qm = chao(s + off, latF), cm = centroEm(s + off);
          if (Math.abs(qm.h - qc.h) > 2) continue;
          if (por('r_muro', null, qm.wx, qm.h - 0.05, qm.wz, rumoObj(cm) + (lado < 0 ? Math.PI : 0), 1, 0xffffff, 1, true)) lotes.get('r_muro||p').itens.at(-1).push(0);
        }
      } else if (e < 0.75) {
        for (let off = -meio; off <= meio; off += 1.6) {
          if (Math.abs(off) < 1.6) continue;
          const qm = chao(s + off, latF);
          _cor.setRGB(0.36, 0.56, 0.3);
          por('r_arbusto', null, qm.wx, qm.h - 0.05, qm.wz, h2(off, s) * 6.28, 0.75, _cor.getHex(), 0.65 + h2(s, off) * 0.2, true);
        }
      }
      // árvore do quintal, de um dos lados da casa
      const tr2 = tema.real && tema.real.arvores;
      if (tr2 && h2(s, lado * 23) < 0.7) {
        const ls = h2(s, lado * 29) < 0.5 ? -1 : 1, qa = chao(s + ls * (larg / 2 + 3.5), latC + lado * (1 + h2(s, 31) * 3));
        const na = escolherPeso(tr2, h2(s, lado * 37)) + (h2(s, 41) < 0.5 ? 0 : 1);
        if (!na.startsWith('r_cedro') && !na.startsWith('r_sequoia')) { const esc = 0.7 + h2(s, 43) * 0.4; por(na, null, qa.wx, qa.h - 0.1, qa.wz, h2(s, 47) * 6.28, esc, 0xd8e0c8, esc, 'lod'); }
      }
      // arbustos ou hortênsias encostados à fachada
      const nArb = Math.floor(h2(s, lado * 53) * 3);
      for (let i = 0; i < nArb; i++) {
        const off = (h2(s, i * 7 + lado) - 0.5) * (larg - 2);
        if (Math.abs(off) < 1.4) continue;
        const qb = chao(s + off, latC - lado * 4.1);
        if (ad.flores) { _cor.set(ad.flores[Math.floor(h2(s, i * 11) * ad.flores.length)]); por('r_hortensia', null, qb.wx, qb.h - 0.05, qb.wz, h2(s, i) * 6.28, 0.6, _cor.getHex(), 0.6, true); }
        else { _cor.setRGB(0.4, 0.6, 0.32); por('r_arbusto', null, qb.wx, qb.h - 0.05, qb.wz, h2(s, i) * 6.28, 0.6, _cor.getHex(), 0.55, true); }
      }
    }
    // aldeias: casas viradas para a estrada e candeeiros
    if (tema.aldeia && !cdd && !mapa) {
      const ad = tema.aldeia;
      for (let s = Math.ceil(s0 / 26) * 26; s < s1; s += 26) {
        const c = centroEm(s);
        if (!naAldeia(s, c.p.alt)) { if (!ad.sempreCandeeiros) continue; } else {
          for (const lado of ad.lado ? [ad.lado] : [-1, 1]) {
            if (h2(s, lado * 7) < 0.3) continue;
            const v = ad.casas[Math.floor(h2(s * 1.3, lado) * ad.casas.length)];
            const grande = v.m === 'moradia';
            const lat = lado * ((grande ? 21 : 16) + h2(s, lado) * 8);
            const q = chao(s, lat);
            if (debaixoDeAgua(q) || Math.abs(q.h - c.yE) > 5) continue;
            const ry = Math.atan2(-lado * c.dx, -lado * c.dz);
            const vv = Object.assign({}, v); delete vv.m; delete vv.t;
            if (rl && real.modelos.r_casa0) { casaComEnvolvente(s, lado, v, grande, lat, q, ry); continue; }
            por(v.m || 'casa', vv, q.wx, q.h - 0.3, q.wz, ry, grande ? 1 : 1.05 + h2(s, 3) * 0.2, 0xffffff);
          }
        }
        if ((ad.candeeiros && naAldeia(s, c.p.alt)) || ad.sempreCandeeiros) {
          const lado = Math.round(s / 26) % 2 ? 1 : -1, lat = lado * 6.3;
          por('candeeiro', null, c.p.x + c.dx * lat, c.yE + 0.1, c.p.z + c.dz * lat, Math.atan2(-lado * c.dz, lado * c.dx) + Math.PI, 1, 0xffffff);
        }
      }
    }
    // objetos soltos: fardos, vacas, barcos, rochedos…
    for (const [nome, n0, l0, l1, esc0, onde, variante] of tema.soltos || []) {
      const n = Math.floor(n0 * comp) + (rnd() < (n0 * comp) % 1 ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const s = s0 + rnd() * (s1 - s0);
        const ladoMar = perfil.info.marEsquerda ? -1 : 1;
        const lado = onde === 'mar' ? ladoMar : rnd() < 0.5 ? -1 : 1;
        if (onde === 'mar' && !(temMar && pesoDoMar(s) > 0.9)) continue;
        const lat = lado * (l0 + rnd() * (l1 - l0));
        const q = chao(s, lat);
        if (onde === 'mar') { if (q.h > aguaY - 1) continue; q.h = aguaY - (nome === 'barco' ? 0.1 : 1.5); } else if (debaixoDeAgua(q)) continue;
        if (ehPlanta(nome) && tema.limiteArvores && q.alt > tema.limiteArvores) continue;
        const esc = esc0 * (0.75 + rnd() * 0.5);
        if (rl && NOVAS[nome]) { por(NOVAS[nome] + (rnd() < 0.5 ? 0 : 1), null, q.wx, q.h - 0.1, q.wz, rnd() * 6.28, esc, new THREE.Color().setHSL(0, 0, 0.75 + rnd() * 0.25).getHex(), esc, 'lod'); continue; }
        por(rl && nome === 'rocha' ? 'r_rocha' : nome, variante || null, q.wx, q.h - (nome === 'rocha' || nome === 'leixao' ? 0.4 * esc : 0.05), q.wz, rnd() * 6.28, esc, new THREE.Color().setHSL(0, 0, 0.85 + rnd() * 0.25).getHex());
      }
    }
    // turbinas eólicas nas cumeadas
    if (tema.eolicas && h2(k * 3.7, semente) < tema.eolicas) {
      const s = s0 + rnd() * (s1 - s0), lat = (rnd() < 0.5 ? -1 : 1) * (150 + rnd() * 160);
      const q = chao(s, lat);
      if (!debaixoDeAgua(q)) {
        const t = criarRotor('eolica', matRotor);
        t.position.set(q.wx, q.h - 1, q.wz); t.rotation.y = 0.6 + rnd();
        g.add(t); g.userData.animados.push(t);
      }
    }
    // monumentos em pontos fixos da volta
    for (const mc of tema.marcos || []) {
      if (mc.mapa) {
        // circuito real: o monumento fica no sítio que tem no mapa, com a orientação verdadeira
        const pm = mapa && mapa.R.marcos[mc.mapa];
        if (!pm) continue;
        const a = C.naVolta(perfil, s0);
        if (mapa.rede) { const q = mapa.rotaPerto(pm[0], pm[1], s0 - 700, s1 + 700); if (!(q.d < 500 && q.s >= s0 && q.s < s1)) continue; } // (mapa livre: cabe ao troço que lhe passa mais perto)
        else if (!(pm[2] >= a && pm[2] < a + (s1 - s0))) continue;
        const y = mc.agua ? aguaY : (mapa.altEm(pm[0], pm[1]) - alt0) * EX;
        if (mc.agua) {
          // navio atracado: o relevo do mapa é grosso (30 m), por isso procura-se à volta o sítio e o rumo com mais água por baixo do casco
          let melhor = -1, bx = pm[0], bz = pm[1], br = mc.ry || 0;
          for (let d = 0; d <= 60; d += 15) for (let a = 0; a < (d ? 8 : 1); a++) for (let r = 0; r < 8; r++) {
            const cx = pm[0] + Math.cos(a * Math.PI / 4) * d, cz = pm[1] + Math.sin(a * Math.PI / 4) * d, ry = r * Math.PI / 8;
            let n = 0;
            for (let u = -42; u <= 42; u += 12) for (const w of [-9, 9]) { const px = cx + Math.cos(ry) * u + Math.sin(ry) * w, pz = cz - Math.sin(ry) * u + Math.cos(ry) * w; if (alturaMapa(px, pz) < aguaY - 1 && !mapa.ocupado(px, pz, 2)) n++; }
            if (n - d * 0.05 > melhor) { melhor = n - d * 0.05; bx = cx; bz = cz; br = ry; }
          }
          por(mc.modelo, mc.variante || null, bx, y + (mc.dy || 0), bz, br, mc.escala || 1, 0xffffff, mc.escala || 1, false, true);
          continue;
        }
        por(mc.modelo, mc.variante || null, pm[0], y + (mc.dy || 0), pm[1], mc.ry != null ? mc.ry : pm[3] || 0, mc.escala || 1, 0xffffff, mc.escala || 1, false, true);
        if (mc.rotor) { const t = criarRotor('moinho', matRotor); t.position.set(pm[0], y, pm[1]); t.rotation.y = mc.ry || 0; t.scale.setScalar(mc.escala || 1); g.add(t); g.userData.animados.push(t); }
        continue;
      }
      const sm = mc.cume ? cumeS : mc.f * perfil.volta;
      for (let n = Math.floor(s0 / perfil.volta); n * perfil.volta + sm < s1; n++) {
        const s = n * perfil.volta + sm;
        if (s < s0 || (perfil.info.livre && n > 0)) continue;
        const q = chao(s, mc.lat);
        const y = (mc.alto ? q.h + mc.alto * 0.25 : Math.max(q.h, temMar ? aguaY + 1 : -1e9)) - 0.4;
        const ry = Math.atan2(-Math.sign(mc.lat) * q.c.dx, -Math.sign(mc.lat) * q.c.dz);
        por(mc.modelo, mc.variante || null, q.wx, y, q.wz, ry, mc.escala || 1, 0xffffff);
        if (mc.rotor) {
          const t = criarRotor('moinho', matRotor);
          t.position.set(q.wx, y, q.wz); t.rotation.y = ry; t.scale.setScalar(mc.escala || 1);
          g.add(t); g.userData.animados.push(t);
        }
      }
    }
    // instâncias: um desenho por modelo
    lotes.forEach((l) => {
      const rm = rl && real.modelos[l.nome];
      if (rm) {
        const lote = (geo, mat, sombra, comCor, recebe, grupo) => {
          const im = new THREE.InstancedMesh(geo, mat, l.itens.length);
          l.itens.forEach((x, i) => {
            _mat.compose(_p3.set(x[0], x[1], x[2]), _q.setFromEuler(_eu.set(0, x[3], x[7] || 0, 'YZX')), _esc.set(x[4], x[6], x[4]));
            im.setMatrixAt(i, _mat);
            if (comCor) { _cor.set(x[5] == null ? 0xffffff : x[5]); if (rm.tom) _cor.multiply(rm.tom); im.setColorAt(i, _cor); }
          });
          im.castShadow = !!sombra && qualidade >= 1; im.receiveShadow = !!recebe && !leve;
          grupo.add(im);
        };
        if (l.pertoSo !== 'longe') rm.partes.forEach((p) => lote(p.geo, p.mat, p.sombra, p.cor, p.recebe, l.pertoSo ? perto : g));
        if (rm.longe && l.pertoSo) lote(rm.longe.geo, rm.longe.mat, false, true, false, l.pertoSo === 'longe' ? g : longe);
        return;
      }
      const md = modelo(l.nome, l.variante);
      md.geo.userData.partilhada = true; if (md.luz) md.luz.userData.partilhada = true;
      const planta = ehPlanta(l.nome);
      const fazer = (geo, mat, sombra) => {
        const im = new THREE.InstancedMesh(geo, mat, l.itens.length);
        l.itens.forEach((x, i) => {
          _mat.compose(_p3.set(x[0], x[1], x[2]), _q.setFromEuler(_eu.set(0, x[3], x[7] || 0, 'YZX')), _esc.set(x[4], x[6], x[4]));
          im.setMatrixAt(i, _mat);
          if (mat !== matLuz) im.setColorAt(i, _cor.set(x[5] == null ? 0xffffff : x[5]));
        });
        im.castShadow = sombra; im.receiveShadow = !leve && !planta;
        (l.pertoSo ? perto : g).add(im);
      };
      const pequeno = l.pertoSo && l.nome !== 'muro' && l.nome !== 'rail' && l.nome !== 'vedacao';
      fazer(md.geo, planta ? matFolha : DE_PEDRA[l.nome] ? matPedra : matObj, qualidade === 2 && !pequeno && l.nome !== 'vinha');
      if (md.luz) fazer(md.luz, matLuz, false);
    });
    // olhos-de-gato no eixo da estrada (brilham com o sol baixo); no trilho de terra não há balizas, olhos-de-gato nem marcos
    if (!leve && !tri) {
      const olhos = [];
      for (let s = Math.ceil(s0 / 12) * 12; s < s1; s += 12) olhos.push(s);
      const im = new THREE.InstancedMesh(geoOlho, matOlho, olhos.length * 2);
      olhos.forEach((s, i) => {
        const c = pt(s);
        [-3.2, 3.2].forEach((lat, j) => {
          _mat.compose(_p3.set(c.x + Math.cos(c.rumo) * lat, c.y + 0.06, c.z + Math.sin(c.rumo) * lat), _q.setFromEuler(_eu.set(0, Math.PI / 2 - c.rumo, 0)), _esc.set(1, 1, 1));
          im.setMatrixAt(i * 2 + j, _mat);
        });
      });
      perto.add(im);
    }
    // balizas brancas com refletor de 8 em 8 metros, dos dois lados: ao passarem depressa dão a noção da velocidade
    if (!tri && !(mapa && (cdd || zonaT === 's'))) {
      const bal = [];
      for (let s = Math.ceil(s0 / 8) * 8; s < s1; s += 8) bal.push(s);
      const im = new THREE.InstancedMesh(geoBaliza, matPoste, bal.length * 2), im2 = new THREE.InstancedMesh(geoBaliza, matOlho, bal.length * 2);
      bal.forEach((s, i) => {
        const c = pt(s);
        [-3.85, 3.85].forEach((lat, j) => {
          _q.setFromEuler(_eu.set(0, Math.PI / 2 - c.rumo, 0));
          _mat.compose(_p3.set(c.x + Math.cos(c.rumo) * lat, c.y + 0.1, c.z + Math.sin(c.rumo) * lat), _q, _esc.set(1, 1, 1));
          im.setMatrixAt(i * 2 + j, _mat);
          _mat.compose(_p3.set(c.x + Math.cos(c.rumo) * lat, c.y + 0.52, c.z + Math.sin(c.rumo) * lat), _q, _esc.set(1.25, 0.16, 1.15));
          im2.setMatrixAt(i * 2 + j, _mat);
        });
      });
      perto.add(im); perto.add(im2);
    }
    // marcos de quilómetro
    for (let m = Math.ceil(s0 / 1000) * 1000; m < s1; m += 1000) {
      if (m === 0 || tri) continue;
      const c = pt(m);
      const poste = new THREE.Mesh(geoPoste, matPoste);
      poste.position.set(c.x + Math.cos(c.rumo) * 6.4, c.y + 0.1, c.z + Math.sin(c.rumo) * 6.4);
      poste.rotation.y = Math.PI / 2 - c.rumo;
      const topo = new THREE.Mesh(geoPoste, matPosteTopo);
      topo.position.y = 1.1; topo.scale.set(1.04, 0.2, 1.08);
      poste.add(topo);
      g.add(poste);
    }
    // placas de inclinação à entrada das rampas
    for (let s = Math.ceil(s0 / 50) * 50; s < s1; s += 50) {
      const antes = C.inclinacaoEm(perfil, s - 60);
      let mx = 0, media = 0;
      for (let q = 0; q < 300; q += 30) { const gi = C.inclinacaoEm(perfil, s + q); media += gi / 10; if (Math.abs(gi) > Math.abs(mx)) mx = gi; }
      if (!(Math.abs(media) >= 2.5 && Math.abs(antes) < 2 && Math.abs(C.inclinacaoEm(perfil, s + 30)) >= 2)) continue;
      const c = pt(s);
      const placa = new THREE.Mesh(geoPlaca, new THREE.MeshBasicMaterial({ map: FX.texturaPlaca((mx > 0 ? '+' : '−') + Math.round(Math.abs(mx)) + '%', C.corInclinacao(mx)), side: THREE.DoubleSide }));
      const lp = tri ? 2.9 : 6.6;
      placa.position.set(c.x + Math.cos(c.rumo) * lp, c.y + 2.6, c.z + Math.sin(c.rumo) * lp);
      placa.rotation.y = -c.rumo;
      const pe = new THREE.Mesh(geoPoste, matPoste); pe.scale.set(0.5, 1.75, 0.6); pe.position.set(0, -2.6, -0.05);
      placa.add(pe);
      g.add(placa);
    }
    // arco de partida/chegada no início de cada volta, e outro na meta escolhida quando ela fica a meio
    const sArcos = [];
    for (let n = Math.ceil(s0 / perfil.volta); perfil.circular && n * perfil.volta < s1; n++) sArcos.push(n * perfil.volta);
    const sm = perfil.meta;
    if (sm && isFinite(sm) && sm >= s0 && sm < s1 && Math.abs(sm - Math.round(sm / perfil.volta) * perfil.volta) > 30) sArcos.push(sm);
    for (const sA of sArcos) {
      const c = pt(sA);
      const arco = new THREE.Group();
      arco.position.set(c.x, c.y, c.z);
      arco.rotation.y = -c.rumo;
      [-5.0, 5.0].forEach((x) => { const m = new THREE.Mesh(geoArco, matArco); m.scale.y = 6.4; m.position.set(x, 3.2, 0); m.castShadow = !leve; arco.add(m); });
      const trave = new THREE.Mesh(geoArco, matArco); trave.scale.y = 10.6; trave.rotation.z = Math.PI / 2; trave.position.y = 6.4; arco.add(trave);
      const faixa = new THREE.Mesh(geoFaixa, matMeta);
      faixa.position.set(0, 5.5, 0);
      arco.add(faixa);
      g.add(arco);
    }
    g.userData.animados.forEach((a) => animados.add(a));
    cena.add(g);
    return g;
  }
  function libertar(g) {
    cena.remove(g);
    (g.userData.animados || []).forEach((a) => animados.delete(a));
    g.traverse((o) => {
      if (o.geometry && !o.geometry.userData.partilhada) o.geometry.dispose();
      if (o.isInstancedMesh) o.dispose();
    });
  }
  // o passe final puxa pela saturação no aspeto antigo; com texturas fotográficas fica quase neutro
  function corFinal() {
    if (!passeCor) return;
    const rl = usarReal();
    passeCor.uniforms.saturacao.value = rl ? tema.real.sat || 1.04 : 1.2; passeCor.uniforms.contraste.value = rl ? tema.real.contraste || 1.04 : 1.06;
  }
  function limparTrocos() { trocos.forEach((g) => g && libertar(g)); trocos.clear(); }

  // ---------- serras ao longe, nuvens e balões ----------
  function criarAneis() {
    aneis.children.slice().forEach((m) => { aneis.remove(m); m.geometry.dispose(); });
    const lg = tema.longe, rlA = usarReal(), solC = new THREE.Color(tema.sol.cor);
    // gráficos novos: as serras ao longe azulam com a distância, como na neblina a sério
    const hz = new THREE.Color(rlA ? tema.real.nev[0] : tema.ceu[2]), base = new THREE.Color(rlA ? tema.real.longe || 0x3c5648 : lg.cor);
    [[2700, 0.5, 0.18, 5.1], [4300, 0.85, 0.42, 3.3], [6500, 1.35, 0.66, 2.1]].forEach(([raio, altF, nev, freq], n) => {
      const seg = 220, pos = [], cor = [], idx = [];
      const cTopo = base.clone().lerp(hz, nev), cBase = base.clone().lerp(hz, Math.min(1, nev + 0.3));
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        const m = fbm(Math.cos(a) * freq + semente + n * 9, Math.sin(a) * freq + n * 5) * 0.9 + 0.4 + 0.25 * fbm(Math.cos(a) * freq * 4 + 3, Math.sin(a) * freq * 4);
        let alt = (90 + 620 * Math.max(0.04, m)) * altF * lg.alt;
        if (lg.pico && n === 2) alt += 2300 * Math.pow(Math.max(0, 1 - Math.abs(((a - 4.0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI) / 0.36), 1.25); // a montanha do Pico
        pos.push(Math.cos(a) * raio, -600, Math.sin(a) * raio, Math.cos(a) * raio, alt, Math.sin(a) * raio);
        // lado do sol mais quente
        const s = Math.max(0, Math.cos(a - tema.sol.az));
        const t = cTopo.clone().lerp(solC, s * (rlA ? 0.06 : 0.22));
        if (lg.neve && n > 0 && alt > 520 * lg.alt) t.lerp(new THREE.Color(0xffffff), 0.75);
        cor.push(cBase.r, cBase.g, cBase.b, t.r, t.g, t.b);
        if (i < seg) { const q = i * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3));
      geo.setIndex(idx);
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }));
      m.renderOrder = -8 + n * 0; m.frustumCulled = false; m.userData.paralaxe = [0.00009, 0.00005, 0.00002][n];
      aneis.add(m);
    });
  }
  function criarNuvens() {
    nuvens.children.slice().forEach((m) => { nuvens.remove(m); m.material.dispose(); });
    const r = aleatorio(semente * 13 + 3), nv = tema.nuvens, n = Math.round(nv.n * (leve ? 0.6 : 1));
    const solC = new THREE.Color(tema.sol.cor);
    for (let i = 0; i < n; i++) {
      const ang = r() * Math.PI * 2, dist = 1700 + r() * 4200, baixa = r() < 0.4;
      const cor2 = new THREE.Color(nv.cor).lerp(solC, Math.max(0, Math.cos(ang - tema.sol.az)) * 0.5).multiplyScalar(baixa ? 1.15 : 1);
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: texNuvens[i % 3], color: cor2, transparent: true, depthWrite: false, fog: false, opacity: 0.9 }));
      m.position.set(Math.cos(ang) * dist, baixa ? 380 + r() * 300 : 800 + r() * 900, Math.sin(ang) * dist);
      m.scale.set((1500 + r() * 1700) * (baixa ? 1.5 : 1), (480 + r() * 420) * (baixa ? 0.55 : 1), 1);
      m.userData.v = 4 + r() * 6;
      nuvens.add(m);
    }
  }
  function criarBaloes() {
    baloes.children.slice().forEach((m) => { baloes.remove(m); m.geometry.dispose(); });
    if (!tema.baloes || leve) return;
    const r = aleatorio(semente + 5);
    [[0xe5322d, 0xffd84a], [0x2a7de1, 0xffffff], [0xff7a1a, 0x8e44ad]].forEach((cs, i) => {
      const c = new Construtor();
      for (let q = 0; q < 8; q++) { const a = (q / 8) * Math.PI * 2; c.forma('esfera', Math.cos(a) * 2.2, 12, Math.sin(a) * 2.2, 6.2, 9, 6.2, cs[q % 2], cs[q % 2]); }
      c.forma('cone8', 0, 4.2, 0, 4.4, 7, 4.4, cs[0], cs[1], Math.PI, 0, 0);
      c.caixa(0, -1.6, 0, 1.6, 1.3, 1.6, 0x7a5a3a);
      const m = new THREE.Mesh(c.geometria(), matObj);
      m.userData.o = [(r() - 0.5) * 1600, 150 + r() * 220, 500 + r() * 900, r() * 6];
      m.scale.setScalar(2.2);
      baloes.add(m);
    });
  }

  // ---------- pós-processamento ----------
  let composer = null, bloom = null, passeCor = null, usarBloom = !leve && opcoes.bloom !== false;
  function prepararComposer() {
    if (composer || !PP || !usarBloom) return;
    const alvo = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: qualidade === 2 ? 4 : 0 });
    composer = new PP.EffectComposer(renderer, alvo);
    composer.addPass(new PP.RenderPass(cena, camara));
    bloom = new PP.UnrealBloomPass(new THREE.Vector2(256, 256), tema.bloom || 0.5, 0.7, 1.15);
    composer.addPass(bloom);
    passeCor = new PP.ShaderPass(FX.PasseCor);
    composer.addPass(passeCor);
    corFinal();
    composer.addPass(new PP.OutputPass());
    tamanho.w = 0;
  }

  function definirCircuito(p) {
    perfil = p; _estrAm = null; _estrRede = null;
    if (!p.trajeto) C.trajeto(p);
    semente = p.semente = p.semente || (Array.from(p.info.id || 'x').reduce((a, ch) => a + ch.charCodeAt(0), 0) % 97) + 1;
    tema = TEMAS[p.info.cenario] || TEMAS.campo;
    EX = p.info.exagero || 1.8;
    pedirMapa(p);
    // trilho de BTT: bicicletas de BTT para quem joga, para a equipa e para os outros ciclistas
    if (!!(tema.trilho || tema.btt) !== !!ciclista.btt) { definirCiclista(cfgCic); trocarBicisBots(); if (equipa.length) criarEquipa(); }
    alt0 = p.altitudes[0];
    versao = p.versao || 0;
    // ponto mais alto da volta (para o monumento do cume)
    let mx = -1e9; cumeS = 0;
    for (let m = 0; m < (p.rede ? 3000 : p.volta); m += 50) { const a = C.altitudeEm(p, m); if (a > mx) { mx = a; cumeS = m; } }
    cores.erva = tema.erva.map((c) => new THREE.Color(c));
    cores.campos = (tema.campos || []).map((c) => new THREE.Color(c));
    cores.rocha.set(tema.rocha); cores.berma.set(tema.berma);
    // luz e céu
    const so = tema.sol;
    dirSol.set(Math.cos(so.el) * Math.cos(so.az), Math.sin(so.el), Math.cos(so.el) * Math.sin(so.az)).normalize();
    sol.color.set(so.cor); sol.intensity = so.forca;
    hemi.color.set(tema.amb[0]); hemi.groundColor.set(tema.amb[1]); hemi.intensity = tema.amb[2];
    const u = ceu.mat.uniforms;
    u.cima.value.set(tema.ceu[0]); u.meio.value.set(tema.ceu[1]); u.horizonte.value.set(tema.ceu[2]); u.corSol.value.set(so.cor); u.dirSol.value.copy(dirSol);
    brilhoSol.material.color.set(so.cor).multiplyScalar(0.55);
    renderer.toneMappingExposure = tema.exp || 1;
    cena.fog = new THREE.Fog(tema.nev[0], tema.nev[1], Math.min(tema.nev[2], qualidade === 0 ? 1500 : 4200));
    if (tema.real && tema.real.cidade) pedirCidade();
    const rl = usarReal();
    if (real) real.ceu.malha.visible = rl;
    ceu.malha.visible = brilhoSol.visible = nuvens.visible = !rl;
    if (rl) {
      // céu fotográfico: o sol da cena fica onde está o sol da fotografia, com a cor e a neblina do tema novo
      const tr = tema.real;
      // a altura do sol pode ser mais baixa do que na fotografia (sombras compridas de fim de tarde)
      const el = tr.solEl || real.solCeu.el;
      dirSol.set(Math.cos(el) * Math.cos(so.az), Math.sin(el), Math.cos(el) * Math.sin(so.az)).normalize();
      real.ceu.mat.uniforms.rodar.value = real.solCeu.u - so.az / (Math.PI * 2);
      real.ceu.mat.uniforms.nevoa.value.set(tr.nev[0]);
      real.ceu.mat.uniforms.brilho.value = tr.ceu || 1;
      sol.color.set(tr.sol[0]); sol.intensity = tr.sol[1];
      hemi.color.set(tr.amb[0]); hemi.groundColor.set(tr.amb[1]); hemi.intensity = tr.amb[2];
      cena.fog.color.set(tr.nev[0]);
      renderer.toneMappingExposure = tr.exp || 1;
      real.ref.value.copy(cores.erva[0]);
      const tc = tr.chao || [1, 1, 1], tro = tr.rocha || [1.05, 1, 0.9];
      real.matTerreno.userData.lajes.value = perfil.info.real && !perfil.rede ? 1 : 0; real.matTerreno.userData.tomChao.value.setRGB(tc[0], tc[1], tc[2]); real.matTerreno.userData.tomRocha.value.setRGB(tro[0], tro[1], tro[2]);
    }
    const ex = rl && !tema.real.cidade ? 62 : 42;
    Object.assign(sol.shadow.camera, { left: -ex, right: ex, top: ex, bottom: -ex }); sol.shadow.camera.updateProjectionMatrix();
    corFinal();
    if (pmrem) {
      const cs = new THREE.Scene();
      const copia = rl ? new THREE.Mesh(real.ceu.malha.geometry, real.ceu.mat) : new THREE.Mesh(ceu.malha.geometry, ceu.mat);
      cs.add(copia);
      if (ambiente) ambiente.dispose();
      ambiente = pmrem.fromScene(cs, 0, 1, 10000);
      cena.environment = ambiente.texture;
      cena.environmentIntensity = 0.75;
    }
    // água
    temMar = !!(p.info.marEsquerda || p.info.marDireita || mapa);
    mar.visible = temMar;
    aguaY = ((p.info.nivelAgua || 0) - alt0) * EX;
    mar.position.y = aguaY;
    const ag = tema.agua || [0x2fd0c8, 0x0b4f8a];
    matAgua.uniforms.rasa.value.set(ag[0]); matAgua.uniforms.funda.value.set(ag[1]);
    lagos.children.slice().forEach((m) => { lagos.remove(m); m.geometry.dispose(); });
    // circuito real: a serra e a outra margem, ao longe, saem do relevo do mapa
    if (malhaLonge) { cena.remove(malhaLonge); malhaLonge.geometry.dispose(); malhaLonge.material.dispose(); malhaLonge = null; }
    if (mapa) {
      const trl = usarReal() ? tema.real : null;
      malhaLonge = MAPA.malhaLonge(mapa, p, { leve, alt0, ex: EX, erva: tema.longeErva || tema.erva[1], rocha: tema.rocha, nevoa: trl ? trl.nev[0] : tema.nev[0] });
      cena.add(malhaLonge);
    }
    materiaisAgua.length = 1;
    p.lagosMundo = (p.info.lagos || []).map((l) => {
      const c = pt(l.f * p.volta);
      const x = c.x + Math.cos(c.rumo) * l.lat, z = c.z + Math.sin(c.rumo) * l.lat;
      const nivel = c.y - 26;
      const mt = FX.criarMaterialAgua(leve);
      mt.uniforms.rasa.value.set(l.cor).multiplyScalar(1.5); mt.uniforms.funda.value.set(l.cor).multiplyScalar(0.8); mt.uniforms.raioRaso.value = l.raio;
      mt.uniforms.centro.value.set(x, nivel, z); mt.userData.fixo = true;
      materiaisAgua.push(mt);
      const m = new THREE.Mesh(new THREE.CircleGeometry(l.raio * 1.3, 48), mt);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, nivel, z);
      lagos.add(m);
      return { x, z, raio: l.raio, nivel };
    });
    // água corrente das levadas (anima com as outras águas)
    if (usarReal() && real.matAguaLevada && p.pisos && p.pisos.indexOf('levada') >= 0) materiaisAgua.push(real.matAguaLevada);
    // ribeiras e cascatas do percurso
    aguas = [];
    aguas = AGUA.preparar(p, { pt, base: alturaBase, limite: limiteLateral, semente });
    if (aguas.length) {
      if (!matsAgua) matsAgua = AGUA.materiais(leve, null);
      matsAgua.madeira = usarReal() && real ? real.matMadeiraPonte : null;
      matsAgua.pedra = usarReal() && real && real.modelos.r_muro ? real.modelos.r_muro.partes[0].mat : (matsAgua.pedraSimples || (matsAgua.pedraSimples = new THREE.MeshLambertMaterial({ color: 0x8d877a })));
      materiaisAgua.push(matsAgua.rio);
    }
    materiaisAgua.forEach((m) => { m.uniforms.ceu.value.set(tema.ceu[1]).lerp(new THREE.Color(tema.ceu[0]), 0.35); m.uniforms.corSol.value.set(so.cor); m.uniforms.dirSol.value.copy(dirSol); });
    // mar de nuvens
    marNuvens.visible = fundoNuvens.visible = !!tema.marNuvens;
    if (tema.marNuvens) {
      marNuvens.position.y = (tema.marNuvens - alt0) * EX;
      fundoNuvens.position.y = marNuvens.position.y - 60;
      matMarNuvens.color.set(tema.nuvens.cor).lerp(new THREE.Color(0xffffff), 0.45);
      fundoNuvens.material.color.set(tema.nuvens.cor).lerp(new THREE.Color(tema.ceu[2]), 0.4);
    }
    // partículas
    const pu = particulas.mat.uniforms, tp = tema.part;
    pu.cor.value.set(tp.cor); pu.tamanho.value = tp.tam; pu.queda.value = tp.queda;
    particulas.pontos.geometry.setDrawRange(0, Math.round(particulas.pontos.geometry.attributes.position.count * Math.min(1, tp.n / 1.3)));
    // gráficos novos: com o sol forte, o branco do capacete e dos marcos passava o limiar e ficava com um halo; aí só brilha o que dá luz
    if (bloom) { bloom.strength = usarReal() ? 0.28 : tema.bloom || 0.5; bloom.threshold = usarReal() ? 2.6 : 1.15; }
    criarAneis(); criarNuvens(); criarBaloes();
    limparTrocos();
    bots.forEach((b) => { b.ativo = false; });
    primeiro = true;
  }

  const tamanho = { w: 0, h: 0, pr: 0 };
  function redimensionar() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const pr = prDe(qualidade);
    if (tamanho.w !== w || tamanho.h !== h || tamanho.pr !== pr) {
      tamanho.w = w; tamanho.h = h; tamanho.pr = pr;
      renderer.setPixelRatio(pr);
      renderer.setSize(w, h, false);
      if (composer) { composer.setPixelRatio(pr); composer.setSize(w, h); }
      camara.aspect = w / h;
      particulas.mat.uniforms.escala.value = (h * pr) / 700;
    }
  }

  // desce a qualidade se o aparelho não conseguir ~30 imagens por segundo
  let amostras = 0, lentas = 0, aquecer = 0;
  function medir(dt) {
    if (qualidadeFixa || qualidade === 0) return;
    aquecer += dt;
    if (aquecer < 5) return;
    amostras++; if (dt > 0.036) lentas++;
    if (amostras >= 120) {
      if (lentas > 70) {
        if (qualidade === 2) { qualidade = 1; sol.shadow.mapSize.set(1024, 1024); if (sol.shadow.map) { sol.shadow.map.dispose(); sol.shadow.map = null; } cena.traverse((o) => { if (o.isInstancedMesh) o.castShadow = false; }); }
        else if (usarBloom) { usarBloom = false; }
        else { qualidade = 0; if (cena.fog) cena.fog.far = Math.min(cena.fog.far, 1500); }
        aquecer = 2;
      }
      amostras = 0; lentas = 0;
    }
  }

  const camPos = new THREE.Vector3(), camAlvo = new THREE.Vector3(), alvoPos = new THREE.Vector3(), alvoOlhar = new THREE.Vector3();
  const frenteV = new THREE.Vector3();
  let primeiro = true, tempo = 0, dAnt = 0, vel = 0, modoAnt = '', desvioAnt = 0, latSuave = 0;
  function atualizar(e, dt) {
    if (!perfil) return;
    tempo += dt;
    if (aMostrar) medirFluidez(dt);
    if ((perfil.versao || 0) !== versao) {
      versao = perfil.versao || 0;
      const de = perfil.rede && perfil.mudouEm != null ? Math.max(e.distancia, perfil.mudouEm - 30) : e.distancia;
      trocos.forEach((g, k) => { if (k * TROCO + TROCO > de) { if (g) libertar(g); trocos.delete(k); } });
    }
    prepararComposer();
    redimensionar();
    const d = e.distancia;
    if (primeiro) dAnt = d;
    if (dt > 0) vel += (Math.max(0, Math.min(40, (d - dAnt) / dt)) - vel) * Math.min(1, dt * 3);
    dAnt = d;
    // troços do mundo: constrói um por imagem para não engasgar
    const alcance = cidadeDoTema() ? 1400 : qualidade === 0 ? 1500 : qualidade === 1 || usarReal() ? 2000 : 2500;
    const k0 = Math.max(0, Math.floor((d - 500) / TROCO)), k1 = Math.floor((d + alcance) / TROCO);
    trocos.forEach((g, k) => { if (k < k0 || k > k1) { if (g) libertar(g); trocos.delete(k); } });
    const kAtual = Math.floor(d / TROCO);
    const ordem = [];
    for (let k = k0; k <= k1; k++) ordem.push(k);
    ordem.sort((a, b) => Math.abs(a - kAtual) - Math.abs(b - kAtual));
    let feitos = 0;
    for (const k of ordem) {
      if (!trocos.has(k) && (feitos < 1 || primeiro || Math.abs(k - kAtual) <= 1)) { trocos.set(k, construirTroco(k)); feitos++; }
    }
    trocos.forEach((g, k) => { if (g) { g.userData.perto.visible = Math.abs(k - kAtual) <= 1 || (k === kAtual + 2 && d % TROCO > TROCO * 0.4); g.userData.longe.visible = !g.userData.perto.visible; } });
    // ciclista
    const p = pt(d);
    const frente = pt(d + 1.2), tras = pt(d - 1.2);
    const pitch = Math.atan2(frente.y - tras.y, 2.4);
    // a inclinação nas curvas entra e sai devagar (num mapa real a curvatura muda de repente e o ciclista dava solavancos)
    const latAlvo = (e.fisica && e.fisica.inclinacaoLateral) || 0;
    latSuave = primeiro ? latAlvo : latSuave + (latAlvo - latSuave) * Math.min(1, Math.max(0, dt) * 2.6);
    const lateral = latSuave;
    const lx = Math.cos(p.rumo), lz = Math.sin(p.rumo), fx = Math.sin(p.rumo), fz = -Math.cos(p.rumo);
    // a caminhar vai-se pelo passeio; de bicicleta e a correr, pela estrada
    // no trilho de BTT vai-se pelo meio do caminho
    const latJ = perfil.rede ? Math.min(1.1, C.larguraEm(perfil, d) * 0.4) : modoMundo === 'caminhada' ? 4.45 : tema.trilho ? 0 : 1.6, dl = latJ - 1.6;
    const cx = p.x + lx * latJ, cz = p.z + lz * latJ;
    ciclista.grupo.position.set(cx, p.y + 0.05, cz);
    ciclista.grupo.rotation.set(lateral, Math.PI / 2 - p.rumo, pitch, 'YZX');
    if (modoMundo !== 'bici') {
      if (!corredor) criarCorredor();
      // abaixo de ~7 km/h caminha; acima, corre. A passada acompanha a velocidade do tapete.
      const aCorrer = vel > 1.9;
      faseCorrida += vel * dt * (aCorrer ? 3.2 : 4.6);
      corredor.grupo.position.set(cx, p.y + (modoMundo === 'caminhada' ? 0.14 : 0.03), cz);
      corredor.grupo.rotation.set(0, Math.PI / 2 - p.rumo, 0);
      corredor.animar(vel > 0.15 ? faseCorrida : 0.0001, aCorrer);
    } else {
      ciclista.animar({ angPedal: e.angPedal, angRoda: e.fisica ? e.fisica.angRoda : 0, dePe: e.fisica && e.fisica.dePe, encolhido: e.fisica && e.fisica.encolhido, parado: vel < 0.3, aero: (vel * 3.6 - 30) / 26 }, dt);
      rasto.atualizar(vel, tempo);
    }
    atualizarEquipa(e.equipa, d, dt);
    // câmara
    const modo = CAMARAS[((e.camara || 0) % CAMARAS.length + CAMARAS.length) % CAMARAS.length];
    if (modo !== modoAnt) { ciclista.primeiraPessoa(modo === 'guiador'); primeiro = primeiro || modoAnt !== ''; modoAnt = modo; }
    if (corredor) corredor.grupo.visible = modoMundo !== 'bici' && modo !== 'guiador';
    const tv = e.camaraTv ? 1.25 : 1;
    const NIV = 0.5; // a câmara só acompanha metade da inclinação: assim vê-se a estrada a subir e a descer
    const atras = (dist, alto, ladoC) => { ladoC += dl; const pc = pt(perfil.rede ? d - dist : Math.max(0, d - dist)); alvoPos.set(pc.x + Math.cos(pc.rumo) * ladoC, p.y + (pc.y - p.y) * NIV + alto, pc.z + Math.sin(pc.rumo) * ladoC); };
    const adiante = (dist, alto, ladoC) => { ladoC += dl; const pa = pt(d + dist); alvoOlhar.set(pa.x + Math.cos(pa.rumo) * ladoC, p.y + (pa.y - p.y) * NIV + alto, pa.z + Math.sin(pa.rumo) * ladoC); };
    let suavidade = 4, fov = 56;
    if (modo === 'seguir') { atras(5.4 * tv, 2.15 * tv, 1.45); adiante(12, 1.15, 1.35); }
    else if (modo === 'longe') { atras(9.5 * tv, 3.3 * tv, 1.45); adiante(9, 0.7, 1.4); fov = 52; }
    else if (modo === 'perto') { atras(3.7 * tv, 1.15, 0.5); adiante(16, 1.0, 1.5); fov = 64; }
    else if (modo === 'guiador') {
      if (modoMundo === 'bici') { // olhos do ciclista, a olhar um pouco para baixo para se ver o guiador
        alvoPos.set(cx, p.y + 1.5, cz);
        const pg = pt(d + 14); alvoOlhar.set(pg.x + Math.cos(pg.rumo) * latJ, p.y + (pg.y - p.y) - 1.5, pg.z + Math.sin(pg.rumo) * latJ);
      } else {
        alvoPos.set(cx + fx * 0.32, p.y + 1.56, cz + fz * 0.32);
        const pa = pt(d + 22); alvoOlhar.set(pa.x + Math.cos(pa.rumo) * latJ, pa.y + 1.0, pa.z + Math.sin(pa.rumo) * latJ);
      }
      suavidade = 14; fov = 70;
    } else if (modo === 'lado') { const ld = tema.trilho ? 3.2 : 6.2; alvoPos.set(cx - lx * ld + fx * 2.2, p.y + 1.35, cz - lz * ld + fz * 2.2); alvoOlhar.set(cx + fx * 0.8, p.y + 0.95, cz + fz * 0.8); suavidade = 6; fov = 48; }
    else if (modo === 'drone') { if (tema.trilho) { atras(7, 4.2, 1.6); adiante(10, 0.3, 1.6); } else { atras(19, 12, 0.5); adiante(14, 0.5, 1.5); } fov = 50; } // no bosque o drone voa por baixo das copas
    else { const pa = pt(d + 7.5); alvoPos.set(pa.x + Math.cos(pa.rumo) * (0.4 + dl), pa.y + 1.5, pa.z + Math.sin(pa.rumo) * (0.4 + dl)); alvoOlhar.set(cx, p.y + 1.0, cz); suavidade = 6; fov = 46; }
    const f = primeiro || camPos.distanceToSquared(alvoPos) > 3600 ? 1 : 1 - Math.exp(-dt * suavidade);
    camPos.lerp(alvoPos, f); camAlvo.lerp(alvoOlhar, f);
    primeiro = false;
    atualizarBots(d, dt);
    camara.position.copy(camPos);
    // tremor leve a alta velocidade e campo de visão a abrir: dá a sensação de velocidade
    const vk = Math.max(0, Math.min(1, (vel - 6) / 12));
    camara.position.y += Math.sin(tempo * 31) * 0.012 * vk;
    if (tema.trilho && modoMundo === 'bici') {
      // piso de terra: a imagem treme com as pedras e as raízes, mais quanto mais depressa (e muito mais na vista do guiador)
      const tAlvo = perfil.pisos ? C.PISOS[C.pisoEm(perfil, d) || 'single'].tremor : 1;
      tremorPiso += (tAlvo - tremorPiso) * Math.min(1, dt * 4);
      const vt = Math.min(1, vel / 7) * (modo === 'guiador' ? 2.2 : 1) * tremorPiso;
      camara.position.y += (Math.sin(tempo * 23.1) * 0.6 + Math.sin(tempo * 41.7 + 1) * 0.4) * 0.022 * vt;
      camara.position.x += Math.sin(tempo * 17.3 + 2) * 0.012 * vt; camara.position.z += Math.sin(tempo * 19.9) * 0.012 * vt;
    }
    camara.lookAt(camAlvo);
    const retrato = tamanho.w && tamanho.h ? tamanho.w < tamanho.h : camara.aspect < 1;
    // vista do guiador com o ecrã deitado: a imagem larga apanhava as mangas, que ficam junto aos olhos e apareciam
    // enormes e cortadas; com um campo de visão mais fechado só se veem os antebraços e as mãos, como no ecrã ao alto
    const guiadorDeitado = !retrato && modo === 'guiador' && modoMundo === 'bici';
    const fovAlvo = guiadorDeitado ? 54 + vk * 5 : (retrato ? fov + 16 : fov) + vk * 9;
    // o painel tapa a parte de baixo do ecrã: a imagem sobe metade dessa altura, para o ciclista ficar todo à vista
    const desvio = Math.round(Math.max(0, Math.min(0.45, e.painel || 0)) * 50) / 100;
    // (as medidas têm de ser as do ecrã: setViewOffset usa-as para a proporção da imagem; com 1×1 a imagem ficava esticada ou achatada)
    const chaveDesvio = desvio + '|' + tamanho.w + '|' + tamanho.h;
    if (chaveDesvio !== desvioAnt) {
      desvioAnt = chaveDesvio;
      if (desvio && tamanho.w && tamanho.h) camara.setViewOffset(tamanho.w, tamanho.h, 0, desvio * tamanho.h, tamanho.w, tamanho.h);
      else { camara.clearViewOffset(); if (tamanho.w && tamanho.h) camara.aspect = tamanho.w / tamanho.h; }
      camara.updateProjectionMatrix();
    }
    if (Math.abs(camara.fov - fovAlvo) > 0.05) { camara.fov += (fovAlvo - camara.fov) * Math.min(1, dt * 3 + (tempo < 0.2 ? 1 : 0)); camara.updateProjectionMatrix(); }
    // céu, serras e nuvens seguem a câmara
    const cp = camara.position;
    ceu.malha.position.copy(cp);
    if (real) { real.ceu.malha.position.copy(cp); real.tempo.value = tempo; }
    brilhoSol.position.copy(cp).addScaledVector(dirSol, 7000);
    aneis.position.set(cp.x, Math.min(cp.y * 0.35, cp.y - 20), cp.z);
    aneis.children.forEach((m) => { m.rotation.y = (cp.x * 0.6 + cp.z) * m.userData.paralaxe; });
    nuvens.position.set(cp.x, cp.y * 0.3, cp.z);
    nuvens.children.forEach((m) => { m.position.x += m.userData.v * dt; if (m.position.x > 6200) m.position.x = -6200; });
    baloes.children.forEach((m) => { const o = m.userData.o; m.position.set(cp.x + o[0] + Math.sin(tempo * 0.02 + o[3]) * 300, o[1] + Math.sin(tempo * 0.1 + o[3]) * 14 + cp.y * 0.5, cp.z + o[2] * Math.cos(o[3]) + Math.cos(tempo * 0.015 + o[3]) * 200); });
    mar.position.x = cp.x; mar.position.z = cp.z;
    // nevoeiro: mais cerrado ao atravessar o mar de nuvens
    let nevLonge = Math.min(tema.nev[2], qualidade === 0 ? 1500 : 4200), nevPerto = tema.nev[1];
    if (usarReal()) { nevPerto = tema.real.nev[1]; nevLonge = Math.min(tema.real.nev[2], qualidade === 0 ? 1500 : 4200); }
    if (tema.marNuvens) {
      marNuvens.position.x = fundoNuvens.position.x = cp.x; marNuvens.position.z = fundoNuvens.position.z = cp.z;
      matMarNuvens.map.offset.set(cp.x / 1000 + tempo * 0.0015, -cp.z / 650);
      const dn = Math.abs(cp.y - marNuvens.position.y), dentro = 1 - suave(15, 140, dn);
      nevLonge = nevLonge + (130 - nevLonge) * dentro; nevPerto = nevPerto + (8 - nevPerto) * dentro;
      matMarNuvens.opacity = 0.96 * suave(10, 90, dn);
      const abaixo = cp.y < marNuvens.position.y;
      fundoNuvens.visible = !abaixo; marNuvens.material.side = abaixo ? THREE.BackSide : THREE.FrontSide;
      ceu.mat.uniforms.forca.value = abaixo ? 0.25 + 0.75 * dentro : 1;
    }
    cena.fog.near = nevPerto; cena.fog.far = nevLonge;
    if (matsAgua) { matsAgua.queda.uniforms.tempo.value = tempo; matsAgua.queda.uniforms.nevCor.value.copy(cena.fog.color); matsAgua.queda.uniforms.nevLonge.value = nevLonge * 2.6; }
    materiaisAgua.forEach((m) => {
      m.uniforms.tempo.value = tempo; m.uniforms.nevCor.value.copy(cena.fog.color); m.uniforms.nevPerto.value = nevPerto; m.uniforms.nevLonge.value = nevLonge * 2.6;
      if (!m.userData.fixo) m.uniforms.centro.value.set(cx, 0, cz);
    });
    animados.forEach((a) => { a.userData.rotor.rotation.z += a.userData.vel * dt; });
    // partículas e riscos de velocidade
    particulas.mat.uniforms.tempo.value = tempo;
    if (riscos) {
      riscos.linhas.visible = vel > 5;
      riscos.mat.uniforms.frente.value.copy(frenteV.set(fx, Math.sin(pitch), fz));
      riscos.mat.uniforms.comprimento.value = -Math.min(5, vel * 0.16);
      riscos.mat.uniforms.forca.value = Math.max(0, Math.min(0.6, (vel - 5) / 11));
    }
    sol.position.set(cx, p.y, cz).addScaledVector(dirSol, 150);
    sol.target.position.set(cx, p.y, cz);
    if (!aMostrar) {
      if (aCarregar()) return;
      aMostrar = true; canvas.style.transition = 'opacity 0.5s ease-out'; canvas.style.opacity = '1';
    }
    if (composer && usarBloom) composer.render(dt); else renderer.render(cena, camara);
    medir(dt);
  }

  return {
    definirCircuito, definirCiclista, definirModo, atualizar, redimensionar, renderer, cena, somAgua: (x, z) => (aguas.length ? AGUA.somPerto(aguas, x, z) : null), aguas: () => aguas, gente: () => [ciclista.grupo].concat(corredor ? [corredor.grupo] : [], bots.map((b) => b.m.grupo), equipa.map((m) => m.m.grupo)), camaras: CAMARAS, nomesCamaras: NOMES_CAMARAS,
    estado: () => ({ qualidade, bloom: !!(composer && usarBloom), trocos: trocos.size, desenhos: renderer.info.render.calls, triangulos: renderer.info.render.triangles }),
  };
}

P.Mundo3D = { criarMundo, pronto: ppPronto, camaras: CAMARAS, nomesCamaras: NOMES_CAMARAS };
window.dispatchEvent(new Event('pedalada-3d'));
