package pt.ouvaiouracha.domain.model

/** Línguas do jogo. O código é o mesmo que o servidor e os conteúdos usam. */
enum class GameLanguage(val code: String) {
    PT_PT("pt-PT"), EN("en"), ES("es");

    companion object {
        fun fromCode(code: String?): GameLanguage? = entries.firstOrNull { it.code == code }
    }
}

/** Modos de jogo. Um modo novo acrescenta-se aqui, no servidor e num módulo do motor. */
enum class GameMode(val code: String) {
    QUIZ("quiz"), CHALLENGES("challenges"), BLUFF("bluff"), WHO("who");

    companion object {
        fun fromCode(code: String?): GameMode? = entries.firstOrNull { it.code == code }
    }
}

/** Estados da sessão, validados no servidor. */
enum class GameState {
    WAITING, STARTING, PLAYING, VOTING, RESULTS, PAUSED, FINISHED, CANCELLED;

    companion object {
        fun fromCode(code: String?): GameState = entries.firstOrNull { it.name == code } ?: CANCELLED
    }
}

/** Avatares originais. O ID é o que viaja para o servidor e para a TV. */
enum class Avatar(val id: String) {
    RAIO("raio"), COMETA("cometa"), POLVO("polvo"), CACTO("cacto"), ROBO("robo"), GATA("gata"),
    COROA("coroa"), FANTASMA("fantasma"), DINO("dino"), ASTRO("astro"), PIZZA("pizza"), DISCO("disco");

    companion object {
        fun fromId(id: String?): Avatar = entries.firstOrNull { it.id == id } ?: RAIO
    }
}

data class Player(
    val uid: String,
    val name: String,
    val avatar: Avatar,
    val seat: Int,
    val isHost: Boolean,
    val connected: Boolean,
    val score: Int,
    /** Último sinal do telemóvel (ms, hora do servidor); 0 se ainda não há. */
    val lastSeen: Long = 0L,
    /** Ficou ausente por deixar de dar sinal (perdeu a rede ou fechou a app). */
    val away: Boolean = false,
)

data class GameSession(
    val id: String,
    val pin: String,
    val state: GameState,
    val hostUid: String,
    val language: GameLanguage,
    val modes: List<GameMode>,
    val maxPlayers: Int,
    val adultContent: Boolean,
    val playerCount: Int,
    /** Ronda em curso (vista pública escrita pelo servidor), ou null na sala de espera. */
    val round: Round? = null,
    /** Em pausa: o estado em que o jogo estava e o tempo que faltava. */
    val paused: Paused? = null,
    /** Prémios do fim do jogo, calculados pelo servidor (só no estado FINISHED). */
    val awards: List<Award> = emptyList(),
    /** Pontos do jogo em curso (configuráveis no servidor sem atualizar a app). */
    val points: Points = Points(),
    /** Ranking por equipas no fim do jogo (preparado para uma versão futura; vazio sem equipas). */
    val teams: List<TeamStanding> = emptyList(),
)

/** Pontos de cada jogada, tal como o servidor os definiu para este jogo. */
data class Points(
    val quiz: Int = 100, val vaiWin: Int = 200, val vaiLose: Int = -100,
    val challenge: Int = 100, val vote: Int = 50, val speed: Int = 25,
)

/** Uma equipa na classificação final (média de pontos por jogador; empates partilham o lugar). */
data class TeamStanding(val team: String, val members: List<String>, val total: Int, val average: Int, val place: Int)

/** Tipos de prémio do fim do jogo: só elogios. */
enum class AwardKind(val code: String) {
    STREAK("streak"), DAREDEVIL("daredevil"), PERFORMER("performer"), BLUFFER("bluffer"), DETECTIVE("detective");

    companion object {
        fun fromCode(code: String?): AwardKind? = entries.firstOrNull { it.code == code }
    }
}

/** Um prémio: quem o ganhou (vários, num empate) e o valor que o deu (por exemplo, 5 certas seguidas). */
data class Award(val kind: AwardKind, val uids: List<String>, val value: Int)

enum class RoundPhase(val code: String) {
    COUNTDOWN("countdown"), BET("bet"), ANSWER("answer"), SHOW("show"), TELL("tell"), VOTE("vote"), REVEAL("reveal"), OVER("over");

    companion object {
        fun fromCode(code: String?): RoundPhase? = entries.firstOrNull { it.code == code }
    }
}

/** Escolha secreta nas rondas VAI ou RACHA. */
enum class Bet(val code: String) {
    VAI("vai"), RACHA("racha");

