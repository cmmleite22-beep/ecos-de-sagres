// Testes da app Pedalada: protocolo FTMS (sem browser) e uma volta completa com a bicicleta simulada.
// Uso: node tests/pedalada-e2e.mjs [pasta-capturas]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { writeFileSync } from 'node:fs';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const capturas = process.argv[2];

// ---------- 1. protocolo ----------
const ctx = { globalThis: {} };
ctx.globalThis = ctx;
vm.createContext(ctx);
for (const f of ['ftms.js', 'circuito-viana.js', 'circuito-fragoso.js', 'circuitos.js']) vm.runInContext(await readFile(join(raiz, 'pedalada', f), 'utf8'), ctx);
const { FTMS, Circuitos } = ctx.Pedalada;
const h = FTMS.bytesParaHex;
// pacote real típico: flags 0x0244 = velocidade + cadência + potência + pulsação? (aqui: vel, cad, pot)
let d = FTMS.lerDadosBicicleta(FTMS.hexParaBytes('4400' + 'b80b' + 'a000' + '9600'));
assert.equal(d.velocidade, 30); assert.equal(d.cadencia, 80); assert.equal(d.potencia, 150);
d = FTMS.lerDadosBicicleta(FTMS.montarDadosBicicleta({ velocidade: 25.5, cadencia: 90, distancia: 1234, resistencia: 8, potencia: 200, pulsacao: 130 }));
assert.deepEqual([d.velocidade, d.cadencia, d.distancia, d.resistencia, d.potencia, d.pulsacao], [25.5, 90, 1234, 8, 200, 130]);
assert.equal(h(FTMS.cmd.simulacao(5)), '110000f401283' + '3');
assert.equal(h(FTMS.cmd.simulacao(-2.5)), '11000006ff2833');
assert.equal(h(FTMS.cmd.resistencia(120)), '0478');
assert.equal(h(FTMS.cmd.resistencia(300)), '042c01');
const f = FTMS.lerFuncionalidades(FTMS.hexParaBytes('82400000' + '04200000'));
assert.ok(f.cadencia && f.potenciaLida && f.alvoResistencia && f.simulacao);
assert.deepEqual(JSON.parse(JSON.stringify(FTMS.lerGamaResistencia(FTMS.hexParaBytes('0a0040010a00')))), { min: 10, max: 320, passo: 10 });
assert.equal(FTMS.resistenciaDaFracao({ min: 10, max: 320, passo: 10 }, 0.5), 170);
assert.ok(FTMS.lerResposta(FTMS.hexParaBytes('801101')).ok);
// física: 200 W no plano ≈ 33 km/h; a 8 % bem mais devagar; a descer sem pedalar anda
const v0 = Circuitos.velocidadeDaPotencia(200, 0, 85) * 3.6, v8 = Circuitos.velocidadeDaPotencia(200, 8, 85) * 3.6;
assert.ok(v0 > 30 && v0 < 38, 'plano ' + v0); assert.ok(v8 > 9 && v8 < 14, 'subida ' + v8);
assert.ok(Circuitos.velocidadeDaPotencia(0, -6, 85) * 3.6 > 30);
assert.equal(Circuitos.lista.length, 19);
for (const c of Circuitos.lista) {
  if (c.id === 'fragoso') continue; // (mapa livre, sem volta: testado mais abaixo)
  const p = Circuitos.construir(c);
  const t = Circuitos.trajeto(p), n = t.x.length - 1;
  assert.ok(p.distancia >= 10000 && p.distancia <= 60000, c.id + ' entre 10 e 60 km');
  assert.ok(Math.abs(p.altitudes[p.altitudes.length - 1] - p.altitudes[0]) < 0.5 && Math.hypot(t.x[n] - t.x[0], t.z[n] - t.z[0]) < 1, c.id + ' é circular');
  console.log(`  ${c.nome}: ${(p.distancia / 1000).toFixed(1)} km (${p.voltas} × ${(p.volta / 1000).toFixed(1)}), +${Math.round(p.subida)} m, máx ${p.inclinacaoMax.toFixed(1)} %, ${Math.round(p.altMin)}–${Math.round(p.altMax)} m`);
}
// mapa livre (Fragoso e Alvarães): rede de caminhos do mapa em que se escolhe a direção em cada cruzamento (tools/pedalada-fragoso)
{
  const c = Circuitos.lista.find((x) => x.id === 'fragoso'), R = Circuitos.dadosReais(c), p = Circuitos.construir(c);
  // retoques à mão (tools/pedalada-fragoso/retoques.py): a Rua de Neiva é de paralelo, tem muros, vinha e a capela ao fundo
  const neiva = p.rede.arestas.filter((e) => e.nome === 'Rua de Neiva' && e.x[0] > -2000);
  assert.ok(neiva.length >= 3 && neiva.every((e) => e.piso === 'P'), 'Rua de Neiva em paralelo');
  assert.ok(R.bermas.length >= 15 && 'gGbcohvmt'.split('').filter((t) => R.bermas.some((b) => b[0] === t)).length >= 7, 'beira da Rua de Neiva');
  assert.ok(R.marcos.capelaNeiva && R.marcos.capelaNeiva.length === 4, 'capela da Rua de Neiva');
  assert.ok(R && R.rede && R.creditos.includes('OpenStreetMap') && c.livre && c.btt, 'mapa livre com créditos');
  assert.ok(p.rede.arestas.length > 1000 && p.rede.nos.length > 800, 'a rede tem todos os caminhos das duas freguesias');
  // parte-se da igreja e escolhe-se logo a direção; escolher outra saída muda a linha
  let q = Circuitos.proximaEscolha(p, 0);
  assert.ok(q.passo === 0 && q.falta === 0 && q.opcoes.length >= 2 && q.opcoes.every((o) => o.nome), 'direções à partida: ' + JSON.stringify(q));
  const a = Circuitos.pontoEm(p, 60);
  assert.ok(Math.hypot(a.x, a.z) < 110, 'começa junto à igreja');
  assert.ok(Circuitos.escolherRede(p, 0, 0, 1) && !Circuitos.escolherRede(p, 0, 0, 1), 'escolher a mesma saída não muda nada');
  const b = Circuitos.pontoEm(p, 60);
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 30, 'outra direção, outro caminho');
  // 25 km a escolher saídas ao acaso: a linha é contínua, as rampas são possíveis e passa-se por todos os pisos
  let s = 0, r = 7, n = 0; const pisos = new Set(), rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  while (s < 25000) {
    q = Circuitos.proximaEscolha(p, s);
    if (!q) { s += 300; continue; }
    const i = Math.floor(rnd() * q.opcoes.length);
    if (q.falta >= 6 && i !== q.escolhida) { assert.ok(Circuitos.escolherRede(p, s, q.passo, i)); n++; }
    assert.ok(!Circuitos.escolherRede(p, q.s - 3, q.passo, (q.escolhida + 1) % q.opcoes.length) || q.passo === 0, 'em cima do cruzamento já não se muda');
    s = q.s + 4;
  }
  let salto = 0, ant = Circuitos.pontoEm(p, 0);
  for (let m = 1; m <= 25000; m += 1) { const o = Circuitos.pontoEm(p, m); salto = Math.max(salto, Math.hypot(o.x - ant.x, o.z - ant.z)); ant = o; if (m % 10 === 0) pisos.add(Circuitos.pisoEm(p, m)); assert.ok(Math.abs(Circuitos.inclinacaoEm(p, m)) <= 22); }
  assert.ok(salto < 2.6, 'linha sem saltos: ' + salto);
  assert.ok(pisos.has('asfalto') && pisos.size >= 3 && [...pisos].every((x) => ['asfalto', 'paralelo', 'estradao', 'single'].includes(x)), 'pisos: ' + [...pisos]);
  assert.ok(Circuitos.larguraEm(p, 10) > 2 && Circuitos.ondeRede(p, 10).nome, 'largura e nome da rua');
  // a TV reconstrói a mesma linha a partir das escolhas do telemóvel
  const p2 = Circuitos.construir(Object.assign({}, c));
  assert.ok(Circuitos.aplicarEscolhas(p2, Circuitos.escolhasRede(p)) && !Circuitos.aplicarEscolhas(p2, Circuitos.escolhasRede(p)));
  for (const m of [50, 3000, 12000, 24000]) { const u = Circuitos.pontoEm(p, m), v = Circuitos.pontoEm(p2, m); assert.ok(Math.hypot(u.x - v.x, u.z - v.z) < 0.01, 'TV igual ao telemóvel em ' + m); }
  // sem escolher nada segue-se a direito, sem ficar às voltas numa rotunda ou num quarteirão
  const p3 = Circuitos.construir(Object.assign({}, c)); Circuitos.garantirRede(p3, 30000);
  const vistos = new Set(p3.plano.passos.filter((x) => x.s0 < 30000).map((x) => x.e.i));
  assert.ok(vistos.size > 100, 'por omissão passa por ' + vistos.size + ' troços em 30 km');
  console.log(`  ${c.nome}: ${p.rede.arestas.length} troços, ${n} escolhas em 25 km, salto máx ${salto.toFixed(2)} m`);
}
// circuito real (Viana do Castelo): traçado, altitudes, zonas e monumentos vêm do mapa (tools/pedalada-viana)
{
  const c = Circuitos.lista.find((x) => x.id === 'viana'), R = Circuitos.dadosReais(c), p = Circuitos.construir(c), t = Circuitos.trajeto(p);
  assert.ok(R && R.creditos.includes('OpenStreetMap'), 'créditos do mapa');
  assert.equal(p.voltas, 1); assert.ok(Math.abs(p.volta - R.volta) < 10 && p.volta > 23000 && p.volta < 24000, 'volta de 23,5 km');
  assert.ok(p.subida > 240 && p.subida < 340 && p.inclinacaoMax < 16, 'subida real a Santa Luzia: ' + p.subida);
  assert.equal(R.zonas.length, Math.ceil(R.volta / 100)); assert.equal(R.piso.length, R.zonas.length);
  assert.equal(Circuitos.zonaEm(p, 700), 'c', 'a Praça da República é cidade');
  assert.equal(Circuitos.zonaEm(p, 17000), 'f', 'a subida é pelo pinhal');
  // a estrada passa ao lado dos monumentos: Praça da República no princípio, basílica no alto
  const dist = (s, m) => { const q = Circuitos.pontoEm(p, s); return Math.hypot(q.x - R.marcos[m][0], q.z - R.marcos[m][1]); };
  assert.ok(dist(R.marcos.chafariz[2], 'chafariz') < 15 && dist(R.marcos.basilica[2], 'basilica') < 60);
  assert.ok(Circuitos.altitudeEm(p, R.marcos.basilica[2]) > 150, 'a basílica fica no alto do monte');
  assert.ok(Circuitos.marcoPerto(p, R.marcos.basilica[2], 'basilica', 420) > 0.8 && Circuitos.marcoPerto(p, 5000, 'basilica', 420) === 0, 'o sino só se ouve perto');
  let rMin = 1e9; // sem cotovelos: o raio das curvas nunca é menor do que 5 m
  for (let i = 2; i < t.x.length - 2; i++) { const a = Math.atan2(t.z[i] - t.z[i - 2], t.x[i] - t.x[i - 2]), b = Math.atan2(t.z[i + 2] - t.z[i], t.x[i + 2] - t.x[i]); let da = Math.abs(b - a); if (da > Math.PI) da = 2 * Math.PI - da; if (da > 1e-4) rMin = Math.min(rMin, 2 * t.passo / da); }
  assert.ok(rMin > 5, 'raio mínimo ' + rMin.toFixed(1));
}
// passadeira: velocidade, distância e inclinação; o comando de inclinação vai em décimas de %
d = FTMS.lerDadosPassadeira(FTMS.montarDadosPassadeira({ velocidade: 9.5, distancia: 1234, inclinacaoMaquina: 2.5, pulsacao: 141 }));
assert.deepEqual(JSON.parse(JSON.stringify(d)), { velocidade: 9.5, distancia: 1234, inclinacaoMaquina: 2.5, pulsacao: 141 });
assert.equal(FTMS.lerDadosPassadeira(FTMS.hexParaBytes('0000' + 'e803')).velocidade, 10);
assert.equal(h(FTMS.cmd.inclinacaoAlvo(3.5)), '032300');
assert.deepEqual(JSON.parse(JSON.stringify(FTMS.lerGamaInclinacao(FTMS.hexParaBytes('000078000500')))), { min: 0, max: 12, passo: 0.5 });
console.log('✓ protocolo FTMS e física');

