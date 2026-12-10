// Perguntas do modo «Sabes ou Não Sabes?», escritas à mão nas três línguas (sem tradução automática).
// Em cada pergunta a PRIMEIRA opção é a certa; o servidor baralha as opções em cada ronda.
// Acrescentar perguntas é só acrescentar linhas aqui e publicar as funções: não é preciso atualizar a app.
import type { Lang } from '../config.js';
import { QUIZ_LOTE2 } from './quiz-lote2.js';
import { QUIZ_LOTE3 } from './quiz-lote3.js';
import { QUIZ_LOTE4 } from './quiz-lote4.js';
import { QUIZ_LOTE5 } from './quiz-lote5.js';
import { QUIZ_LOTE6 } from './quiz-lote6.js';
import { QUIZ_LOTE7 } from './quiz-lote7.js';
import { QUIZ_LOTE8 } from './quiz-lote8.js';
import { QUIZ_LOTE9 } from './quiz-lote9.js';
import { QUIZ_LOTE10 } from './quiz-lote10.js';
import { QUIZ_LOTE11 } from './quiz-lote11.js';
import { QUIZ_LOTE12 } from './quiz-lote12.js';
import { QUIZ_LOTE13 } from './quiz-lote13.js';
import { QUIZ_LOTE14 } from './quiz-lote14.js';
import { QUIZ_LOTE15 } from './quiz-lote15.js';
import { QUIZ_LOTE16 } from './quiz-lote16.js';
import { QUIZ_LOTE17 } from './quiz-lote17.js';
import { QUIZ_LOTE18 } from './quiz-lote18.js';
import { QUIZ_LOTE19 } from './quiz-lote19.js';
import { QUIZ_MORE } from './quiz-more.js';
import { QUIZ_TV } from './quiz-tv.js';

export const CATEGORIES = ['geo', 'science', 'history', 'culture', 'sport', 'food', 'tech', 'nature', 'music', 'film', 'curio', 'humor', 'tv'] as const;
export type Category = (typeof CATEGORIES)[number];

export interface QuizText { q: string; o: [string, string, string, string] }
export interface QuizItem { id: string; cat: Category; adult?: boolean; t: Record<Lang, QuizText> }

const q = (id: string, cat: Category, pt: QuizText, en: QuizText, es: QuizText): QuizItem => ({ id, cat, t: { 'pt-PT': pt, en, es } });

