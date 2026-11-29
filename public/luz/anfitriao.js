// Quem Apagou o Farol? — partidas grátis e compra única na app (igual ao anfitrião do Risca e Arrisca).
//
// • Quem é o chefe da sala (o primeiro a entrar) tem PARTIDAS_GRATIS partidas grátis por telemóvel.
//   Cada partida começada conta uma, incluindo «Jogar de novo».
// • Depois, desbloqueia o jogo com uma compra única na app Android (Google Play, produto «anfitriao»).
// • Os convidados nunca pagam: entram pelo código QR, pela app ou pelo Chrome.
// A TV pergunta à função na nuvem própria deste jogo (functions-farol/) se a partida pode começar.
// Se a função não responder (sem rede…), joga-se na mesma: nunca se estraga uma festa.
import { STATIC_MODE } from './config.js';
import { juntarTextos } from './i18n.js';

export const ANFITRIAO = {
  API: 'https://europe-west1-risca-e-arrisca.cloudfunctions.net/farol',
  PRODUTO: 'anfitriao',      // ID do produto na Play Console desta app (Rentabilizar → Produtos na app)
  PARTIDAS_GRATIS: 10,       // só para mostrar antes de o servidor responder; o que conta está em functions-farol/logica.js
  METODO: 'https://play.google.com/billing',
  LOJA: 'https://play.google.com/store/apps/details?id=pt.quemapagouofarol.app',
  // Só se cobra no site público (o que a TV/Chromecast abre). Num servidor caseiro (npm start) joga-se sem limites,
  // a não ser que se junte ?anfitriao ao endereço (testes).
  ATIVO: STATIC_MODE || new URLSearchParams(location.search).has('anfitriao'),
};

export async function api(acao, dados = {}, ms = 6000) {
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const t = setTimeout(() => ctl?.abort(), ms);
  try {
    const r = await fetch(ANFITRIAO.API, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ acao, ...dados }), signal: ctl?.signal,
    });
    if (!r.ok) return null;
    const j = await r.json();
    return j && typeof j === 'object' && !j.erro ? j : null;
  } catch { return null; } finally { clearTimeout(t); }
}

// ---------------- Google Play (só dentro da app Android) ----------------
let servico;
export const diagPlay = { txt: '' };
const erroTxt = (e) => String(e?.name && e.name !== 'Error' ? `${e.name}: ${e.message || ''}` : e?.message || e).slice(0, 140);
export async function servicoPlay() {
  if (servico !== undefined) return servico;
  servico = null;
  if ('getDigitalGoodsService' in window) {
    try { servico = await window.getDigitalGoodsService(ANFITRIAO.METODO); } catch (e) { servico = null; diagPlay.txt = 'serviço: ' + erroTxt(e); }
  } else diagPlay.txt = 'sem Digital Goods API';
  return servico;
}
export async function precoPlay(lang) {
  const s = await servicoPlay();
  if (!s) return null;
  try {
    const [d] = await s.getDetails([ANFITRIAO.PRODUTO]);
    if (!d?.price) { diagPlay.txt = 'produto sem preço'; return null; }
    return new Intl.NumberFormat({ pt: 'pt-PT', zh: 'zh-CN' }[lang] || lang, { style: 'currency', currency: d.price.currency }).format(+d.price.value);
  } catch (e) { diagPlay.txt = 'getDetails: ' + erroTxt(e); return null; }
}
export async function comprarPlay() {
  const req = new PaymentRequest(
    [{ supportedMethods: ANFITRIAO.METODO, data: { sku: ANFITRIAO.PRODUTO } }],
    { total: { label: 'Total', amount: { currency: 'EUR', value: '0' } } },
  );
  const resp = await req.show();
  const token = resp.details?.purchaseToken || resp.details?.token;
  return { token, fechar: (ok) => resp.complete(ok ? 'success' : 'fail').catch(() => {}) };
}
export async function comprasPlay() {
  const s = await servicoPlay();
  if (!s) return [];
  try {
    const todas = await s.listPurchases();
    const minhas = todas.filter((p) => p.itemId === ANFITRIAO.PRODUTO).map((p) => p.purchaseToken);
    if (!minhas.length) diagPlay.txt = `listPurchases: ${todas.length}`;
    return minhas;
  } catch (e) { diagPlay.txt = 'listPurchases: ' + erroTxt(e); return []; }
}