// ---------- 2. app no browser ----------
const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const srv = createServer(async (req, res) => {
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const ficheiro = p.startsWith('/vendor/addons/') ? join(raiz, '..', 'node_modules', 'three', 'examples', 'jsm', p.slice(15))
      : p.startsWith('/vendor/') ? join(raiz, '..', 'node_modules', 'three', 'build', p.slice(8))
      : join(raiz, p.endsWith('/') ? p + 'index.html' : p);
    const dados = await readFile(ficheiro);
    res.writeHead(200, { 'content-type': tipos[extname(ficheiro)] || 'application/octet-stream' });
    res.end(dados);
  } catch { res.writeHead(404); res.end(); }
}).listen(0);
const url = `http://127.0.0.1:${srv.address().port}/pedalada/`;
const browser = await chromium.launch();
const erros = [];
const textosVistos = new Set();
async function pagina(opcoes, query = '') {
  const pg = await browser.newPage({ locale: 'pt-PT', ...opcoes }); // os testes leem os textos em português
  pg.on('pageerror', (e) => erros.push(e.message + ' ' + String(e.stack).split('\n').slice(1, 4).join(' | ')));
  // falhas de rede para fora (ex.: SDK do Cast em gstatic) não contam; um 404 local continua a contar
  pg.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource: net::ERR_/.test(m.text())) erros.push(m.text()); });
  if (process.env.COLETAR) { // junta todos os textos que aparecem no ecrã (serve para manter as traduções em dia)
    await pg.exposeFunction('__coletar', (l) => l.forEach((s) => textosVistos.add(s)));
    await pg.addInitScript(() => {
      const vistos = new Set();
      const ver = () => {
        const novos = [];
        const junta = (s) => { s = (s || '').replace(/\s+/g, ' ').trim(); if (s && /[A-Za-zÀ-ú]{2}/.test(s) && !vistos.has(s)) { vistos.add(s); novos.push(s); } };
        const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let n = w.nextNode(); n; n = w.nextNode()) if (!/^(SCRIPT|STYLE)$/.test(n.parentNode.nodeName)) junta(n.nodeValue);
        document.querySelectorAll('[title],[placeholder],[aria-label]').forEach((el) => { junta(el.title); junta(el.placeholder); junta(el.getAttribute('aria-label')); });
        if (novos.length) window.__coletar(novos);
      };
      document.addEventListener('DOMContentLoaded', () => { ver(); setInterval(ver, 150); });
    });
  }
  await pg.goto(url + query);
  return pg;
}

