package pt.ouvaiouracha.domain

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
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

    /** O ciclo completo: dá sinal ao entrar e de [beatMs] em [beatMs]; quando a sala mostra alguém parado, pede a limpeza uma vez. */
    @OptIn(kotlinx.coroutines.ExperimentalCoroutinesApi::class)
    @Test fun ciclo_daSinalEPedeLimpezaQuandoVeAlguemParado() = runTest {
        var clock = now
        val beats = mutableListOf<String>(); val sweeps = mutableListOf<String>()
        val rooms = object : StubRooms() {
            override suspend fun beat(sessionId: String) { beats += sessionId }
            override suspend fun sweep(sessionId: String) { sweeps += sessionId }
            override fun serverNow() = clock
        }
        val lobbies = MutableStateFlow<Lobby?>(lobby(GameState.WAITING, p("me", now), p("h", now)))
        val job = launch { KeepPresence(rooms, beatMs = 25_000).invoke(lobbies) }
        runCurrent()
        assertEquals(listOf("s"), beats)
        assertEquals(emptyList<String>(), sweeps)
        // o anfitrião desligou o telemóvel; os outros continuam a dar sinal e a sala muda
        clock = now + 80_000
        lobbies.value = lobby(GameState.WAITING, p("me", now + 80_000), p("h", now))
        runCurrent()
        assertEquals(listOf("s"), sweeps)
        // a mesma sala outra vez não volta a pedir antes de 20 s
        lobbies.value = lobby(GameState.WAITING, p("me", now + 80_001), p("h", now))
        runCurrent()
        assertEquals(1, sweeps.size)
        advanceTimeBy(25_001)
        assertEquals(2, beats.size)
        job.cancel()
    }
}
