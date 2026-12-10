// Desafios do modo «Faz-te à Vida!», escritos à mão nas três línguas (sem tradução automática).
// Regras do conteúdo: nada perigoso, humilhante ou discriminatório; tudo se faz de pé, na sala, em menos de um minuto.
// Acrescentar desafios é só acrescentar linhas aqui e publicar as funções: não é preciso atualizar a app.
import type { Lang } from '../config.js';

export const CHALLENGE_TYPES = ['sing', 'mime', 'dance', 'act', 'accent', 'story', 'improv'] as const;
export type ChallengeType = (typeof CHALLENGE_TYPES)[number];

/** group: desafio em grupo (quem está na vez lidera e todos entram; os outros votam se o líder conseguiu). */
export interface ChallengeItem { id: string; type: ChallengeType; adult?: boolean; group?: boolean; t: Record<Lang, string> }

const c = (id: string, type: ChallengeType, pt: string, en: string, es: string, adult = false): ChallengeItem =>
  ({ id, type, ...(adult ? { adult: true } : {}), t: { 'pt-PT': pt, en, es } });
const g = (id: string, type: ChallengeType, pt: string, en: string, es: string): ChallengeItem => ({ ...c(id, type, pt, en, es), group: true });

export const CHALLENGES: ChallengeItem[] = [
  // ---------- cantar ----------
  c('sing01', 'sing', 'Canta os parabéns como se fosses um cantor de ópera.', 'Sing “Happy Birthday” like an opera singer.', 'Canta el cumpleaños feliz como si fueras cantante de ópera.'),
  c('sing02', 'sing', 'Canta o refrão de uma canção que toda a gente conheça, mas só com «lá lá lá». Os outros têm de adivinhar qual é.', 'Sing the chorus of a song everyone knows using only “la la la”. The others must guess it.', 'Canta el estribillo de una canción que todos conozcan solo con «la la la». Los demás tienen que adivinarla.'),
  c('sing03', 'sing', 'Canta o que jantaste ontem como se fosse uma balada romântica.', 'Sing what you had for dinner yesterday as a romantic ballad.', 'Canta lo que cenaste ayer como si fuera una balada romántica.'),
  c('sing04', 'sing', 'Faz um rap de 15 segundos sobre a pessoa à tua direita. Só elogios!', 'Do a 15-second rap about the person on your right. Compliments only!', 'Haz un rap de 15 segundos sobre la persona a tu derecha. ¡Solo piropos!'),
  c('sing05', 'sing', 'Canta uma canção de embalar para o comando da televisão.', 'Sing a lullaby to the TV remote.', 'Cántale una nana al mando de la tele.'),
  c('sing06', 'sing', 'Canta o hino da tua equipa (ou inventa um) com a mão no peito.', 'Sing your team’s anthem (or make one up) with your hand on your heart.', 'Canta el himno de tu equipo (o invéntate uno) con la mano en el pecho.'),
  c('sing07', 'sing', 'Canta uma canção de Natal em versão heavy metal.', 'Sing a Christmas song as heavy metal.', 'Canta un villancico en versión heavy metal.'),
  c('sing08', 'sing', 'Inventa e canta o jingle de um anúncio a esta festa.', 'Make up and sing a jingle advertising this party.', 'Invéntate y canta la sintonía de un anuncio de esta fiesta.'),
  // ---------- mímica ----------
  c('mime01', 'mime', 'Sem falar, mostra que estás a montar um móvel sem instruções.', 'Without speaking, show that you are assembling furniture with no instructions.', 'Sin hablar, muestra que estás montando un mueble sin instrucciones.'),
  c('mime02', 'mime', 'Faz a mímica de um animal à tua escolha até alguém adivinhar.', 'Mime an animal of your choice until someone guesses it.', 'Haz la mímica de un animal a tu elección hasta que alguien lo adivine.'),
  c('mime03', 'mime', 'Sem falar, mostra que estás a tentar apanhar uma mosca muito esperta.', 'Without speaking, show that you are trying to catch a very clever fly.', 'Sin hablar, muestra que intentas atrapar una mosca muy lista.'),
  c('mime04', 'mime', 'Faz a mímica de um desporto olímpico. Os outros têm de adivinhar qual.', 'Mime an Olympic sport. The others must guess which one.', 'Haz la mímica de un deporte olímpico. Los demás tienen que adivinar cuál.'),
  c('mime05', 'mime', 'Sem falar, mostra que estás a comer um gelado que se derrete muito depressa.', 'Without speaking, show that you are eating an ice cream that melts very fast.', 'Sin hablar, muestra que te comes un helado que se derrite rapidísimo.'),
  c('mime06', 'mime', 'Faz a mímica de uma profissão até alguém adivinhar.', 'Mime a job until someone guesses it.', 'Haz la mímica de una profesión hasta que alguien la adivine.'),
  c('mime07', 'mime', 'Sem falar, mostra que estás preso dentro de uma caixa invisível.', 'Without speaking, show that you are trapped inside an invisible box.', 'Sin hablar, muestra que estás atrapado en una caja invisible.'),
  c('mime08', 'mime', 'Faz a mímica do título de um filme famoso. Os outros adivinham.', 'Mime the title of a famous film. The others guess.', 'Haz la mímica del título de una película famosa. Los demás la adivinan.'),
  // ---------- dançar ----------
  c('dance01', 'dance', 'Dança como um robô com pouca bateria durante 15 segundos.', 'Dance like a robot running low on battery for 15 seconds.', 'Baila como un robot con poca batería durante 15 segundos.'),
  c('dance02', 'dance', 'Mostra o teu melhor passo de dança de casamento.', 'Show your best wedding dance move.', 'Enseña tu mejor paso de baile de boda.'),
  c('dance03', 'dance', 'Dança ballet clássico ao som de uma música imaginária.', 'Dance classical ballet to imaginary music.', 'Baila ballet clásico al son de una música imaginaria.'),
  c('dance04', 'dance', 'Inventa uma coreografia de 10 segundos e ensina-a a outro jogador.', 'Make up a 10-second routine and teach it to another player.', 'Invéntate una coreografía de 10 segundos y enséñasela a otro jugador.'),
  c('dance05', 'dance', 'Dança como se o chão estivesse muito quente.', 'Dance as if the floor were very hot.', 'Baila como si el suelo quemara.'),
  c('dance06', 'dance', 'Dança em câmara lenta, como numa repetição de televisão.', 'Dance in slow motion, like a TV replay.', 'Baila a cámara lenta, como en una repetición de la tele.'),
  c('dance07', 'dance', 'Faz a dança da vitória de quem acabou de ganhar o campeonato.', 'Do the victory dance of someone who has just won the championship.', 'Haz el baile de la victoria de quien acaba de ganar el campeonato.'),
  // ---------- representar ----------
  c('act01', 'act', 'Apresenta a previsão do tempo para esta sala, como na televisão.', 'Present the weather forecast for this room, like on TV.', 'Presenta la previsión del tiempo de esta sala, como en la tele.'),
  c('act02', 'act', 'Finge que és guia turístico e mostra a sala aos «turistas».', 'Pretend you are a tour guide and show the room to the “tourists”.', 'Haz de guía turístico y enseña la sala a los «turistas».'),
  c('act03', 'act', 'Faz o discurso de quem acabou de ganhar um prémio de cinema.', 'Give the speech of someone who has just won a film award.', 'Da el discurso de quien acaba de ganar un premio de cine.'),
  c('act04', 'act', 'Vende um objeto que esteja ao teu alcance como se fosse a melhor invenção do século.', 'Sell an object within reach as if it were the best invention of the century.', 'Vende un objeto que tengas a mano como si fuera el mejor invento del siglo.'),
  c('act05', 'act', 'Relata, como um comentador de futebol, o que os outros jogadores estão a fazer agora.', 'Commentate, like a football commentator, on what the other players are doing right now.', 'Narra, como un comentarista de fútbol, lo que hacen ahora los demás jugadores.'),
  c('act06', 'act', 'Finge que és um chef famoso a explicar como se faz uma tosta mista.', 'Pretend you are a famous chef explaining how to make a cheese toastie.', 'Haz de chef famoso explicando cómo se hace un sándwich mixto.'),
  c('act07', 'act', 'Faz de apresentador de concurso e apresenta o jogador à tua esquerda.', 'Be a game-show host and introduce the player on your left.', 'Haz de presentador de concurso y presenta al jugador de tu izquierda.'),
  c('act08', 'act', 'Representa uma cena de filme de terror… em que o monstro é um gatinho.', 'Act out a horror film scene… where the monster is a kitten.', 'Representa una escena de película de terror… en la que el monstruo es un gatito.'),
  // ---------- sotaques e vozes ----------
  c('accent01', 'accent', 'Diz «boa noite, o jantar está servido» com três vozes diferentes.', 'Say “good evening, dinner is served” in three different voices.', 'Di «buenas noches, la cena está servida» con tres voces distintas.'),
  c('accent02', 'accent', 'Fala durante 15 segundos como um locutor de rádio da madrugada.', 'Talk for 15 seconds like a late-night radio host.', 'Habla 15 segundos como un locutor de radio de madrugada.'),
  c('accent03', 'accent', 'Conta o teu dia com voz de narrador de documentário sobre a natureza.', 'Describe your day in the voice of a nature documentary narrator.', 'Cuenta tu día con voz de narrador de documental de naturaleza.'),
  c('accent04', 'accent', 'Pede uma pizza ao telefone com voz de vilão de desenhos animados.', 'Order a pizza over the phone in a cartoon villain voice.', 'Pide una pizza por teléfono con voz de villano de dibujos animados.'),
  c('accent05', 'accent', 'Diz o alfabeto como se fosse a notícia mais dramática do ano.', 'Recite the alphabet as if it were the most dramatic news of the year.', 'Di el abecedario como si fuera la noticia más dramática del año.'),
  c('accent06', 'accent', 'Fala como um pirata até ao fim da tua vez.', 'Talk like a pirate until your turn ends.', 'Habla como un pirata hasta que acabe tu turno.'),
  c('accent07', 'accent', 'Lê a última mensagem que podes mostrar do teu telemóvel com voz de anúncio de perfume.', 'Read the last message you are happy to share from your phone in a perfume-advert voice.', 'Lee el último mensaje que puedas enseñar de tu móvil con voz de anuncio de perfume.'),
  // ---------- contar histórias ----------
  c('story01', 'story', 'Conta em 20 segundos a história de como um pinguim veio parar a esta festa.', 'In 20 seconds, tell the story of how a penguin ended up at this party.', 'Cuenta en 20 segundos cómo un pingüino acabó en esta fiesta.'),
  c('story02', 'story', 'Inventa a origem do nome de outro jogador. Quanto mais épica, melhor.', 'Make up the origin of another player’s name. The more epic, the better.', 'Invéntate el origen del nombre de otro jugador. Cuanto más épico, mejor.'),
  c('story03', 'story', 'Conta uma história com princípio, meio e fim usando só 10 palavras.', 'Tell a story with a beginning, middle and end in just 10 words.', 'Cuenta una historia con principio, nudo y desenlace usando solo 10 palabras.'),
  c('story04', 'story', 'Conta a tua viagem de sonho como se já a tivesses feito.', 'Describe your dream trip as if you had already taken it.', 'Cuenta el viaje de tus sueños como si ya lo hubieras hecho.'),
  c('story05', 'story', 'Explica porque é que as segundas-feiras deviam ser proibidas, como um advogado em tribunal.', 'Explain why Mondays should be banned, like a lawyer in court.', 'Explica por qué habría que prohibir los lunes, como un abogado en un juicio.'),
  c('story06', 'story', 'Inventa uma lenda sobre o objeto mais próximo de ti.', 'Make up a legend about the object nearest to you.', 'Invéntate una leyenda sobre el objeto que tengas más cerca.'),
  c('story07', 'story', 'Conta o momento mais embaraçoso que estás disposto a partilhar.', 'Tell the most embarrassing moment you are willing to share.', 'Cuenta el momento más vergonzoso que estés dispuesto a compartir.', true),
  // ---------- improvisar ----------
  c('improv01', 'improv', 'Durante 15 segundos, responde a tudo o que te perguntarem sem dizer «sim» nem «não».', 'For 15 seconds, answer everything you are asked without saying “yes” or “no”.', 'Durante 15 segundos, responde a todo lo que te pregunten sin decir «sí» ni «no».'),
  c('improv02', 'improv', 'Diz cinco coisas que não se devem dizer num elevador.', 'Name five things you should not say in a lift.', 'Di cinco cosas que no se deben decir en un ascensor.'),
  c('improv03', 'improv', 'Inventa um brinde para esta noite e faz toda a gente levantar o copo.', 'Make up a toast for tonight and get everyone to raise their glass.', 'Invéntate un brindis para esta noche y haz que todos levanten la copa.'),
  c('improv04', 'improv', 'Diz o nome de 7 frutas em 10 segundos.', 'Name 7 fruits in 10 seconds.', 'Di 7 frutas en 10 segundos.'),
  c('improv05', 'improv', 'Dá um elogio diferente a cada jogador, sem repetir palavras.', 'Give each player a different compliment without repeating a word.', 'Hazle un cumplido distinto a cada jugador, sin repetir palabras.'),
  c('improv06', 'improv', 'Convence o grupo, em 20 segundos, de que és de outro planeta.', 'Convince the group, in 20 seconds, that you are from another planet.', 'Convence al grupo, en 20 segundos, de que eres de otro planeta.'),
  c('improv07', 'improv', 'Faz a tua melhor frase de engate… dirigida a uma planta ou a um candeeiro.', 'Deliver your best chat-up line… to a plant or a lamp.', 'Suelta tu mejor frase para ligar… dirigida a una planta o a una lámpara.', true),
  c('improv08', 'improv', 'Inventa um novo feriado e explica como se festeja.', 'Invent a new public holiday and explain how it is celebrated.', 'Invéntate un nuevo día festivo y explica cómo se celebra.'),
  c('improv09', 'improv', 'Conta, sem dizer nomes, o pior encontro romântico que estás disposto a partilhar.', 'Without naming anyone, tell the worst date you are willing to share.', 'Cuenta, sin decir nombres, la peor cita que estés dispuesto a compartir.', true),
  // ---------- em grupo: quem está na vez lidera, toda a gente entra ----------
  g('grp01', 'sing', 'És o maestro: põe o grupo inteiro a cantar o refrão de uma canção conhecida, primeiro baixinho e depois bem alto.', 'You are the conductor: get the whole group singing the chorus of a famous song, first softly and then loudly.', 'Eres el director: haz que todo el grupo cante el estribillo de una canción conocida, primero bajito y luego bien alto.'),
  g('grp02', 'dance', 'Inventa um passo de dança, ensina-o ao grupo e no fim dançam todos juntos dez segundos.', 'Invent a dance move, teach it to the group and then everyone dances it together for ten seconds.', 'Invéntate un paso de baile, enséñaselo al grupo y al final bailad todos juntos diez segundos.'),
  g('grp03', 'mime', 'Sem falar, organiza o grupo para uma fotografia de família num casamento muito formal.', 'Without speaking, arrange the group for a family photo at a very formal wedding.', 'Sin hablar, coloca al grupo para una foto de familia en una boda muy formal.'),
  g('grp04', 'act', 'Realiza uma cena de filme de ação em câmara lenta: dá um papel a cada pessoa do grupo.', 'Direct a slow-motion action movie scene: give everyone in the group a role.', 'Dirige una escena de película de acción a cámara lenta: dale un papel a cada persona del grupo.'),
  g('grp05', 'story', 'Começa uma história com uma frase; cada pessoa do grupo acrescenta uma frase e tu fechas a história.', 'Start a story with one sentence; everyone in the group adds a sentence and you finish it.', 'Empieza una historia con una frase; cada persona del grupo añade una frase y tú la terminas.'),
  g('grp06', 'accent', 'Põe o grupo a dizer «bom dia», um a seguir ao outro, cada um num sotaque diferente, sem ninguém se rir.', 'Get the group to say “good morning” one after another, each in a different accent, without anyone laughing.', 'Haz que el grupo diga «buenos días» uno detrás de otro, cada uno con un acento distinto, sin que nadie se ría.'),
  g('grp07', 'mime', 'Sem falar, põe o grupo a formar um animal gigante: uns são as patas, outros a cabeça, outros a cauda.', 'Without speaking, get the group to form a giant animal: some are legs, some the head, some the tail.', 'Sin hablar, haz que el grupo forme un animal gigante: unos son las patas, otros la cabeza, otros la cola.'),
  g('grp08', 'act', 'O grupo é o público num jogo de futebol nos últimos segundos; tu és o relator e eles reagem a tudo o que contas.', 'The group is the crowd at a football match in the final seconds; you are the commentator and they react to everything.', 'El grupo es el público de un partido de fútbol en los últimos segundos; tú eres el narrador y ellos reaccionan a todo.'),
  g('grp09', 'dance', 'Faz uma onda de estádio com o grupo três vezes seguidas, cada vez mais depressa.', 'Do a stadium wave with the group three times in a row, faster each time.', 'Haz una ola de estadio con el grupo tres veces seguidas, cada vez más rápido.'),
  g('grp10', 'improv', 'És guia turístico: leva o grupo numa visita guiada imaginária pela sala, com histórias inventadas sobre cada objeto.', 'You are a tour guide: take the group on an imaginary guided tour of the room, with made-up stories about each object.', 'Eres guía turístico: lleva al grupo en una visita guiada imaginaria por la sala, con historias inventadas sobre cada objeto.'),
  g('grp11', 'sing', 'Divide o grupo em dois coros: escolhes uma canção e cada coro canta um verso à vez.', 'Split the group into two choirs: pick a song and each choir sings one line in turn.', 'Divide al grupo en dos coros: elige una canción y cada coro canta un verso por turnos.'),
  g('grp12', 'story', 'Conta uma história de suspense ao grupo; sempre que disseres «bu!», toda a gente tem de dar um salto.', 'Tell the group a spooky story; every time you say “boo!”, everyone has to jump.', 'Cuenta al grupo una historia de miedo; cada vez que digas «¡bu!», todos tienen que dar un salto.'),
  // ---------- mais para adultos (só com o filtro de adultos desligado) ----------
  c('adch01', 'act', 'Mostra como entras em casa às quatro da manhã a tentar não acordar ninguém.', 'Show how you get home at four in the morning trying not to wake anyone.', 'Muestra cómo entras en casa a las cuatro de la mañana intentando no despertar a nadie.', true),
  c('adch02', 'improv', 'Faz o discurso de padrinho num casamento… e esquece-te do nome dos noivos a meio.', 'Give a best man’s wedding speech… and forget the couple’s names halfway through.', 'Da el discurso del padrino en una boda… y olvida el nombre de los novios a mitad.', true),
  c('adch03', 'story', 'Inventa, em 30 segundos, o pior primeiro encontro da história.', 'In 30 seconds, make up the worst first date in history.', 'Invéntate, en 30 segundos, la peor primera cita de la historia.', true),
  c('adch04', 'accent', 'Faz o anúncio de um perfume caríssimo com voz misteriosa e sedutora.', 'Do an ad for a very expensive perfume in a mysterious, seductive voice.', 'Haz el anuncio de un perfume carísimo con voz misteriosa y seductora.', true),
  c('adch05', 'sing', 'Canta uma serenata romântica à pessoa à tua esquerda, olhos nos olhos e sem lhe tocar.', 'Sing a romantic serenade to the person on your left, looking into their eyes and without touching them.', 'Canta una serenata romántica a la persona de tu izquierda, mirándola a los ojos y sin tocarla.', true),
  c('adch06', 'mime', 'Sem falar, mostra alguém a abrir uma garrafa de espumante pela primeira vez.', 'Without speaking, show someone opening a bottle of sparkling wine for the first time.', 'Sin hablar, muestra a alguien abriendo una botella de cava por primera vez.', true),
  c('adch07', 'dance', 'Dança como o último a sair da discoteca às seis da manhã.', 'Dance like the last person leaving the club at six in the morning.', 'Baila como el último en salir de la discoteca a las seis de la mañana.', true),
  c('adch08', 'act', 'Representa alguém a fazer um pedido de casamento num restaurante cheio… e o anel cai na sopa.', 'Act out someone proposing in a packed restaurant… and the ring falls into the soup.', 'Representa a alguien pidiendo matrimonio en un restaurante lleno… y el anillo cae en la sopa.', true),
];