// 2a. 3 voltas às Rampas curtas com simulação de inclinação, telemóvel ao alto; depois da meta continua
let pg = await pagina({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2 }, '?rapido=30' + (capturas ? '' : '&leve=1')); // sem placa gráfica o 3D completo é lento demais para os tempos do teste
if (capturas) await pg.screenshot({ path: join(capturas, 'telemovel-inicio.png'), fullPage: true });
const nCircuitos = await pg.$$eval('.circuito', (l) => l.length);
assert.equal(nCircuitos, 15, '13 circuitos de estrada + surpresa + livre');
// separador BTT: só os 5 circuitos de BTT; e volta à estrada
await pg.click('#tipo-circuitos [data-tipo="btt"]');
assert.equal(await pg.$$eval('.circuito', (l) => l.length), 6, '5 circuitos de BTT + o mapa livre de Fragoso');
assert.ok(await pg.$('.circuito[data-id="geres"]'));
await pg.click('#tipo-circuitos [data-tipo="estrada"]');
assert.equal(await pg.$$eval('.circuito', (l) => l.length), 15);
await pg.click('#bt-demo');
await pg.waitForFunction(() => window.Pedalada.estado.bicicleta && window.Pedalada.estado.bicicleta.modo === 'simulacao');
await pg.click('.circuito[data-id="intervalos"]');
await pg.waitForFunction(() => window.Pedalada.estado.volta.inclinacao > 6, null, { timeout: 60000 });
// os comandos de simulação são espaçados: espera que a bicicleta apanhe a subida (perfis novos sobem de 4 para 7 % de seguida)
// (a leitura é feita no mesmo instante em que a condição se verifica: numa máquina lenta a rampa acabava entre a espera e a leitura;
// se uma rampa acabar antes de a bicicleta a apanhar, serve a seguinte — o circuito tem quatro)
const amostra = () => { const P = window.Pedalada, v = P.estado.volta; return { inc: v.inclinacao, simInc: P.estado.demo.inclinacao, registo: P.estado.demo.registo.slice(), vel: v.velocidade * 3.6 }; };
let r = await pg.waitForFunction(() => { const P = window.Pedalada, v = P.estado.volta; return v.inclinacao > 6 && Math.abs(P.estado.demo.inclinacao - v.inclinacao * 0.5) < 0.6 && { inc: v.inclinacao, simInc: P.estado.demo.inclinacao, registo: P.estado.demo.registo.slice(), vel: v.velocidade * 3.6 }; }, null, { timeout: 120000 })
  .then((h) => h.jsonValue()).catch(() => pg.evaluate(amostra));
