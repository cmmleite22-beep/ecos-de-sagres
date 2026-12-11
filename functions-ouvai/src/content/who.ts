// Perguntas do modo «Quem É Que…?», escritas à mão nas três línguas (sem tradução automática).
// São sobre os próprios jogadores e são sempre para rir com as pessoas, nunca para as rebaixar:
// nada sobre aparência, dinheiro, saúde, origem ou vida íntima de alguém em particular.
import type { Lang } from '../config.js';
import { WHO_LOTE2 } from './who-lote2.js';
import { WHO_LOTE3 } from './who-lote3.js';
import { WHO_ADULTOS } from './who-adultos.js';
import { WHO_ADULTOS_CONFISSOES } from './who-adultos-confissoes.js';

/** cat: 'confess' nas «Confissões» («Quem é que já…?»: cada um vota em quem acha que já o fez). */
export interface WhoItem { id: string; adult?: boolean; cat?: 'confess'; t: Record<Lang, string> }

const w = (id: string, pt: string, en: string, es: string, adult = false): WhoItem =>
  ({ id, ...(adult ? { adult: true } : {}), t: { 'pt-PT': pt, en, es } });
const cf = (id: string, pt: string, en: string, es: string, adult = false): WhoItem => ({ ...w(id, pt, en, es, adult), cat: 'confess' });

