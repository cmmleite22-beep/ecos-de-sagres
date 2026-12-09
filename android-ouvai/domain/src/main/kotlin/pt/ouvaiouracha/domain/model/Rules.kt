package pt.ouvaiouracha.domain.model

import java.text.Normalizer

/** As mesmas regras que o servidor aplica, para avisar o jogador logo ao escrever (o servidor volta a validar tudo). */
object Rules {
    /** Com 2 ou 3 jogadores só se jogam o quiz e os desafios. */
    const val MIN_PLAYERS = 2
    /** Bluff e «Quem É Que…?» vivem da votação da sala: só entram com pelo menos 4 jogadores. */
    const val GROUP_MIN_PLAYERS = 4
    val GROUP_MODES: Set<GameMode> = setOf(GameMode.BLUFF, GameMode.WHO)
    /** Lotação mínima que o anfitrião pode escolher ao criar a sala. */
    const val ROOM_MIN_PLAYERS = 4
    const val MAX_PLAYERS = 10
    /** Rondas que o anfitrião pode escolher (o servidor aceita de 3 a 20). */
    const val MIN_ROUNDS = 3
    const val MAX_ROUNDS = 20
    val ROUND_CHOICES: List<Int> = listOf(5, 8, 10, 15, 20)
    const val DEFAULT_ROUNDS = 10
    const val NAME_MAX = 16
    const val PIN_LENGTH = 6

    private val control = Regex("[\\u0000-\\u001f\\u007f-\\u009f\\u200b-\\u200f\\u2028-\\u202e\\u2066-\\u2069]")
    private val spaces = Regex("\\s+")

    /** Devolve o nome limpo, ou null se for inválido. */
    fun cleanName(raw: String): String? {
        val name = raw.replace(control, "").replace(spaces, " ").trim()
        val length = name.codePointCount(0, name.length)
        return if (length in 1..NAME_MAX) name else null
    }

    fun nameKey(name: String): String =
        Normalizer.normalize(name, Normalizer.Form.NFD).replace(Regex("\\p{Mn}+"), "").lowercase()

    /** Aceita "123 456" ou "123456"; devolve só os 6 algarismos, ou null. */
    fun parsePin(raw: String): String? {
        val digits = raw.filter { it.isDigit() }
        return if (digits.length == PIN_LENGTH) digits else null
    }

    /**
     * Lê o PIN de um código QR da TV: o endereço https://…/ouvai/entrar/?pin=123456 (ou só o número).
     * Recusa endereços de outros sítios, para um QR qualquer não meter o jogador noutra sala.
     */
    fun pinFromQr(text: String, allowedHosts: Set<String>): String? {
        val trimmed = text.trim()
        parsePin(trimmed)?.let { if (trimmed.all { c -> c.isDigit() || c == ' ' }) return it }
        val match = Regex("^https://([^/?#]+)/ouvai/entrar/?\\?(?:.*&)?pin=(\\d{6})(?:&.*)?$").find(trimmed) ?: return null
        val host = match.groupValues[1].lowercase()
        return if (host in allowedHosts) match.groupValues[2] else null
    }

    fun isValidMaxPlayers(n: Int) = n in ROOM_MIN_PLAYERS..MAX_PLAYERS

    fun isValidRounds(n: Int?) = n == null || n in MIN_ROUNDS..MAX_ROUNDS

    /** Jogadores precisos para começar com estes modos: 2 se houver quiz ou desafios, senão 4 (como no servidor). */
    fun minPlayersFor(modes: Collection<GameMode>): Int =
        if (modes.any { it !in GROUP_MODES }) MIN_PLAYERS else GROUP_MIN_PLAYERS

    /** O anfitrião escolheu bluff ou votação mas a sala ainda não tem 4: esses modos ficam de fora deste jogo. */
    fun groupModesLeftOut(modes: Collection<GameMode>, count: Int): Boolean =
        count < GROUP_MIN_PLAYERS && count >= minPlayersFor(modes) && modes.any { it in GROUP_MODES }

    /** Modos que o motor do servidor sabe jogar (desde a fase 4, todos). */
    val PLAYABLE_MODES: Set<GameMode> = GameMode.entries.toSet()

    /** Classificação: mais pontos primeiro; quem tem os mesmos pontos fica no mesmo lugar. */
    fun ranking(players: List<Player>): List<Ranked> {
        val sorted = players.sortedWith(compareByDescending<Player> { it.score }.thenBy { it.seat })
        val out = ArrayList<Ranked>(sorted.size)
        sorted.forEachIndexed { i, p ->
            val prev = out.lastOrNull()
            out += Ranked(p, if (prev != null && prev.player.score == p.score) prev.place else i + 1)
        }
        return out
    }
}
