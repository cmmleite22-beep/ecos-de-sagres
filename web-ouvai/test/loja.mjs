// Capturas da TV para a ficha da Play Store, numa língua: um jogo inteiro com 6 jogadores (clientes Firebase que fazem o
// que a app faz) contra os emuladores e as funções verdadeiras. Não é um teste: só tira fotografias aos ecrãs.
// Uso: OUVAI_LANG=en OUVAI_SHOTS=/tmp/loja/en OVR_TEST_SPEED=2 npx firebase emulators:exec ... "node test/loja.mjs"
import { BASE, TV_LIVE, client, finish, page, secretDoc } from './harness.mjs';

const LANG = process.env.OUVAI_LANG || 'pt-PT';
const NAMES = {
  'pt-PT': ['Rita', 'Zé', 'Mariana', 'Tó', 'Inês', 'Duarte'],
  en: ['Emma', 'Jack', 'Olivia', 'Leo', 'Mia', 'Sam'],
  es: ['Lucía', 'Pablo', 'Carmen', 'Diego', 'Sofía', 'Javi'],
}[LANG];
const AVATARS = ['coroa', 'dino', 'polvo', 'pizza', 'astro', 'raio'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (tv, name) => { await tv.waitForTimeout(1600); await tv.screenshot({ path: `${process.env.OUVAI_SHOTS}/${name}.png` }); console.log('  📸', name); };

try {
  const people = [];
  for (let i = 0; i < NAMES.length; i++) people.push(await client(`loja-${i}`));
  const [host] = people;
  const room = await host.call('ovrCreateRoom', { lang: LANG, modes: ['quiz', 'challenges', 'bluff', 'who'], maxPlayers: 8, adultContent: false, name: NAMES[0], avatar: AVATARS[0] });
  const sessionId = room.sessionId;
  for (let i = 1; i < people.length; i++) await people[i].call('ovrJoinRoom', { pin: room.pin, name: NAMES[i], avatar: AVATARS[i] });
  const { invite } = await host.call('ovrCreateTvInvite', { sessionId });
  const tv = await page(TV_LIVE, 'tv');
  await tv.goto(`${BASE}/tv/?emu=1&sala=${sessionId}&convite=${invite}`);
  await tv.waitForSelector('#pin');
  await shot(tv, 'tv-1-sala');
  await host.call('ovrStartGame', { sessionId });
  const rounds = (await secretDoc(`ovr_sessions/${sessionId}/secret/game`)).rounds;
  const uids = people.map((p) => p.uid);
  const taken = new Set();
  const want = (name) => { if (taken.has(name)) return false; taken.add(name); return true; };
  let seen = '';
  for (let guard = 0; guard < 2000; guard++) {
    const s = await secretDoc(`ovr_sessions/${sessionId}`);
    if (s.state === 'FINISHED') break;
    const r = s.round;
    if (!r) { await sleep(300); continue; }
    const key = `${r.n}/${r.phase}`;
    const plan = rounds[r.n - 1];
    if (key !== seen) {
      seen = key;
      const all = (fn) => Promise.all(people.map((p, i) => fn(p, i).catch(() => undefined)));
      if (r.phase === 'bet') {
        if (r.kind === 'vai' && plan.mode === 'quiz' && want('vai')) { await tv.waitForSelector('#screen-bet'); await shot(tv, 'tv-5-vai-ou-racha'); }
        await all((p, i) => p.call('ovrSubmitBet', { sessionId, n: r.n, bet: i % 3 === 2 ? 'racha' : 'vai' }));
      } else if (r.phase === 'answer') {
        // a maioria acerta, dois falham; o anfitrião responde por último para a TV mostrar quem já respondeu
        const answer = (i) => (i === 2 || i === 4 ? (plan.correct + 1) % 4 : plan.correct);
        await Promise.all(people.slice(1, 4).map((p, j) => p.call('ovrSubmitAnswer', { sessionId, n: r.n, answer: answer(j + 1) }).catch(() => undefined)));
        if (r.kind !== 'vai' && want('quiz')) { await tv.waitForSelector('#screen-answer'); await shot(tv, 'tv-2-pergunta'); }
        await Promise.all([0, 4, 5].map((i) => people[i].call('ovrSubmitAnswer', { sessionId, n: r.n, answer: answer(i) }).catch(() => undefined)));
      } else if (r.phase === 'show' || r.phase === 'tell') {
        if (plan.mode === 'challenges' && want('show')) { await tv.waitForSelector('#screen-show'); await shot(tv, 'tv-4-desafio'); }
        await host.call('ovrFinishTurn', { sessionId, n: r.n }).catch(() => undefined);
      } else if (r.phase === 'vote') {
        if (plan.mode === 'bluff' && want('bluff')) { await tv.waitForSelector('#screen-vote'); await shot(tv, 'tv-6-bluff'); }
        const actor = uids.indexOf(r.actor);
        await all((p, i) => p.call('ovrSubmitVote', {
          sessionId, n: r.n,
          vote: plan.mode === 'who' ? uids[i === 1 ? 2 : 1] : (i + r.n) % 3 === 0 ? 'no' : 'yes',
        }).then(() => actor));
      } else if (r.phase === 'reveal') {
        if (plan.mode === 'quiz' && r.kind !== 'vai' && want('reveal')) { await tv.waitForSelector('#screen-reveal'); await shot(tv, 'tv-3-resultado'); }
        if (plan.mode === 'who' && want('who')) { await tv.waitForSelector('#screen-reveal'); await shot(tv, 'tv-7-quem'); }
      }
    }
    if (Date.now() > r.deadline + 300) await host.call('ovrAdvance', { sessionId, n: r.n, phase: r.phase }).catch(() => undefined);
    await sleep(300);
  }
  await tv.waitForSelector('#screen-final', { timeout: 30000 });
  await tv.waitForTimeout(4000); // pódio e confetes no fim da animação
  await shot(tv, 'tv-8-fim');
  console.log('capturas da TV feitas:', LANG);
} finally {
  await finish();
}