console.log(`  a ${r.inc.toFixed(1)} %: bicicleta recebeu ${r.simInc} %, velocidade ${r.vel.toFixed(1)} km/h, ${r.registo.length} comandos`);
assert.equal(r.registo[0], '00'); assert.equal(r.registo[1], '07');
assert.ok(r.registo.some((x) => x.startsWith('11')), 'enviou simulação');
assert.ok(Math.abs(r.simInc - r.inc * 0.5) < 0.8, 'a resistência acompanha a subida (dificuldade 50 %)');
if (capturas) await pg.screenshot({ path: join(capturas, 'telemovel-subida.png') });
// espera que a descida chegue à bicicleta (os comandos são espaçados e o 3D sem placa gráfica é lento)
// (lê no mesmo instante em que a condição se verifica: numa máquina lenta a descida acabava entre a espera e a leitura)
r = await pg.waitForFunction(() => { const P = window.Pedalada; return P.estado.volta.inclinacao < -1.8 && P.estado.demo.inclinacao < 0 && { inc: P.estado.volta.inclinacao, simInc: P.estado.demo.inclinacao }; }, null, { timeout: 90000 }).then((h) => h.jsonValue());
console.log(`  a descer ${r.inc.toFixed(1)} %: bicicleta recebeu ${r.simInc} %`);
assert.ok(r.simInc < 0 && r.simInc > r.inc, 'a descer a resistência baixa (mas menos do que a estrada)');
await pg.waitForFunction(() => window.Pedalada.estado.volta.completo, null, { timeout: 240000 });
await pg.waitForFunction(() => window.Pedalada.estado.volta.distancia > 12300, null, { timeout: 60000 });
const local = await pg.textContent('#p-local');
console.log('  depois da meta:', local);
assert.match(local, /Volta 4 \(extra\)/);
await pg.click('#bt-terminar');
await pg.click('#bt-terminar-sim');
await pg.waitForSelector('#ecra-fim.ativo');
assert.equal(await pg.textContent('#f-titulo'), 'Circuito terminado!');
const resumo = await pg.textContent('.resumo');
console.log('  fim:', resumo.replace(/\s+/g, ' ').trim());
if (capturas) await pg.screenshot({ path: join(capturas, 'telemovel-fim.png') });
await pg.click('#bt-voltar');
assert.ok(await pg.isVisible('#historico'));
console.log('✓ 3 voltas com simulação de inclinação e volta extra');

// 2b. bicicleta só com nível de resistência (sem simulação), telemóvel deitado, Covilhã à Torre
await pg.close(); // as páginas antigas continuam a desenhar e roubam tempo às novas
pg = await pagina({ viewport: { width: 915, height: 412 }, deviceScaleFactor: 2 }, '?rapido=20&demo=nivel&leve=1');
await pg.click('#bt-demo');
await pg.waitForFunction(() => window.Pedalada.estado.bicicleta && window.Pedalada.estado.bicicleta.modo === 'resistencia');
await pg.click('.circuito[data-id="torre"]');
await pg.waitForFunction(() => window.Pedalada.estado.volta.inclinacao > 6.5, null, { timeout: 90000 });
await pg.waitForTimeout(1000);
r = await pg.evaluate(() => ({ inc: window.Pedalada.estado.volta.inclinacao, nivel: window.Pedalada.estado.demo.nivel, registo: window.Pedalada.estado.demo.registo }));
console.log(`  a ${r.inc.toFixed(1)} %: nível de resistência ${r.nivel / 10} de 32`);
assert.ok(r.registo.some((x) => x.startsWith('04')), 'enviou nível de resistência');
// o nível sobe por passos (os comandos são espaçados): dá-se-lhe tempo para chegar lá a meio da subida
await pg.waitForFunction(() => window.Pedalada.estado.demo.nivel > 120, null, { timeout: 30000 }).catch(() => {});
assert.ok(await pg.evaluate(() => window.Pedalada.estado.demo.nivel) > 120, 'subida = resistência alta');
if (capturas) await pg.screenshot({ path: join(capturas, 'deitado-torre.png') });
console.log('✓ modo nível de resistência');