const BASE: WhoItem[] = [
  w('w01', 'Quem é mais provável que se perca numa viagem?', 'Who is most likely to get lost on a trip?', '¿Quién es más probable que se pierda en un viaje?'),
  w('w02', 'Quem chegaria atrasado ao próprio casamento?', 'Who would be late to their own wedding?', '¿Quién llegaría tarde a su propia boda?'),
  w('w03', 'Quem sobreviveria melhor numa ilha deserta?', 'Who would survive best on a desert island?', '¿Quién sobreviviría mejor en una isla desierta?'),
  w('w04', 'Quem adormece primeiro a ver um filme?', 'Who falls asleep first during a film?', '¿Quién se duerme antes viendo una película?'),
  w('w05', 'Quem ganharia um concurso de karaoke?', 'Who would win a karaoke contest?', '¿Quién ganaría un concurso de karaoke?'),
  w('w06', 'Quem é que fala mais ao telefone?', 'Who talks on the phone the most?', '¿Quién habla más por teléfono?'),
  w('w07', 'Quem se ria numa altura em que não se pode rir?', 'Who would burst out laughing at the worst possible moment?', '¿Quién se reiría en el peor momento posible?'),
  w('w08', 'Quem gastava primeiro o prémio da lotaria?', 'Who would spend a lottery win the fastest?', '¿Quién se gastaría antes el premio de la lotería?'),
  w('w09', 'Quem se tornava famoso na Internet sem querer?', 'Who would go viral online by accident?', '¿Quién se haría famoso en internet sin querer?'),
  w('w10', 'Quem é que nunca responde às mensagens a tempo?', 'Who never replies to messages on time?', '¿Quién no contesta nunca los mensajes a tiempo?'),
  w('w11', 'Quem daria o melhor apresentador de televisão?', 'Who would make the best TV presenter?', '¿Quién sería el mejor presentador de televisión?'),
  w('w12', 'Quem é que se esquece sempre de onde deixou as chaves?', 'Who always forgets where they left their keys?', '¿Quién se olvida siempre de dónde dejó las llaves?'),
  w('w13', 'Quem aguentava mais tempo sem telemóvel?', 'Who would last longest without a phone?', '¿Quién aguantaría más tiempo sin móvil?'),
  w('w14', 'Quem é que chora mais nos filmes?', 'Who cries the most at films?', '¿Quién llora más con las películas?'),
  w('w15', 'Quem organizava a melhor festa surpresa?', 'Who would throw the best surprise party?', '¿Quién organizaría la mejor fiesta sorpresa?'),
  w('w16', 'Quem é que se inscrevia num reality show?', 'Who would sign up for a reality show?', '¿Quién se apuntaría a un reality show?'),
  w('w17', 'Quem ganhava uma corrida até ao frigorífico?', 'Who would win a race to the fridge?', '¿Quién ganaría una carrera hasta la nevera?'),
  w('w18', 'Quem é que conta as melhores histórias?', 'Who tells the best stories?', '¿Quién cuenta las mejores historias?'),
  w('w19', 'Quem é que adotava dez animais de uma só vez?', 'Who would adopt ten pets in one go?', '¿Quién adoptaría diez animales de golpe?'),
  w('w20', 'Quem é que se perdia dentro de um centro comercial?', 'Who would get lost inside a shopping centre?', '¿Quién se perdería dentro de un centro comercial?'),
  w('w21', 'Quem seria o melhor detetive?', 'Who would make the best detective?', '¿Quién sería el mejor detective?'),
  w('w22', 'Quem é que come a última fatia sem perguntar a ninguém?', 'Who eats the last slice without asking anyone?', '¿Quién se come el último trozo sin preguntar a nadie?'),
  w('w23', 'Quem é que dança mesmo sem música?', 'Who dances even when there is no music?', '¿Quién baila aunque no haya música?'),
  w('w24', 'Quem se mudava amanhã para o outro lado do mundo?', 'Who would move to the other side of the world tomorrow?', '¿Quién se mudaría mañana a la otra punta del mundo?'),
  w('w25', 'Quem é que fica mais nervoso antes de um exame ou de uma entrevista?', 'Who gets the most nervous before an exam or an interview?', '¿Quién se pone más nervioso antes de un examen o una entrevista?'),
  w('w26', 'Quem seria o melhor chefe?', 'Who would make the best boss?', '¿Quién sería el mejor jefe?'),
  w('w27', 'Quem é que tira mais fotografias à comida?', 'Who takes the most photos of their food?', '¿Quién hace más fotos a la comida?'),
  w('w28', 'Quem ganhava um concurso de cultura geral?', 'Who would win a general knowledge quiz?', '¿Quién ganaría un concurso de cultura general?'),
  w('w29', 'Quem é que se assusta mais com filmes de terror?', 'Who gets the most scared by horror films?', '¿Quién se asusta más con las películas de terror?'),
  w('w30', 'Quem é que acorda sempre bem-disposto?', 'Who always wakes up in a good mood?', '¿Quién se levanta siempre de buen humor?'),
  w('w31', 'Quem é que negoceia melhor um desconto?', 'Who is best at haggling for a discount?', '¿Quién regatea mejor un descuento?'),
  w('w32', 'Quem escrevia um livro sobre a própria vida?', 'Who would write a book about their own life?', '¿Quién escribiría un libro sobre su propia vida?'),
  w('w33', 'Quem é que guarda melhor um segredo?', 'Who is best at keeping a secret?', '¿Quién guarda mejor un secreto?'),
  w('w34', 'Quem é que faz a mala à última hora?', 'Who packs their suitcase at the last minute?', '¿Quién hace la maleta en el último momento?'),
  w('w35', 'Quem seria o primeiro a ir viver para Marte?', 'Who would be the first to go and live on Mars?', '¿Quién sería el primero en irse a vivir a Marte?'),
  w('w36', 'Quem é que manda mensagens ao ex depois da meia-noite?', 'Who texts their ex after midnight?', '¿Quién le escribe a su ex después de medianoche?', true),
  w('w37', 'Quem é que tem a história de festa mais inconfessável?', 'Who has the party story they can least admit to?', '¿Quién tiene la historia de fiesta más inconfesable?', true),
  w('w38', 'Quem é que namoriscava para não pagar uma multa?', 'Who would flirt their way out of a fine?', '¿Quién coquetearía para librarse de una multa?', true),
  // ---------- Confissões: «Quem é que já…?» (pequenos deslizes de toda a gente, nunca segredos de alguém) ----------
  cf('cf01', 'Quem é que já fingiu estar ao telefone para não falar com alguém?', 'Who has pretended to be on the phone to avoid talking to someone?', '¿Quién ha fingido hablar por teléfono para no hablar con alguien?'),
  cf('cf02', 'Quem é que já se riu de uma piada que não percebeu?', 'Who has laughed at a joke they didn’t get?', '¿Quién se ha reído de un chiste que no entendió?'),
  cf('cf03', 'Quem é que já comeu uma coisa que caiu ao chão, com a regra dos cinco segundos?', 'Who has eaten something off the floor using the five-second rule?', '¿Quién se ha comido algo que se cayó al suelo con la regla de los cinco segundos?'),
  cf('cf04', 'Quem é que já deu um concerto inteiro no duche?', 'Who has performed a full concert in the shower?', '¿Quién ha dado un concierto entero en la ducha?'),
  cf('cf05', 'Quem é que já viu uma série inteira num só fim de semana?', 'Who has watched a whole series in a single weekend?', '¿Quién se ha visto una serie entera en un solo fin de semana?'),
  cf('cf06', 'Quem é que já mandou uma mensagem à pessoa errada?', 'Who has sent a message to the wrong person?', '¿Quién ha mandado un mensaje a la persona equivocada?'),
  cf('cf07', 'Quem é que já acenou de volta a alguém que estava a acenar a outra pessoa?', 'Who has waved back at someone who was waving at somebody else?', '¿Quién ha devuelto el saludo a alguien que saludaba a otra persona?'),
  cf('cf08', 'Quem é que já se esqueceu do nome de alguém dez segundos depois de o ouvir?', 'Who has forgotten someone’s name ten seconds after hearing it?', '¿Quién ha olvidado el nombre de alguien diez segundos después de oírlo?'),
  cf('cf09', 'Quem é que já adormeceu no autocarro ou no comboio e passou a paragem?', 'Who has fallen asleep on the bus or train and missed their stop?', '¿Quién se ha dormido en el autobús o en el tren y se ha pasado de parada?'),
  cf('cf10', 'Quem é que já fingiu que adorou um presente?', 'Who has pretended to love a present?', '¿Quién ha fingido que le encantaba un regalo?'),
  cf('cf11', 'Quem é que já procurou o telemóvel enquanto falava ao telemóvel?', 'Who has looked for their phone while talking on it?', '¿Quién ha buscado el móvil mientras hablaba por él?'),
  cf('cf12', 'Quem é que já ensaiou uma conversa importante em frente ao espelho?', 'Who has rehearsed an important conversation in front of the mirror?', '¿Quién ha ensayado una conversación importante delante del espejo?'),
  cf('cf13', 'Quem é que já tirou mais de vinte fotografias para escolher só uma?', 'Who has taken more than twenty photos just to pick one?', '¿Quién ha hecho más de veinte fotos para elegir solo una?'),
  cf('cf14', 'Quem é que já contou o final de um filme sem querer?', 'Who has accidentally spoiled the end of a film?', '¿Quién ha contado el final de una película sin querer?'),
  cf('cf15', 'Quem é que já empurrou uma porta que dizia «puxe»?', 'Who has pushed a door that said “pull”?', '¿Quién ha empujado una puerta que decía «tire»?'),
  cf('cf16', 'Quem é que já dançou sozinho em casa como se estivesse num palco?', 'Who has danced alone at home as if on stage?', '¿Quién ha bailado solo en casa como si estuviera en un escenario?'),
  cf('cf17', 'Quem é que já fingiu que sabia a letra de uma canção?', 'Who has pretended to know the lyrics of a song?', '¿Quién ha fingido saberse la letra de una canción?'),
  cf('cf18', 'Quem é que já comeu a sobremesa antes do prato principal?', 'Who has eaten dessert before the main course?', '¿Quién se ha comido el postre antes del plato principal?'),
  cf('cf19', 'Quem é que já se perdeu dentro de um centro comercial?', 'Who has got lost inside a shopping centre?', '¿Quién se ha perdido dentro de un centro comercial?'),
  cf('cf20', 'Quem é que já respondeu «estou quase a chegar» ainda em casa?', 'Who has replied “almost there” while still at home?', '¿Quién ha contestado «ya casi llego» todavía en casa?'),
  cf('cf21', 'Quem é que já foi a uma festa e disse «só mais uma» e voltou ao nascer do sol?', 'Who has said “just one more” at a party and got home at sunrise?', '¿Quién ha dicho «solo una más» en una fiesta y ha vuelto al amanecer?', true),
  cf('cf22', 'Quem é que já espreitou o perfil de um ex nas redes sociais?', 'Who has checked out an ex’s profile on social media?', '¿Quién ha cotilleado el perfil de un ex en las redes sociales?', true),
  cf('cf23', 'Quem é que já inventou uma desculpa para sair mais cedo de um encontro?', 'Who has made up an excuse to leave a date early?', '¿Quién se ha inventado una excusa para irse antes de una cita?', true),
  cf('cf24', 'Quem é que já escreveu uma declaração de amor por mensagem e apagou antes de enviar?', 'Who has typed a love confession by text and deleted it before sending?', '¿Quién ha escrito una declaración de amor por mensaje y la ha borrado antes de enviarla?', true),
  cf('cf25', 'Quem é que já dançou em cima de uma mesa numa festa?', 'Who has danced on a table at a party?', '¿Quién ha bailado encima de una mesa en una fiesta?', true),
];

/** 63 originais + 200 gerais (lote 2) + 100 Confissões (lote 3) + 300 para adultos (200 gerais + 100 Confissões). */
export const WHO: WhoItem[] = [...BASE, ...WHO_LOTE2, ...WHO_LOTE3, ...WHO_ADULTOS, ...WHO_ADULTOS_CONFISSOES];
