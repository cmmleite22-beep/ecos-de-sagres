package pt.ouvaiouracha.domain.model

/** Lugar antes e depois de uma ronda, e os pontos que o jogador tinha antes dela. */
data class Move(val before: Int, val after: Int, val prevScore: Int) {
    val up: Boolean get() = after < before
    val down: Boolean get() = after > before
}

/** O que o telemóvel faz sentir em cada ecrã novo do jogo (a TV é que tem o som: dez telemóveis a tocar era barulho). */
enum class Buzz { TURN, STAGE, WON, LOST, CELEBRATE }

/** Encenação do jogo, igual à da TV e do comando web: quem subiu na classificação e quando vibrar. */
object Feel {
    /** Quem subiu e quem desceu de lugar com os pontos desta ronda ([deltas]: pontos ganhos ou perdidos por jogador). */
    fun movement(players: List<Player>, deltas: Map<String, Int>): Map<String, Move> {
        val before = Rules.ranking(players.map { it.copy(score = it.score - (deltas[it.uid] ?: 0)) }).associate { it.player.uid to it.place }
        // se estavam todos empatados (por exemplo, a zero na 1.ª ronda) a classificação só agora se forma: ninguém subiu nem desceu
        val fresh = players.map { it.score - (deltas[it.uid] ?: 0) }.distinct().size <= 1
        return Rules.ranking(players).associate { (p, place) ->
            p.uid to Move(if (fresh) place else before.getValue(p.uid), place, p.score - (deltas[p.uid] ?: 0))
        }
    }

    fun movement(players: List<Player>, round: Round?): Map<String, Move> {
        val reveal = round?.reveal ?: return emptyMap()
        return movement(players, reveal.players.mapValues { it.value.delta })
    }

    /** Vibração para o ecrã novo: um toque quando é a minha vez, e um resumo de como me correu a ronda. */
    fun buzzFor(lobby: Lobby): Buzz? {
        val state = lobby.session.state
        if (state == GameState.FINISHED) return Buzz.CELEBRATE
        if (state == GameState.PAUSED || state == GameState.WAITING || state == GameState.CANCELLED) return null
        val r = lobby.session.round ?: return null
        val me = lobby.myUid
        return when (r.phase) {
            RoundPhase.REVEAL -> {
                val delta = r.reveal?.players?.get(me)?.delta ?: 0
                if (delta > 0) Buzz.WON else if (delta < 0) Buzz.LOST else null
            }
            RoundPhase.ANSWER, RoundPhase.BET -> if (r.mode == GameMode.CHALLENGES && r.actor != me) null else Buzz.TURN
            RoundPhase.SHOW, RoundPhase.TELL -> if (r.actor == me) Buzz.STAGE else null
            RoundPhase.VOTE -> if (r.mode != GameMode.WHO && r.actor == me) null else Buzz.TURN
            else -> null
        }
    }
}
