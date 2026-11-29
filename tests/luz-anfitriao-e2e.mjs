// Quem Apagou o Farol? — teste ponta-a-ponta das partidas grátis e da compra única, sem Google nem Firebase:
// a função na nuvem é simulada com as mesmas regras (functions-farol/logica.js) e a Google Play com um falso Digital Goods API.
// Uso: npm start  &&  node tests/luz-anfitriao-e2e.mjs
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { tratar, dbMemoria, SALAS_GRATIS, PACOTE } from '../functions-farol/logica.js';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE || 'http://localhost:8080';
const OUT = process.env.OUT || 'shots/luz-anfitriao';
const API = 'https://europe-west1-risca-e-arrisca.cloudfunctions.net/farol';
const N = SALAS_GRATIS;
fs.mkdirSync(OUT, { recursive: true });
const ok = (cond, msg) => { console.log((cond ? 'OK      ' : 'FALHOU  ') + msg); if (!cond) process.exitCode = 1; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const db = dbMemoria();
const pedidos = [];
const play = { async verificar(t) { return t === 'BOM_TOKEN_123' && PACOTE === 'pt.quemapagouofarol.app' ? { estado: 'pago', orderId: 'GPA.1', reconhecida: false } : { estado: 'invalido' }; }, async reconhecer() {} };
async function rota(route) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'POST' };
  if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  const body = JSON.parse(route.request().postData() || '{}');
  pedidos.push(body);
  route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(await tratar(body, { db, play })) });
}
const APP = `
  window.getDigitalGoodsService = async () => ({
    getDetails: async () => [{ itemId: 'anfitriao', price: { currency: 'EUR', value: '2.99' } }],
    listPurchases: async () => JSON.parse(localStorage.getItem('falso.compras') || '[]'),
  });
  window.PaymentRequest = class { async show() {
    localStorage.setItem('falso.compras', JSON.stringify([{ itemId: 'anfitriao', purchaseToken: 'BOM_TOKEN_123' }]));
    return { details: { purchaseToken: 'BOM_TOKEN_123' }, complete: async () => {} };
  } };`;

const b = await chromium.launch();
const errs = [];
const tvCtx = await b.newContext({ viewport: { width: 1280, height: 720 }, locale: 'pt-PT' });
await tvCtx.route(API, rota);
const tv = await tvCtx.newPage();
tv.on('pageerror', (e) => errs.push('TV ' + e.message));
await tv.goto(`${BASE}/luz/tv/?anfitriao`);
await tv.waitForFunction(() => /^[A-Z]{4}$/.test(document.getElementById('room-code').textContent), null, { timeout: 30000 });
const code = await tv.$eval('#room-code', (e) => e.textContent);

async function telemovel(nome, { app = false } = {}) {
  const ctx = await b.newContext({ ...devices['Pixel 7'], locale: 'pt-PT' });
  await ctx.route(API, rota);
  if (app) await ctx.addInitScript(APP);
  const ph = await ctx.newPage();
  ph.on('pageerror', (e) => errs.push(nome + ' ' + e.message));
  await ph.goto(`${BASE}/luz/comando/?room=${code}&anfitriao`);
  await ph.fill('#name', nome);
  await ph.click('#btn-join');
  await ph.waitForSelector('#s-lobby:not(.hidden)', { timeout: 10000 });
  return ph;
}
const fase = () => tv.evaluate(() => __luz.L.phase);
const voltarSala = async () => { await tv.evaluate(() => { __luz.L.toLobby(); }); await wait(500); };

const ana = await telemovel('Ana', { app: true });  // chefe da sala, com a app
const rita = await telemovel('Rita');                // convidada, no Chrome
await ana.selectOption('#o-bots', '2');
await wait(1200);
ok(/restam 10 de 10/.test(await ana.$eval('#anf-line', (e) => e.textContent)), 'o chefe vê as partidas grátis que lhe restam');
ok(await rita.$eval('#anf', (e) => e.classList.contains('hidden')), 'a convidada não vê nada sobre pagamentos');
await ana.screenshot({ path: `${OUT}/telemovel-chefe-gratis.png` });

// 1.ª partida grátis
await ana.click('#btn-start');
await tv.waitForFunction(() => __luz.L.phase !== 'lobby', null, { timeout: 8000 }).catch(() => {});
ok(await fase() !== 'lobby', 'a 1.ª partida grátis começa');
const keyAna = await ana.evaluate(() => localStorage.getItem('luz.key'));
ok(pedidos.some((p) => p.acao === 'sala' && p.key === keyAna), 'a TV pergunta ao servidor do Farol com a chave do chefe');
await voltarSala();
ok(/restam 9 de 10/.test(await ana.$eval('#anf-line', (e) => e.textContent)), 'depois da partida restam 9');

// gasta as restantes (atalho: a base de dados simulada passa a 9 usadas)
db.exp.set(keyAna, { usadas: N - 1 });
await rita.click('#btn-start'); // um convidado também pode carregar em Começar: conta para o chefe
await tv.waitForFunction(() => __luz.L.phase !== 'lobby', null, { timeout: 8000 }).catch(() => {});
ok(await fase() !== 'lobby', 'a 10.ª partida grátis começa');
await voltarSala();

// 11.ª: a TV recusa e o chefe vê o ecrã de compra
await ana.click('#btn-start');
await ana.waitForSelector('#pay:not(.hidden)', { timeout: 8000 }).catch(() => {});
ok(await fase() === 'lobby', 'a 11.ª partida não começa');
ok(await ana.$eval('#pay', (e) => !e.classList.contains('hidden')), 'o chefe vê o ecrã para desbloquear o jogo');
await wait(300);
ok(/2,99/.test(await ana.$eval('#pay-buy', (e) => e.textContent)), 'mostra o preço da Google Play');
ok(await rita.$eval('#pay', (e) => e.classList.contains('hidden')), 'a convidada não vê o ecrã de compra');
await ana.screenshot({ path: `${OUT}/telemovel-desbloquear.png` });
await tv.screenshot({ path: `${OUT}/tv-bloqueada.png` });

// compra: desbloqueia e a partida começa sozinha
await ana.click('#pay-buy');
await tv.waitForFunction(() => __luz.L.phase !== 'lobby', null, { timeout: 8000 }).catch(() => {});
ok(await fase() !== 'lobby', 'depois de comprar, a partida começa');
ok(!!(await ana.evaluate(() => localStorage.getItem('luz.passe'))), 'o telemóvel guarda o passe');
await voltarSala();
ok(/desbloqueado/.test(await ana.$eval('#anf-line', (e) => e.textContent)), 'o chefe vê «Jogo desbloqueado»');
for (let i = 0; i < 2; i++) {
  await ana.click('#btn-start');
  await tv.waitForFunction(() => __luz.L.phase !== 'lobby', null, { timeout: 8000 }).catch(() => {});
  ok(await fase() !== 'lobby', `partida paga ${i + 1} começa`);
  await voltarSala();
}

// sem servidor (rede em baixo), joga-se na mesma
await tvCtx.unroute(API); await tvCtx.route(API, (r) => r.abort());
await ana.evaluate(() => localStorage.removeItem('luz.passe'));
await tv.evaluate(() => { for (const p of __luz.L.list) delete p.passe; });
await ana.click('#btn-start');
await tv.waitForFunction(() => __luz.L.phase !== 'lobby', null, { timeout: 10000 }).catch(() => {});
ok(await fase() !== 'lobby', 'sem resposta do servidor, a partida começa na mesma');

ok(!errs.length, 'sem erros de JavaScript' + (errs.length ? ': ' + errs.join(' | ') : ''));
await b.close();