// 2c. treino livre: os botões + e − mudam a resistência
await pg.close(); // as páginas antigas continuam a desenhar e roubam tempo às novas
pg = await pagina({ viewport: { width: 412, height: 915 } }, '?rapido=5&leve=1'); // o 3D completo sem placa gráfica é lento de mais no CI
await pg.click('#bt-demo');
await pg.waitForFunction(() => window.Pedalada.estado.bicicleta && window.Pedalada.estado.bicicleta.modo === 'simulacao');
await pg.click('.circuito[data-id="livre"]');
for (let i = 0; i < 8; i++) await pg.click('#bt-mais');
await pg.waitForFunction(() => window.Pedalada.estado.demo.inclinacao >= 3.9, null, { timeout: 60000 });
await pg.click('#bt-terminar');
await pg.click('#bt-terminar-sim');
await pg.waitForSelector('#ecra-fim.ativo');
console.log('✓ treino livre');

// 2d. app Android: o botão TV abre uma lista na página (sem janelas nativas) e liga à TV escolhida
pg = await browser.newPage({ locale: 'pt-PT', viewport: { width: 412, height: 915 } });
pg.on('pageerror', (e) => erros.push(e.message + ' ' + String(e.stack).split('\n').slice(1, 4).join(' | ')));
await pg.addInitScript(() => {
  const chamadas = (window.__chamadas = []);
  window.BikeNative = {
    castDisponivel: () => true,
    procurarTvs: () => { chamadas.push('procurar'); setTimeout(() => window.Pedalada.nativo(JSON.stringify({ t: 'tvs', lista: [{ id: 'r1', nome: 'TV da sala' }] })), 50); },
    pararProcuraTvs: () => chamadas.push('parar'),
    escolherTvId: (id) => { chamadas.push('escolher:' + id); setTimeout(() => window.Pedalada.nativo(JSON.stringify({ t: 'tv', estado: 'ligada', nome: 'TV da sala' })), 50); },
    desligarTv: () => chamadas.push('desligar'),
    enviarTv: () => {},
    ultimoErro: () => 'java.lang.IllegalStateException: teste\n\tat x',
  };
});
await pg.goto(url);
await pg.waitForFunction(() => /fechou da última vez/.test(document.getElementById('mensagem').textContent));
await pg.click('#bt-tv');
await pg.waitForSelector('#lista-tvs button');
assert.equal(await pg.textContent('#lista-tvs b'), 'TV da sala');
await pg.click('#lista-tvs button');
await pg.waitForFunction(() => /A mostrar na TV da sala/.test(document.getElementById('mensagem').textContent));
assert.ok(await pg.isHidden('#janela-tv'));
await pg.click('#bt-tv');
assert.deepEqual(await pg.evaluate(() => window.__chamadas), ['procurar', 'escolher:r1', 'desligar']);
console.log('✓ escolher TV na app Android');

// 2e. perfis: cada ciclista tem o seu histórico e o seu peso
await pg.close(); // as páginas antigas continuam a desenhar e roubam tempo às novas
pg = await pagina({ viewport: { width: 412, height: 915 } });
await pg.evaluate(() => localStorage.setItem('pedalada.historico', JSON.stringify([{ nome: 'Costa Vicentina', id: 'vicentina', data: 1, distancia: 25000, tempo: 3120, subida: 283, kcal: 610, pot: 172, voltas: [], melhores: { 300: 236, 1200: 201 } }])));
await pg.reload();
assert.equal(await pg.locator('#lista-historico li').count(), 1);
assert.equal(await pg.textContent('#pp-ftp'), '191');
await pg.click('.perfil.novo');
await pg.fill('#perfil-nome', 'Ana');
await pg.click('#bt-perfil-guardar');
assert.equal(await pg.textContent('.perfil.ativo span'), 'Ana');
assert.ok(await pg.isHidden('#historico'), 'o perfil novo começa sem histórico');
assert.ok(await pg.isHidden('#cic-tipo'), 'as definições do perfil ficam num submenu');
await pg.click('#bt-perfil-definicoes');
assert.equal(await pg.textContent('#definicoes-titulo'), 'Definições de Ana');
await pg.fill('#peso', '58');
await pg.click('#cic-tipo [data-tipo="mulher"]');
await pg.click('#bt-definicoes-fechar');
await pg.click('.perfil:not(.ativo):not(.novo)');
assert.equal(await pg.locator('#lista-historico li').count(), 1);
assert.equal(await pg.inputValue('#peso'), '75');
await pg.reload();
assert.equal(await pg.textContent('.perfil.ativo span'), 'Eu');
await pg.click('.perfil:not(.ativo):not(.novo)');
assert.equal(await pg.inputValue('#peso'), '58');
await pg.click('#bt-perfil-definicoes');
assert.ok(await pg.locator('#cic-tipo [data-tipo="mulher"].ativo').count(), 'o ciclista fica guardado no perfil');
await pg.click('#bt-perfil-apagar'); await pg.click('#bt-perfil-apagar');
assert.equal(await pg.locator('.perfil:not(.novo)').count(), 1);
assert.equal(await pg.locator('#lista-historico li').count(), 1);
console.log('✓ perfis de ciclista');