const BASE: QuizItem[] = [
  q('geo01', 'geo',
    { q: 'Qual é o maior oceano do mundo?', o: ['Pacífico', 'Atlântico', 'Índico', 'Ártico'] },
    { q: 'Which is the largest ocean in the world?', o: ['Pacific', 'Atlantic', 'Indian', 'Arctic'] },
    { q: '¿Cuál es el océano más grande del mundo?', o: ['Pacífico', 'Atlántico', 'Índico', 'Ártico'] }),
  q('geo02', 'geo',
    { q: 'Qual é a capital da Austrália?', o: ['Camberra', 'Sydney', 'Melbourne', 'Perth'] },
    { q: 'What is the capital of Australia?', o: ['Canberra', 'Sydney', 'Melbourne', 'Perth'] },
    { q: '¿Cuál es la capital de Australia?', o: ['Canberra', 'Sídney', 'Melbourne', 'Perth'] }),
  q('geo03', 'geo',
    { q: 'Em que continente fica o deserto do Saara?', o: ['África', 'Ásia', 'América do Sul', 'Oceânia'] },
    { q: 'On which continent is the Sahara desert?', o: ['Africa', 'Asia', 'South America', 'Oceania'] },
    { q: '¿En qué continente está el desierto del Sáhara?', o: ['África', 'Asia', 'América del Sur', 'Oceanía'] }),
  q('geo04', 'geo',
    { q: 'Qual é o país com mais habitantes da América do Sul?', o: ['Brasil', 'Argentina', 'Colômbia', 'Peru'] },
    { q: 'Which South American country has the most inhabitants?', o: ['Brazil', 'Argentina', 'Colombia', 'Peru'] },
    { q: '¿Cuál es el país más poblado de América del Sur?', o: ['Brasil', 'Argentina', 'Colombia', 'Perú'] }),
  q('geo05', 'geo',
    { q: 'Qual destas cidades fica em dois continentes?', o: ['Istambul', 'Atenas', 'Lisboa', 'Cairo'] },
    { q: 'Which of these cities lies on two continents?', o: ['Istanbul', 'Athens', 'Lisbon', 'Cairo'] },
    { q: '¿Cuál de estas ciudades está en dos continentes?', o: ['Estambul', 'Atenas', 'Lisboa', 'El Cairo'] }),
  q('geo06', 'geo',
    { q: 'Qual é a montanha mais alta do mundo?', o: ['Evereste', 'K2', 'Kilimanjaro', 'Monte Branco'] },
    { q: 'Which is the highest mountain in the world?', o: ['Everest', 'K2', 'Kilimanjaro', 'Mont Blanc'] },
    { q: '¿Cuál es la montaña más alta del mundo?', o: ['Everest', 'K2', 'Kilimanjaro', 'Mont Blanc'] }),
  q('sci01', 'science',
    { q: 'Qual é o planeta mais próximo do Sol?', o: ['Mercúrio', 'Vénus', 'Marte', 'Terra'] },
    { q: 'Which planet is closest to the Sun?', o: ['Mercury', 'Venus', 'Mars', 'Earth'] },
    { q: '¿Cuál es el planeta más cercano al Sol?', o: ['Mercurio', 'Venus', 'Marte', 'Tierra'] }),
  q('sci02', 'science',
    { q: 'Quantos ossos tem o corpo de um adulto?', o: ['206', '106', '306', '412'] },
    { q: 'How many bones does an adult human body have?', o: ['206', '106', '306', '412'] },
    { q: '¿Cuántos huesos tiene el cuerpo de un adulto?', o: ['206', '106', '306', '412'] }),
  q('sci03', 'science',
    { q: 'Que gás as plantas absorvem do ar para a fotossíntese?', o: ['Dióxido de carbono', 'Oxigénio', 'Azoto', 'Hélio'] },
    { q: 'Which gas do plants take from the air for photosynthesis?', o: ['Carbon dioxide', 'Oxygen', 'Nitrogen', 'Helium'] },
    { q: '¿Qué gas absorben las plantas del aire para la fotosíntesis?', o: ['Dióxido de carbono', 'Oxígeno', 'Nitrógeno', 'Helio'] }),
  q('sci04', 'science',
    { q: 'Qual é o símbolo químico do ouro?', o: ['Au', 'Ag', 'Or', 'Go'] },
    { q: 'What is the chemical symbol for gold?', o: ['Au', 'Ag', 'Or', 'Go'] },
    { q: '¿Cuál es el símbolo químico del oro?', o: ['Au', 'Ag', 'Or', 'Go'] }),
  q('sci05', 'science',
    { q: 'A que temperatura ferve a água ao nível do mar?', o: ['100 °C', '90 °C', '120 °C', '80 °C'] },
    { q: 'At what temperature does water boil at sea level?', o: ['100 °C', '90 °C', '120 °C', '80 °C'] },
    { q: '¿A qué temperatura hierve el agua al nivel del mar?', o: ['100 °C', '90 °C', '120 °C', '80 °C'] }),
  q('sci06', 'science',
    { q: 'Qual é o maior órgão do corpo humano?', o: ['Pele', 'Fígado', 'Pulmões', 'Intestino'] },
    { q: 'What is the largest organ of the human body?', o: ['Skin', 'Liver', 'Lungs', 'Intestine'] },
    { q: '¿Cuál es el órgano más grande del cuerpo humano?', o: ['Piel', 'Hígado', 'Pulmones', 'Intestino'] }),
  q('his01', 'history',
    { q: 'Em que ano o ser humano pisou a Lua pela primeira vez?', o: ['1969', '1959', '1975', '1981'] },
    { q: 'In which year did humans first walk on the Moon?', o: ['1969', '1959', '1975', '1981'] },
    { q: '¿En qué año pisó el ser humano la Luna por primera vez?', o: ['1969', '1959', '1975', '1981'] }),
  q('his02', 'history',
    { q: 'Que civilização construiu Machu Picchu?', o: ['Inca', 'Maia', 'Asteca', 'Egípcia'] },
    { q: 'Which civilisation built Machu Picchu?', o: ['Inca', 'Maya', 'Aztec', 'Egyptian'] },
    { q: '¿Qué civilización construyó Machu Picchu?', o: ['Inca', 'Maya', 'Azteca', 'Egipcia'] }),
  q('his03', 'history',
    { q: 'Em que ano caiu o Muro de Berlim?', o: ['1989', '1979', '1995', '1968'] },
    { q: 'In which year did the Berlin Wall fall?', o: ['1989', '1979', '1995', '1968'] },
    { q: '¿En qué año cayó el Muro de Berlín?', o: ['1989', '1979', '1995', '1968'] }),
  q('his04', 'history',
    { q: 'Quem pintou o teto da Capela Sistina?', o: ['Miguel Ângelo', 'Leonardo da Vinci', 'Rafael', 'Botticelli'] },
    { q: 'Who painted the ceiling of the Sistine Chapel?', o: ['Michelangelo', 'Leonardo da Vinci', 'Raphael', 'Botticelli'] },
    { q: '¿Quién pintó el techo de la Capilla Sixtina?', o: ['Miguel Ángel', 'Leonardo da Vinci', 'Rafael', 'Botticelli'] }),
  q('cul01', 'culture',
    { q: 'Quantas cordas tem uma guitarra clássica?', o: ['6', '4', '5', '8'] },
    { q: 'How many strings does a classical guitar have?', o: ['6', '4', '5', '8'] },
    { q: '¿Cuántas cuerdas tiene una guitarra clásica?', o: ['6', '4', '5', '8'] }),
  q('cul02', 'culture',
    { q: 'Quem escreveu «Dom Quixote»?', o: ['Miguel de Cervantes', 'Luís de Camões', 'William Shakespeare', 'Dante Alighieri'] },
    { q: 'Who wrote “Don Quixote”?', o: ['Miguel de Cervantes', 'Luís de Camões', 'William Shakespeare', 'Dante Alighieri'] },
    { q: '¿Quién escribió «Don Quijote»?', o: ['Miguel de Cervantes', 'Luís de Camões', 'William Shakespeare', 'Dante Alighieri'] }),
  q('cul03', 'culture',
    { q: 'Quais são as três cores primárias da pintura?', o: ['Vermelho, azul e amarelo', 'Verde, laranja e roxo', 'Preto, branco e cinzento', 'Rosa, azul e verde'] },
    { q: 'What are the three primary colours in painting?', o: ['Red, blue and yellow', 'Green, orange and purple', 'Black, white and grey', 'Pink, blue and green'] },
    { q: '¿Cuáles son los tres colores primarios de la pintura?', o: ['Rojo, azul y amarillo', 'Verde, naranja y morado', 'Negro, blanco y gris', 'Rosa, azul y verde'] }),
  q('cul04', 'culture',
    { q: 'Em que cidade fica o museu do Louvre?', o: ['Paris', 'Londres', 'Roma', 'Madrid'] },
    { q: 'In which city is the Louvre museum?', o: ['Paris', 'London', 'Rome', 'Madrid'] },
    { q: '¿En qué ciudad está el museo del Louvre?', o: ['París', 'Londres', 'Roma', 'Madrid'] }),
  q('spo01', 'sport',
    { q: 'Quantos jogadores tem uma equipa de futebol em campo?', o: ['11', '9', '10', '12'] },
    { q: 'How many players does a football (soccer) team have on the pitch?', o: ['11', '9', '10', '12'] },
    { q: '¿Cuántos jugadores tiene un equipo de fútbol en el campo?', o: ['11', '9', '10', '12'] }),
  q('spo02', 'sport',
    { q: 'De quantos em quantos anos se realizam os Jogos Olímpicos de verão?', o: ['4 anos', '2 anos', '3 anos', '5 anos'] },
    { q: 'How often are the Summer Olympic Games held?', o: ['Every 4 years', 'Every 2 years', 'Every 3 years', 'Every 5 years'] },
    { q: '¿Cada cuántos años se celebran los Juegos Olímpicos de verano?', o: ['4 años', '2 años', '3 años', '5 años'] }),
  q('spo03', 'sport',
    { q: 'Em que desporto se usa um volante (pena)?', o: ['Badminton', 'Ténis', 'Squash', 'Padel'] },
    { q: 'Which sport is played with a shuttlecock?', o: ['Badminton', 'Tennis', 'Squash', 'Padel'] },
    { q: '¿En qué deporte se usa un volante (pluma)?', o: ['Bádminton', 'Tenis', 'Squash', 'Pádel'] }),
  q('spo04', 'sport',
    { q: 'Que distância tem uma maratona?', o: ['Cerca de 42 km', 'Cerca de 21 km', 'Cerca de 50 km', 'Cerca de 30 km'] },
    { q: 'How long is a marathon?', o: ['About 42 km', 'About 21 km', 'About 50 km', 'About 30 km'] },
    { q: '¿Qué distancia tiene un maratón?', o: ['Unos 42 km', 'Unos 21 km', 'Unos 50 km', 'Unos 30 km'] }),
  q('foo01', 'food',
    { q: 'Qual é o ingrediente principal do guacamole?', o: ['Abacate', 'Tomate', 'Pepino', 'Ervilhas'] },
    { q: 'What is the main ingredient of guacamole?', o: ['Avocado', 'Tomato', 'Cucumber', 'Peas'] },
    { q: '¿Cuál es el ingrediente principal del guacamole?', o: ['Aguacate', 'Tomate', 'Pepino', 'Guisantes'] }),
  q('foo02', 'food',
    { q: 'De que país é originário o sushi?', o: ['Japão', 'China', 'Tailândia', 'Coreia do Sul'] },
    { q: 'Which country does sushi come from?', o: ['Japan', 'China', 'Thailand', 'South Korea'] },
    { q: '¿De qué país es originario el sushi?', o: ['Japón', 'China', 'Tailandia', 'Corea del Sur'] }),
  q('foo03', 'food',
    { q: 'De que é feito o queijo?', o: ['Leite', 'Farinha', 'Ovos', 'Azeite'] },
    { q: 'What is cheese made from?', o: ['Milk', 'Flour', 'Eggs', 'Olive oil'] },
    { q: '¿De qué está hecho el queso?', o: ['Leche', 'Harina', 'Huevos', 'Aceite de oliva'] }),
  q('tec01', 'tech',
    { q: 'O que significa «www» num endereço da Internet?', o: ['World Wide Web', 'World Web Wire', 'Wide World Window', 'Web Without Wires'] },
    { q: 'What does “www” stand for in a web address?', o: ['World Wide Web', 'World Web Wire', 'Wide World Window', 'Web Without Wires'] },
    { q: '¿Qué significa «www» en una dirección de Internet?', o: ['World Wide Web', 'World Web Wire', 'Wide World Window', 'Web Without Wires'] }),
  q('tec02', 'tech',
    { q: 'Quantos bits tem um byte?', o: ['8', '4', '16', '10'] },
    { q: 'How many bits are in a byte?', o: ['8', '4', '16', '10'] },
    { q: '¿Cuántos bits tiene un byte?', o: ['8', '4', '16', '10'] }),
  q('tec03', 'tech',
    { q: 'Que tecnologia sem fios liga auscultadores ao telemóvel?', o: ['Bluetooth', 'GPS', 'NFC', 'Infravermelhos'] },
    { q: 'Which wireless technology usually connects headphones to a phone?', o: ['Bluetooth', 'GPS', 'NFC', 'Infrared'] },
    { q: '¿Qué tecnología inalámbrica conecta los auriculares al móvil?', o: ['Bluetooth', 'GPS', 'NFC', 'Infrarrojos'] }),
  q('nat01', 'nature',
    { q: 'Qual é o animal terrestre mais rápido?', o: ['Chita', 'Leão', 'Cavalo', 'Antílope'] },
    { q: 'Which is the fastest land animal?', o: ['Cheetah', 'Lion', 'Horse', 'Antelope'] },
    { q: '¿Cuál es el animal terrestre más rápido?', o: ['Guepardo', 'León', 'Caballo', 'Antílope'] }),
  q('nat02', 'nature',
    { q: 'Quantas patas tem uma aranha?', o: ['8', '6', '10', '12'] },
    { q: 'How many legs does a spider have?', o: ['8', '6', '10', '12'] },
    { q: '¿Cuántas patas tiene una araña?', o: ['8', '6', '10', '12'] }),
  q('nat03', 'nature',
    { q: 'Qual é o maior animal do planeta?', o: ['Baleia-azul', 'Elefante-africano', 'Tubarão-baleia', 'Girafa'] },
    { q: 'Which is the largest animal on the planet?', o: ['Blue whale', 'African elephant', 'Whale shark', 'Giraffe'] },
    { q: '¿Cuál es el animal más grande del planeta?', o: ['Ballena azul', 'Elefante africano', 'Tiburón ballena', 'Jirafa'] }),
  q('nat04', 'nature',
    { q: 'Que animal é conhecido por mudar de cor para se camuflar?', o: ['Camaleão', 'Coala', 'Pinguim', 'Castor'] },
    { q: 'Which animal is known for changing colour to camouflage itself?', o: ['Chameleon', 'Koala', 'Penguin', 'Beaver'] },
    { q: '¿Qué animal es conocido por cambiar de color para camuflarse?', o: ['Camaleón', 'Koala', 'Pingüino', 'Castor'] }),
  q('nat05', 'nature',
    { q: 'Como se chama o processo em que a lagarta se torna borboleta?', o: ['Metamorfose', 'Hibernação', 'Migração', 'Polinização'] },
    { q: 'What is the process called when a caterpillar becomes a butterfly?', o: ['Metamorphosis', 'Hibernation', 'Migration', 'Pollination'] },
    { q: '¿Cómo se llama el proceso por el que la oruga se convierte en mariposa?', o: ['Metamorfosis', 'Hibernación', 'Migración', 'Polinización'] }),
  q('geo07', 'geo',
    { q: 'Qual é o rio mais comprido da Península Ibérica?', o: ['Tejo', 'Douro', 'Ebro', 'Guadiana'] },
    { q: 'Which is the longest river on the Iberian Peninsula?', o: ['Tagus', 'Douro', 'Ebro', 'Guadiana'] },
    { q: '¿Cuál es el río más largo de la península ibérica?', o: ['Tajo', 'Duero', 'Ebro', 'Guadiana'] }),
];

/** Banco completo: as perguntas da fase 3 e as acrescentadas na fase 4. */
export const QUIZ: QuizItem[] = [...BASE, ...QUIZ_MORE, ...QUIZ_LOTE2, ...QUIZ_LOTE3, ...QUIZ_LOTE4, ...QUIZ_LOTE5, ...QUIZ_LOTE6, ...QUIZ_LOTE7, ...QUIZ_LOTE8, ...QUIZ_LOTE9, ...QUIZ_LOTE10, ...QUIZ_LOTE11, ...QUIZ_LOTE12, ...QUIZ_LOTE13, ...QUIZ_LOTE14, ...QUIZ_LOTE15, ...QUIZ_LOTE16, ...QUIZ_LOTE17, ...QUIZ_LOTE18, ...QUIZ_LOTE19, ...QUIZ_TV];
