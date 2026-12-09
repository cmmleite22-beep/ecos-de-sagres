// Perguntas do modo «Quem É Que…?», escritas à mão nas três línguas (sem tradução automática).
// São sobre os próprios jogadores e são sempre para rir com as pessoas, nunca para as rebaixar:
// nada sobre aparência, dinheiro, saúde, origem ou vida íntima de alguém em particular.
import type { Lang } from '../config.js';

export interface WhoItem { id: string; adult?: boolean; t: Record<Lang, string> }

const w = (id: string, pt: string, en: string, es: string, adult = false): WhoItem =>
  ({ id, ...(adult ? { adult: true } : {}), t: { 'pt-PT': pt, en, es } });

export const WHO: WhoItem[] = [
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
];