// 2f. corrida na passadeira: 2 km, a app lê a velocidade e só mexe na inclinação (nunca no tapete)
await pg.close(); // as páginas antigas continuam a desenhar e roubam tempo às novas
pg = await pagina({ viewport: { width: 915, height: 412 } }, '?rapido=20&leve=1');
await pg.click('#atividade [data-atividade="corrida"]');
assert.equal(await pg.textContent('#bt-ligar'), 'Ligar passadeira');
await pg.click('#meta-corrida button >> text=2 km');
await pg.click('#bt-demo');
await pg.waitForFunction(() => window.Pedalada.estado.bicicleta && window.Pedalada.estado.bicicleta.modo === 'inclinacao');
await pg.evaluate(() => window.Pedalada.comecar('intervalos'));
await pg.waitForFunction(() => window.Pedalada.estado.volta && window.Pedalada.estado.volta.velocidade > 2, null, { timeout: 60000 });
// (o painel só se atualiza na imagem seguinte: espera pelo ritmo em vez de o ler logo)
await pg.waitForFunction(() => /^\d+:\d\d$/.test(document.querySelector('#m-pot').textContent), null, { timeout: 15000 }).catch(() => {});
assert.match(await pg.textContent('#m-pot'), /^\d+:\d\d$/, 'mostra o ritmo em min/km');
await pg.waitForFunction(() => window.Pedalada.estado.volta.completo, null, { timeout: 120000 });
const reg = await pg.evaluate(() => window.Pedalada.estado.demo.registo);
assert.ok(reg.some((x) => x.startsWith('03')), 'mudou a inclinação da passadeira');
assert.ok(reg.every((x) => /^(00|03)/.test(x)), 'só pede controlo e inclinação: ' + reg.join(' '));
assert.ok(await pg.evaluate(() => window.Pedalada.mundo ? !!window.Pedalada.mundo.definirModo : true));
await pg.click('#bt-terminar');
await pg.click('#bt-terminar-sim');
assert.equal(await pg.textContent('#f-titulo'), 'Corrida terminada!');
assert.match(await pg.textContent('#f-pot'), /min\/km/);
assert.match(await pg.textContent('#f-voltas'), /min\/km/);
console.log('  fim: ' + (await pg.textContent('.resumo')).replace(/\s+/g, ' '));
await pg.click('#bt-voltar');
assert.match(await pg.textContent('#lista-historico li b'), /🏃/);
assert.ok(await pg.isHidden('#perfil-potencia'), 'a corrida não entra no perfil de potência');
// passadeira que não envia a velocidade: escolhe-se no ecrã
await pg.close(); // as páginas antigas continuam a desenhar e roubam tempo às novas
pg = await pagina({ viewport: { width: 915, height: 412 } }, '?rapido=5&leve=1&atividade=corrida');
await pg.evaluate(() => window.Pedalada.ligarDemo({ passadeira: true, velocidade: 0 }).then(() => { window.Pedalada.estado.demo.aoDados = function () {}; window.Pedalada.estado.bicicleta.dados = {}; window.Pedalada.comecar('marginal'); }));
await pg.waitForSelector('#controlo-vel:not(.oculto)', { timeout: 60000 });
await pg.click('#bt-vel-mais');
assert.equal(await pg.textContent('#vel-manual'), '8,5');
await pg.waitForFunction(() => window.Pedalada.estado.volta.distancia > 20, null, { timeout: 60000 });
// caminhada: mesma passadeira, distâncias mais curtas, a pé pelo passeio
await pg.close(); // as páginas antigas continuam a desenhar e roubam tempo às novas
pg = await pagina({ viewport: { width: 412, height: 915 } }, '?rapido=20&leve=1&esconder=1&real=0'); // sem placa gráfica os gráficos novos atrasam os toques: este teste é só dos botões
await pg.click('#atividade [data-atividade="caminhada"]');
assert.equal(await pg.textContent('#titulo-perfis'), 'Quem vai caminhar?');
await pg.click('#meta-corrida button >> text=1 km');
await pg.evaluate(() => window.Pedalada.comecar('marginal'));
await pg.waitForFunction(() => window.Pedalada.estado.volta && window.Pedalada.estado.volta.completo, null, { timeout: 120000 });
r = await pg.evaluate(() => ({ v: window.Pedalada.estado.volta.velocidade * 3.6, cam: window.Pedalada.estado.volta.caminhada }));
assert.ok(r.cam && r.v > 3.5 && r.v < 6.5, 'caminha a cerca de 5 km/h: ' + r.v);
// a equipa acompanha a caminhada (colegas no passeio, à frente de quem joga)
await pg.evaluate(() => document.getElementById('bt-equipa').click());
// chegam por trás e põem-se uns metros à frente
assert.ok(await pg.evaluate(() => window.Pedalada.estado.equipa.s < window.Pedalada.estado.volta.distancia), 'a equipa começa atrás');
await pg.waitForFunction(() => { const P = window.Pedalada, e = P.estado.equipa; return e && !e.chegada; }, null, { timeout: 90000 });
r = await pg.evaluate(() => { const P = window.Pedalada, e = P.estado.equipa; return e && { gap: e.s - P.estado.volta.distancia, v: e.v * 3.6, txt: document.getElementById('txt-equipa').textContent }; });
console.log('  equipa:', JSON.stringify(r));
assert.ok(r && r.gap > -5 && r.gap < 30 && r.v > 2, 'a equipa vai perto e a andar');
await pg.evaluate(() => document.getElementById('bt-equipa').click());
// dispensada, fica para trás até desaparecer
assert.ok(await pg.evaluate(() => window.Pedalada.estado.equipa.saida));
assert.equal(await pg.textContent('#txt-equipa'), 'Chamar a equipa');
// os botões do lado escondem-se ao fim de 5 s e voltam ao tocar no ecrã
await pg.waitForSelector('.barra-acoes.escondida', { state: 'attached', timeout: 15000 });
// o toque que os faz voltar cai onde estava o «Terminar» e não pode terminar a volta
await pg.mouse.click(350, 300);
await pg.waitForSelector('.barra-acoes:not(.escondida)');
await pg.waitForTimeout(800);
assert.equal(await pg.evaluate(() => window.Pedalada.estado.ecra), 'pedalar', 'o toque que mostra os botões não termina');
// o esconder e voltar já ficou provado acima; numa máquina lenta (3D em software) os 5 s passam entre o toque e o clique,
// por isso o «Terminar» carrega-se diretamente
await pg.evaluate(() => { document.getElementById('bt-terminar').click(); document.getElementById('bt-terminar-sim').click(); });
await pg.waitForFunction(() => window.Pedalada.estado.ecra !== 'pedalar', null, { timeout: 15000 });
assert.equal(await pg.textContent('#f-titulo'), 'Caminhada terminada!');
console.log('✓ corrida na passadeira');

