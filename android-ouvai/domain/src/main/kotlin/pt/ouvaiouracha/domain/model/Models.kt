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
)

enum class RoundPhase(val code: String) {
    COUNTDOWN("countdown"), BET("bet"), ANSWER("answer"), REVEAL("reveal"), OVER("over");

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
data class PlayerResult(val bet: Bet?, val answer: Int?, val correct: Boolean, val delta: Int, val bonus: Int)

data class Reveal(val correct: Int, val fastest: String?, val players: Map<String, PlayerResult>)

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
)

data class Paused(val state: GameState, val remainingMs: Long)

/** O que só este jogador vê: a sua escolha e a sua resposta na ronda [n]. */
data class MyRound(val n: Int, val bet: Bet?, val answer: Int?)

data class Ranked(val player: Player, val place: Int)

/** Opções escolhidas pelo anfitrião ao criar o jogo. */
data class RoomOptions(
    val language: GameLanguage,
    val modes: Set<GameMode>,
    val maxPlayers: Int,
    val adultContent: Boolean,
)

/** Perfil local do jogador (nome e avatar), guardado no telemóvel para não ter de o escrever outra vez. */
data class Profile(val name: String, val avatar: Avatar)

/** Sala de espera vista por este telemóvel. */
data class Lobby(val session: GameSession, val players: List<Player>, val myUid: String) {
    val me: Player? get() = players.firstOrNull { it.uid == myUid }
    val amHost: Boolean get() = session.hostUid == myUid
    val canStart: Boolean get() = amHost && session.state == GameState.WAITING && players.size >= Rules.MIN_PLAYERS
    val missingPlayers: Int get() = (Rules.MIN_PLAYERS - players.size).coerceAtLeast(0)
    val inGame: Boolean get() = session.state != GameState.WAITING && session.state != GameState.CANCELLED
    /** Estado do jogo sem contar com a pausa (o que estava a acontecer quando o anfitrião pausou). */
    val playState: GameState get() = if (session.state == GameState.PAUSED) session.paused?.state ?: GameState.PAUSED else session.state
    val ranking: List<Ranked> get() = Rules.ranking(players)
    val myPlace: Int? get() = ranking.firstOrNull { it.player.uid == myUid }?.place
}
