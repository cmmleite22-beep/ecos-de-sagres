package pt.ouvaiouracha.domain

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import pt.ouvaiouracha.domain.model.Avatar
import pt.ouvaiouracha.domain.model.GameLanguage
import pt.ouvaiouracha.domain.model.GameMode
import pt.ouvaiouracha.domain.model.GameSession
import pt.ouvaiouracha.domain.model.GameState
import pt.ouvaiouracha.domain.model.Lobby
import pt.ouvaiouracha.domain.model.Player
import pt.ouvaiouracha.domain.usecase.KeepPresence

class PresenceTest {
    private val presence = KeepPresence(StubRooms())
    private val now = 1_000_000L

    private fun p(uid: String, seen: Long, connected: Boolean = true, away: Boolean = false) =
        Player(uid, uid, Avatar.RAIO, 0, uid == "h", connected, 0, lastSeen = seen, away = away)
    private fun lobby(state: GameState, vararg players: Player) = Lobby(
        GameSession("s", "123456", state, "h", GameLanguage.PT_PT, listOf(GameMode.QUIZ), 8, false, players.size),
        players.toList(), "me",
    )

    @Test fun naSalaDeEspera_alguemSemSinalHaMaisDe70sPedeLimpeza() {
        assertTrue(presence.needsSweep(lobby(GameState.WAITING, p("me", now), p("h", now - 71_000)), now))
        assertFalse(presence.needsSweep(lobby(GameState.WAITING, p("me", now), p("h", now - 60_000)), now))
    }

    @Test fun duranteOJogoNaoPede_quemAvancaDeFaseJaVerifica() {
        assertFalse(presence.needsSweep(lobby(GameState.PLAYING, p("me", now), p("h", now - 200_000)), now))
        assertTrue(presence.needsSweep(lobby(GameState.PAUSED, p("me", now), p("h", now - 200_000)), now))
    }

    @Test fun quemJaEstaAusenteOuNuncaDeuSinalNaoContaMasEuAusentePecoParaVoltar() {
        assertFalse(presence.needsSweep(lobby(GameState.WAITING, p("me", now), p("h", now - 200_000, connected = false, away = true)), now))
        assertFalse(presence.needsSweep(lobby(GameState.WAITING, p("me", now), p("h", 0)), now))
        assertTrue(presence.needsSweep(lobby(GameState.PLAYING, p("me", now - 200_000, connected = false, away = true), p("h", now)), now))
    }
}