// 2g. línguas: a app segue a língua do telemóvel e pode mudar-se no ecrã inicial
await pg.close();
pg = await pagina({ viewport: { width: 412, height: 915 }, locale: 'de-DE' }, '?rapido=20&leve=1');
await pg.waitForFunction(() => document.querySelector('#bt-ligar').textContent === 'Rad verbinden');
assert.equal(await pg.inputValue('#lingua'), 'de');
await pg.selectOption('#lingua', 'en');
await pg.waitForFunction(() => document.querySelector('#bt-ligar').textContent === 'Connect bike');
await pg.click('#bt-demo');
await pg.waitForFunction(() => window.Pedalada.estado.bicicleta);
await pg.evaluate(() => window.Pedalada.comecar('intervalos'));
await pg.waitForFunction(() => /^Lap 1 of 3 · /.test(document.querySelector('#p-local').textContent), null, { timeout: 30000 });
assert.equal(await pg.textContent('#bt-terminar'), 'Finish');
assert.match(await pg.textContent('#m-vel'), /^\d+\.\d$/, 'em inglês os números usam ponto');
await pg.reload();
assert.equal(await pg.inputValue('#lingua'), 'en', 'a língua escolhida fica guardada');
await pg.selectOption('#lingua', 'pt');
await pg.waitForFunction(() => document.querySelector('#bt-ligar').textContent === 'Ligar bicicleta');
for (const l of ['pt-BR', 'fr', 'es']) { await pg.selectOption('#lingua', l); await pg.waitForFunction(() => document.querySelector('#bt-ligar').textContent !== 'Ligar bicicleta' || document.documentElement.lang === 'pt'); }
assert.equal(await pg.textContent('#bt-ligar'), 'Conectar bicicleta');
console.log('✓ línguas');