    companion object {
        fun fromCode(code: String?): Bet? = entries.firstOrNull { it.code == code }
    }
}

/** O que um jogador fez e ganhou numa ronda, tal como o servidor o revela. */
data class PlayerResult(
    val bet: Bet?, val answer: Int?, val correct: Boolean, val delta: Int, val bonus: Int,
    /** Voto «yes» ou «no» (desafio e bluff), revelado com a ronda. */
    val vote: String? = null,
)

/** O que o servidor revela no fim da ronda. Cada modo usa os seus campos; os outros ficam com valores neutros. */
data class Reveal(
    /** Quiz: opção certa e quem foi mais rápido. */
    val correct: Int,
    val fastest: String?,
    val players: Map<String, PlayerResult>,
    /** Desafio e bluff: contagem dos votos. Desafio: se foi cumprido, ou se quem atuava passou a vez. */
    val yes: Int = 0,
    val no: Int = 0,
    val approved: Boolean = false,
    val skipped: Boolean = false,
    /** Bluff: a verdade, a explicação e quantos foram enganados. */
    val truth: Boolean? = null,
    val why: String = "",
    val fooled: Int = 0,
    /** «Quem É Que…?»: votos por jogador e os mais votados. */
    val counts: Map<String, Int> = emptyMap(),
    val top: List<String> = emptyList(),
)

/**
 * Ronda em curso. A pergunta e as opções só existem quando chega a vez; [reveal] só depois de o servidor pontuar.
 * Os tempos são da hora do servidor (ms).
 */
data class Round(
    val n: Int,
    val total: Int,
    val phase: RoundPhase,
    val deadline: Long,
    val startedAt: Long,
    val answered: List<String> = emptyList(),
    val vaiOrRacha: Boolean = false,
    val category: String = "",
    val question: String = "",
    val options: List<String> = emptyList(),
    val reveal: Reveal? = null,
    /** Modo da ronda e, nos desafios e no bluff, quem atua. */
    val mode: GameMode = GameMode.QUIZ,
    val actor: String = "",
    /** Nome do tema na língua da sala (o servidor manda-o: temas acrescentados na consola aparecem sem atualizar a app). */
    val categoryName: String = "",
    /** Desafio em grupo: quem está na vez lidera e todos entram. */
    val group: Boolean = false,
)

data class Paused(val state: GameState, val remainingMs: Long)

/** O que só este jogador vê: a sua escolha e a sua resposta na ronda [n]. */
data class MyRound(
    val n: Int, val bet: Bet?, val answer: Int?,
    /** O meu voto: «yes», «no», ou o jogador em quem votei. */
    val vote: String? = null,
    /** Bluff: a afirmação que só eu recebo, e se é verdade. */
    val text: String = "",
    val truth: Boolean? = null,
)

data class Ranked(val player: Player, val place: Int)

/** Opções escolhidas pelo anfitrião ao criar o jogo. */
data class RoomOptions(
    val language: GameLanguage,
    val modes: Set<GameMode>,
    val maxPlayers: Int,
    val adultContent: Boolean,
    /** Número de rondas escolhido pelo anfitrião; null = o habitual do servidor (8, ou 10 com vários modos). */
    val rounds: Int? = null,
)

/** Perfil local do jogador (nome e avatar), guardado no telemóvel para não ter de o escrever outra vez. */
data class Profile(val name: String, val avatar: Avatar)

/** Sala de espera vista por este telemóvel. */
data class Lobby(val session: GameSession, val players: List<Player>, val myUid: String) {
    val me: Player? get() = players.firstOrNull { it.uid == myUid }
    val amHost: Boolean get() = session.hostUid == myUid
    val canStart: Boolean get() = amHost && session.state == GameState.WAITING && missingPlayers == 0
    val missingPlayers: Int get() = (Rules.minPlayersFor(session.modes) - players.size).coerceAtLeast(0)
    /** Com 2 ou 3 jogadores o bluff e a votação escolhidos ficam de fora (a sala de espera avisa). */
    val groupModesLeftOut: Boolean get() = Rules.groupModesLeftOut(session.modes, players.size)
    val inGame: Boolean get() = session.state != GameState.WAITING && session.state != GameState.CANCELLED
    /** Estado do jogo sem contar com a pausa (o que estava a acontecer quando o anfitrião pausou). */
    val playState: GameState get() = if (session.state == GameState.PAUSED) session.paused?.state ?: GameState.PAUSED else session.state
    val ranking: List<Ranked> get() = Rules.ranking(players)
    val myPlace: Int? get() = ranking.firstOrNull { it.player.uid == myUid }?.place
}
