# Ou Vai, Ou Racha: acrescentar e corrigir conteúdos

As perguntas, os desafios, as afirmações de bluff e as perguntas «Quem É Que…?» vivem no **Firestore** do projeto
`risca-e-arrisca`. Acrescentar, corrigir ou desligar um conteúdo faz-se na consola do Firebase e entra no jogo
**em menos de 5 minutos**, sem publicar código nem atualizar a app.

Consola: Firebase › risca-e-arrisca › Firestore Database › Dados.

## Coleções

| Coleção | O que tem |
|---|---|
| `ovr_content_quiz` | Perguntas do «Sabes ou Não Sabes?» |
| `ovr_content_challenges` | Desafios do «Faz-te à Vida!» |
| `ovr_content_bluff` | Afirmações do «Papo ou Verdade?» |
| `ovr_content_who` | Perguntas do «Quem É Que…?» |
| `ovr_content_categories` | Nomes dos temas do quiz e dos tipos de desafio nas três línguas |

O **id do documento** é o id do conteúdo (letras, algarismos, `-` e `_`; por exemplo `geo111` ou `natal01`).
As **traduções** ficam dentro de cada documento, no mapa `t`, com uma chave por língua: `pt-PT`, `en` e `es`.
Para acrescentar uma língua no futuro basta acrescentar essa chave aos conteúdos (e à lista `LANGS` do servidor).

Os telemóveis e a TV não conseguem ler estas coleções (as regras recusam): a resposta certa só sai do servidor
no momento da revelação.

## Campos

**Pergunta de quiz** (`ovr_content_quiz`):

- `cat` (texto): tema, um dos ids de `ovr_content_categories` (por exemplo `geo`, `music`, `film`).
- `t` (mapa): para cada língua, um mapa com `q` (a pergunta) e `o` (lista de **4** opções diferentes).
  **A primeira opção é a certa**; o servidor baralha as opções em cada ronda.
- `adult` (booleano, opcional): `true` só aparece quando o anfitrião liga os conteúdos para adultos.
- `active` (booleano): `false` desliga o conteúdo sem o apagar.

**Desafio** (`ovr_content_challenges`): `type` (`sing`, `mime`, `dance`, `act`, `accent`, `story` ou `improv`),
`t` (mapa com o texto em cada língua), `adult`, `active` e `group` (booleano, opcional: `true` num **desafio em
grupo**, em que quem está na vez lidera e toda a gente entra; a app e a TV mostram «Em grupo» e os outros votam se o
líder conseguiu pôr o grupo a fazê-lo).

**Bluff** (`ovr_content_bluff`): `truth` (booleano: a afirmação é verdadeira?), `t` (para cada língua, um mapa com
`s`, a afirmação, e `why`, a explicação que aparece na revelação), `adult` e `active`.

**Quem É Que…?** (`ovr_content_who`): `t` (mapa com a pergunta em cada língua), `adult`, `active` e `cat`
(opcional: `confess` para as **Confissões**, perguntas «Quem é que já…?» em que cada um vota em quem acha que já o
fez; sem `cat` é uma pergunta normal).

**Tema** (`ovr_content_categories`): `t` (nome em cada língua, até 40 caracteres), `kind` (`quiz`, `challenge` ou
`who`, só informativo) e `active`. Um tema novo tem de existir aqui antes de ser usado numa pergunta. O servidor manda
o nome do tema na língua da sala em cada ronda, por isso **um tema novo aparece logo com o nome certo** na app e na TV,
sem atualizar nada. Temas do código: os 12 de sempre mais `tv` (Televisão); `confess` (Confissões) é do «Quem É Que…?».

## Pontuação (`ovr_config/scoring`)

Os pontos de cada jogada estão no documento `ovr_config/scoring`, criado pelo servidor com os valores habituais:

| Campo | O que é | Habitual |
| --- | --- | --- |
| `correct` / `wrong` | quiz: resposta certa / errada | 100 / 0 |
| `vaiCorrect` / `vaiWrong` | VAI ou RACHA: disse VAI e acertou (ou cumpriu) / falhou | 200 / −100 |
| `challengeDone` | desafio cumprido; bluff de quem enganou a maioria | 100 |
| `voteWon` | voto certo no bluff e no «Quem É Que…?» | 50 |
| `speedBonus` | bónus do mais rápido a acertar no quiz | 25 |

Cada valor tem de ser um número inteiro entre −1000 e 1000; um campo inválido ou em falta fica com o habitual.
A mudança vale para os jogos que começarem a seguir (até 5 minutos, por causa da cache): **um jogo a decorrer
mantém os pontos com que começou**. A app (a partir desta versão) e a TV mostram nos botões do VAI os pontos do jogo.
O ecrã de Regras da app continua a mostrar os valores habituais.

## Ranking por equipas (preparado para uma versão futura)

Hoje nenhum ecrã escolhe equipas. O servidor já sabe fazer a classificação: se os jogadores tiverem no seu documento
(`ovr_sessions/<sala>/players/<jogador>`) um campo `team` (código curto, por exemplo `azul`), no fim do jogo a sessão
recebe `teams`, com cada equipa, os seus membros, o total, a média por jogador e o lugar. Ordena-se pela média, porque
as equipas podem ter tamanhos diferentes; empates partilham o lugar. A app já lê este campo.

## Regras de validação

O servidor verifica cada documento e deixa de fora (e regista nos registos das funções) o que estiver incompleto:
falta uma das três línguas, uma pergunta sem exatamente 4 opções diferentes, um tema que não existe, um tipo de
desafio desconhecido, ou textos vazios ou demasiado longos.

## Conteúdos do código

Os conteúdos escritos no código (`functions-ouvai/src/content`) servem de **semente**: na primeira vez, o servidor
criou-os no Firestore (com `source: "semente"`). Quando o código traz conteúdos novos, aumenta-se `SEED_VERSION`
em `functions-ouvai/src/library.ts` e o servidor cria no Firestore apenas os que faltam. **Nunca altera nem apaga**
o que já está no Firestore, por isso as correções feitas na consola ganham sempre.

Se o Firestore não responder, o jogo usa os conteúdos do código, para nunca ficar sem perguntas.

## Cuidados com o conteúdo

Escrito à mão em cada língua (sem tradução automática), original, e nada perigoso, humilhante ou discriminatório.
Nas perguntas de quiz, evitar factos que possam mudar com o tempo (recordes, «o mais recente», etc.).