// ---------------- textos ----------------
juntarTextos({
  pt: {
    'a.title': '⭐ Desbloquear o jogo',
    'a.trialOver': 'Já usaste as {n} partidas grátis deste telemóvel.',
    'a.pitch': 'Com uma compra única jogas todas as partidas que quiseres, para sempre. Os convidados jogam sempre de graça.',
    'a.buy': 'Desbloquear por {p}', 'a.buyNoPrice': 'Desbloquear',
    'a.restore': 'Já comprei: restaurar a compra',
    'a.back': 'Voltar',
    'a.needApp': 'A compra faz-se na app «Quem Apagou o Farol?», num telemóvel Android. Os convidados não precisam de a ter.',
    'a.getApp': 'Abrir a app na Google Play',
    'a.checking': 'A confirmar a compra…',
    'a.done': 'Jogo desbloqueado! Já podes jogar todas as partidas que quiseres.',
    'a.fail': 'A compra não foi concluída.',
    'a.pending': 'A compra está pendente. Quando a Google a confirmar, toca em «Já comprei».',
    'a.none': 'Não encontrámos nenhuma compra nesta conta Google.',
    'a.offline': 'Sem ligação ao servidor. A compra fica guardada e confirmamos mais tarde.',
    'a.paid': '⭐ Jogo desbloqueado',
    'a.trial': '🎁 Partidas grátis: restam {r} de {n}',
    'a.trial0': 'As partidas grátis deste telemóvel acabaram.',
    'a.unlock': '⭐ Desbloquear o jogo',
    'a.leaderNeeds': '🔒 Para começar, o chefe da sala tem de desbloquear o jogo (ou entra primeiro outro jogador com a app desbloqueada).',
    'tv.checking': 'A confirmar a partida…',
    'tv.locked': '🔒 As partidas grátis acabaram: o chefe da sala pode desbloquear o jogo na app.',
    'tv.trial': '🎁 Partida grátis (restam {r} de {n})',
  },
  'pt-BR': {
    'a.trialOver': 'Você já usou as {n} partidas grátis deste celular.',
    'a.pitch': 'Com uma compra única você joga quantas partidas quiser, para sempre. Os convidados jogam sempre de graça.',
    'a.restore': 'Já comprei: restaurar a compra',
    'a.needApp': 'A compra é feita no app «Quem Apagou o Farol?», em um celular Android. Os convidados não precisam dele.',
    'a.getApp': 'Abrir o app no Google Play',
    'a.done': 'Jogo desbloqueado! Agora você pode jogar quantas partidas quiser.',
    'a.pending': 'A compra está pendente. Quando o Google confirmar, toque em «Já comprei».',
    'a.offline': 'Sem conexão com o servidor. A compra fica salva e confirmamos depois.',
    'a.trial0': 'As partidas grátis deste celular acabaram.',
    'a.leaderNeeds': '🔒 Para começar, o líder da sala precisa desbloquear o jogo (ou outro jogador com o app desbloqueado entra primeiro).',
    'tv.locked': '🔒 As partidas grátis acabaram: o líder da sala pode desbloquear o jogo no app.',
  },
  en: {
    'a.title': '⭐ Unlock the game',
    'a.trialOver': 'You have used the {n} free games on this phone.',
    'a.pitch': 'With a one-time purchase you can play as many games as you like, forever. Guests always play for free.',
    'a.buy': 'Unlock for {p}', 'a.buyNoPrice': 'Unlock',
    'a.restore': 'I already bought it: restore purchase',
    'a.back': 'Back',
    'a.needApp': 'The purchase is made in the «Who Put Out the Lighthouse?» app, on an Android phone. Guests don\'t need it.',
    'a.getApp': 'Open the app on Google Play',
    'a.checking': 'Confirming the purchase…',
    'a.done': 'Game unlocked! You can now play as many games as you like.',
    'a.fail': 'The purchase was not completed.',
    'a.pending': 'The purchase is pending. When Google confirms it, tap «I already bought it».',
    'a.none': 'We found no purchase on this Google account.',
    'a.offline': 'No connection to the server. The purchase is saved and we will confirm it later.',
    'a.paid': '⭐ Game unlocked',
    'a.trial': '🎁 Free games: {r} of {n} left',
    'a.trial0': 'The free games on this phone have run out.',
    'a.unlock': '⭐ Unlock the game',
    'a.leaderNeeds': '🔒 To start, the room leader must unlock the game (or another player with the unlocked app joins first).',
    'tv.checking': 'Checking the game…',
    'tv.locked': '🔒 The free games have run out: the room leader can unlock the game in the app.',
    'tv.trial': '🎁 Free game ({r} of {n} left)',
  },
  es: {
    'a.title': '⭐ Desbloquear el juego',
    'a.trialOver': 'Ya has usado las {n} partidas gratis de este móvil.',
    'a.pitch': 'Con una compra única juegas todas las partidas que quieras, para siempre. Los invitados siempre juegan gratis.',
    'a.buy': 'Desbloquear por {p}', 'a.buyNoPrice': 'Desbloquear',
    'a.restore': 'Ya lo compré: restaurar la compra',
    'a.back': 'Volver',
    'a.needApp': 'La compra se hace en la app «¿Quién Apagó el Faro?», en un móvil Android. Los invitados no la necesitan.',
    'a.getApp': 'Abrir la app en Google Play',
    'a.checking': 'Confirmando la compra…',
    'a.done': '¡Juego desbloqueado! Ya puedes jugar todas las partidas que quieras.',
    'a.fail': 'La compra no se completó.',
    'a.pending': 'La compra está pendiente. Cuando Google la confirme, toca «Ya lo compré».',
    'a.none': 'No encontramos ninguna compra en esta cuenta de Google.',
    'a.offline': 'Sin conexión con el servidor. La compra queda guardada y la confirmaremos más tarde.',
    'a.paid': '⭐ Juego desbloqueado',
    'a.trial': '🎁 Partidas gratis: quedan {r} de {n}',
    'a.trial0': 'Se han acabado las partidas gratis de este móvil.',
    'a.unlock': '⭐ Desbloquear el juego',
    'a.leaderNeeds': '🔒 Para empezar, el jefe de la sala tiene que desbloquear el juego (o entra primero otro jugador con la app desbloqueada).',
    'tv.checking': 'Comprobando la partida…',
    'tv.locked': '🔒 Se acabaron las partidas gratis: el jefe de la sala puede desbloquear el juego en la app.',
    'tv.trial': '🎁 Partida gratis (quedan {r} de {n})',
  },
  fr: {
    'a.title': '⭐ Débloquer le jeu',
    'a.trialOver': 'Tu as utilisé les {n} parties gratuites de ce téléphone.',
    'a.pitch': 'Avec un achat unique, tu joues autant de parties que tu veux, pour toujours. Les invités jouent toujours gratuitement.',
    'a.buy': 'Débloquer pour {p}', 'a.buyNoPrice': 'Débloquer',
    'a.restore': 'J\'ai déjà acheté : restaurer l\'achat',
    'a.back': 'Retour',
    'a.needApp': 'L\'achat se fait dans l\'appli « Qui a éteint le phare ? », sur un téléphone Android. Les invités n\'en ont pas besoin.',
    'a.getApp': 'Ouvrir l\'appli sur Google Play',
    'a.checking': 'Confirmation de l\'achat…',
    'a.done': 'Jeu débloqué ! Tu peux jouer autant de parties que tu veux.',
    'a.fail': 'L\'achat n\'a pas abouti.',
    'a.pending': 'L\'achat est en attente. Quand Google le confirmera, touche « J\'ai déjà acheté ».',
    'a.none': 'Aucun achat trouvé sur ce compte Google.',
    'a.offline': 'Pas de connexion au serveur. L\'achat est enregistré et sera confirmé plus tard.',
    'a.paid': '⭐ Jeu débloqué',
    'a.trial': '🎁 Parties gratuites : il en reste {r} sur {n}',
    'a.trial0': 'Les parties gratuites de ce téléphone sont épuisées.',
    'a.unlock': '⭐ Débloquer le jeu',
    'a.leaderNeeds': '🔒 Pour commencer, le chef de la salle doit débloquer le jeu (ou un autre joueur avec l\'appli débloquée entre en premier).',
    'tv.checking': 'Vérification de la partie…',
    'tv.locked': '🔒 Les parties gratuites sont épuisées : le chef de la salle peut débloquer le jeu dans l\'appli.',
    'tv.trial': '🎁 Partie gratuite (il en reste {r} sur {n})',
  },
  de: {
    'a.title': '⭐ Spiel freischalten',
    'a.trialOver': 'Du hast die {n} Gratisrunden auf diesem Handy verbraucht.',
    'a.pitch': 'Mit einem einmaligen Kauf spielst du so viele Runden, wie du willst, für immer. Gäste spielen immer gratis.',
    'a.buy': 'Freischalten für {p}', 'a.buyNoPrice': 'Freischalten',
    'a.restore': 'Schon gekauft: Kauf wiederherstellen',
    'a.back': 'Zurück',
    'a.needApp': 'Der Kauf erfolgt in der App „Wer löschte das Leuchtfeuer?“ auf einem Android-Handy. Gäste brauchen sie nicht.',
    'a.getApp': 'App bei Google Play öffnen',
    'a.checking': 'Kauf wird bestätigt…',
    'a.done': 'Spiel freigeschaltet! Du kannst jetzt so viele Runden spielen, wie du willst.',
    'a.fail': 'Der Kauf wurde nicht abgeschlossen.',
    'a.pending': 'Der Kauf ist ausstehend. Wenn Google ihn bestätigt, tippe auf „Schon gekauft“.',
    'a.none': 'Auf diesem Google-Konto wurde kein Kauf gefunden.',
    'a.offline': 'Keine Verbindung zum Server. Der Kauf ist gespeichert und wird später bestätigt.',
    'a.paid': '⭐ Spiel freigeschaltet',
    'a.trial': '🎁 Gratisrunden: noch {r} von {n}',
    'a.trial0': 'Die Gratisrunden auf diesem Handy sind aufgebraucht.',
    'a.unlock': '⭐ Spiel freischalten',
    'a.leaderNeeds': '🔒 Zum Starten muss der Raumleiter das Spiel freischalten (oder ein anderer Spieler mit freigeschalteter App tritt zuerst bei).',
    'tv.checking': 'Runde wird geprüft…',
    'tv.locked': '🔒 Die Gratisrunden sind aufgebraucht: Der Raumleiter kann das Spiel in der App freischalten.',
    'tv.trial': '🎁 Gratisrunde (noch {r} von {n})',
  },
  zh: {
    'a.title': '⭐ 解锁游戏',
    'a.trialOver': '这部手机的 {n} 局免费游戏已经用完。',
    'a.pitch': '一次性购买，即可永久畅玩任意局数。客人始终免费。',
    'a.buy': '以 {p} 解锁', 'a.buyNoPrice': '解锁',
    'a.restore': '我已购买：恢复购买',
    'a.back': '返回',
    'a.needApp': '请在安卓手机上的「谁熄灭了灯塔？」应用中购买。客人不需要安装。',
    'a.getApp': '在 Google Play 打开应用',
    'a.checking': '正在确认购买…',
    'a.done': '游戏已解锁！现在可以畅玩任意局数。',
    'a.fail': '购买未完成。',
    'a.pending': '购买处理中。Google 确认后，请点「我已购买」。',
    'a.none': '此 Google 账号中没有找到购买记录。',
    'a.offline': '无法连接服务器。购买已保存，稍后确认。',
    'a.paid': '⭐ 游戏已解锁',
    'a.trial': '🎁 免费游戏：剩余 {r}/{n} 局',
    'a.trial0': '这部手机的免费游戏已经用完。',
    'a.unlock': '⭐ 解锁游戏',
    'a.leaderNeeds': '🔒 开始前，房主需要解锁游戏（或让一位已解锁应用的玩家先加入）。',
    'tv.checking': '正在确认本局…',
    'tv.locked': '🔒 免费游戏已用完：房主可以在应用中解锁游戏。',
    'tv.trial': '🎁 免费局（剩余 {r}/{n} 局）',
  },
});