// 2h. versão completa (app Android): 3 treinos grátis, depois pede a compra única pela Google Play
pg = await browser.newPage({ locale: 'pt-PT', viewport: { width: 412, height: 915 } });
pg.on('pageerror', (e) => erros.push(e.message + ' ' + String(e.stack).split('\n').slice(1, 4).join(' | ')));
await pg.addInitScript(() => {
  const loja = (window.__loja = { chamadas: [], comprada: false });
  const diz = (o) => setTimeout(() => window.Pedalada.nativo(JSON.stringify({ t: 'loja', ok: true, ...o })), 30);
  window.LojaNative = {
    estado: () => { loja.chamadas.push('estado'); diz({ preco: '9,99 €' }); diz({ completa: loja.comprada, pendente: false }); },
    comprar: () => { loja.chamadas.push('comprar'); loja.comprada = true; diz({ completa: true, pendente: false }); },
  };
});
await pg.goto(url + '?rapido=5&leve=1');
await pg.waitForFunction(() => /Treinos grátis por usar: 3/.test(document.getElementById('aviso-gratis').textContent));
// um treino terminado gasta um dos grátis
await pg.click('#bt-demo');
await pg.waitForFunction(() => window.Pedalada.estado.bicicleta);
await pg.click('.circuito[data-id="livre"]');
await pg.waitForFunction(() => window.Pedalada.estado.volta && window.Pedalada.estado.volta.distancia > 60, null, { timeout: 60000 });
await pg.evaluate(() => { document.getElementById('bt-terminar').click(); document.getElementById('bt-terminar-sim').click(); });
await pg.waitForSelector('#ecra-fim.ativo');
assert.equal(await pg.evaluate(() => localStorage.getItem('pedalada.treinos')), '1');
await pg.click('#bt-voltar');
assert.match(await pg.textContent('#aviso-gratis'), /por usar: 2/);
// com os grátis gastos, escolher um circuito abre a janela da compra em vez de começar
await pg.evaluate(() => localStorage.setItem('pedalada.treinos', '3'));
await pg.click('.circuito[data-id="livre"]');
await pg.waitForSelector('#janela-loja:not(.oculto)');
assert.equal(await pg.evaluate(() => window.Pedalada.estado.ecra), 'inicio');
assert.match(await pg.textContent('#loja-texto'), /Já fizeste os 3 treinos grátis/);
assert.equal(await pg.textContent('#bt-loja-comprar'), 'Desbloquear · 9,99 €');
await pg.click('#bt-loja-fechar');
assert.ok(await pg.isHidden('#janela-loja'));
// «Já comprei» sem compra nenhuma avisa; comprar desbloqueia e deixa começar
await pg.click('#aviso-gratis');
await pg.click('#bt-loja-repor');
await pg.waitForFunction(() => /Não encontrei nenhuma compra/.test(document.getElementById('mensagem').textContent));
await pg.click('#bt-loja-comprar');
await pg.waitForFunction(() => /está desbloqueada/.test(document.getElementById('mensagem').textContent));
assert.ok(await pg.isHidden('#janela-loja'));
assert.ok(await pg.isHidden('#aviso-gratis'));
await pg.click('.circuito[data-id="livre"]');
await pg.waitForSelector('#ecra-pedalar.ativo');
// fora da app Android (site) não há loja nem limite
pg = await pagina({ viewport: { width: 412, height: 915 } });
await pg.evaluate(() => localStorage.setItem('pedalada.treinos', '9'));
await pg.reload();
assert.ok(await pg.isHidden('#aviso-gratis'));
// circuito real: os ficheiros do relevo e dos edifícios vêm com a app e têm o tamanho certo; o cartão mostra os créditos do mapa
const real = await pg.evaluate(async () => {
  const R = window.Pedalada.Reais.viana, b = await (await fetch(R.relevo.ficheiro)).arrayBuffer(), e = await (await fetch(R.edificios)).json();
  return { relevo: b.byteLength === R.relevo.nx * R.relevo.nz * 2, trocos: Object.keys(e.lista).length, creditos: document.querySelector('.circuito[data-id="viana"] .creditos').textContent };
});
assert.ok(real.relevo && real.trocos > 40 && /OpenStreetMap/.test(real.creditos), JSON.stringify(real));
console.log('✓ versão completa depois dos treinos grátis e dados do circuito real');
// mapa livre de Fragoso: abre no separador BTT, mostra as setas à partida, muda de direção com um toque e pedala-se pela rede
pg = await pagina({ viewport: { width: 412, height: 915 } }, '?rapido=20&leve=1');
await pg.click('#tipo-circuitos [data-tipo="btt"]');
await pg.click('#bt-demo');
await pg.waitForFunction(() => window.Pedalada.estado.bicicleta);
assert.match(await pg.textContent('.circuito[data-id="fragoso"] .creditos'), /OpenStreetMap/);
// (sem placa gráfica, o 3D de um mapa real leva mais tempo a montar do que o teste espera: aqui a vista é a simples;
// as setas, as escolhas e a linha são as mesmas)
await pg.evaluate(() => { window.Pedalada.estado.usar2d = true; });
await pg.click('.circuito[data-id="fragoso"]');
// (o teste corre 20× mais depressa: pára-se na partida para as setas não mudarem a meio do toque)
await pg.waitForFunction(() => { const v = window.Pedalada.estado.volta; if (!v || !window.Pedalada.estado.perfil.rede) return false; v.pausada = true; v.distancia = 0; return true; });
await pg.waitForSelector('#escolha-rumo:not(.oculto) .rumo-op.escolhida');
assert.ok(await pg.isHidden('#controlo-livre'), 'no mapa livre a inclinação é a do terreno');
const antes = await pg.evaluate(() => window.Pedalada.Circuitos.escolhasRede(window.Pedalada.estado.perfil));
await pg.click('#escolha-rumo .rumo-op:not(.escolhida)');
const depois = await pg.evaluate(() => window.Pedalada.Circuitos.escolhasRede(window.Pedalada.estado.perfil));
assert.notEqual(antes, depois, 'o toque na seta muda a direção');
await pg.evaluate(() => { window.Pedalada.estado.volta.pausada = false; });
await pg.waitForFunction(() => window.Pedalada.estado.volta.distancia > 400, null, { timeout: 90000 });
const fr = await pg.evaluate(() => { const P = window.Pedalada, p = P.estado.perfil; return { rua: document.getElementById('p-local').textContent, onde: P.Circuitos.ondeRede(p, P.estado.volta.distancia), mundo: P.mundo && P.mundo.estado() }; });
assert.ok(fr.onde && fr.rua && (!fr.mundo || fr.mundo.trocos > 0), JSON.stringify(fr));
if (capturas) await pg.screenshot({ path: join(capturas, 'fragoso.png') });
console.log('✓ mapa livre de Fragoso e Alvarães: ' + fr.rua);

await browser.close();
srv.close();
if (erros.length) { console.error('Erros na página:', erros); process.exit(1); }
if (process.env.COLETAR) writeFileSync(process.env.COLETAR, JSON.stringify([...textosVistos], null, 1));
console.log('Todos os testes passaram.');
