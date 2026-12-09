package pt.ouvaiouracha.domain

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Test
import pt.ouvaiouracha.domain.model.Avatar
import pt.ouvaiouracha.domain.model.ErrorReason
import pt.ouvaiouracha.domain.model.GameException
import pt.ouvaiouracha.domain.model.GameLanguage
import pt.ouvaiouracha.domain.model.GameMode
import pt.ouvaiouracha.domain.model.GameSession
import pt.ouvaiouracha.domain.model.GameState
import pt.ouvaiouracha.domain.model.Lobby
import pt.ouvaiouracha.domain.model.Paused
import pt.ouvaiouracha.domain.model.Player
import pt.ouvaiouracha.domain.model.Round
import pt.ouvaiouracha.domain.model.RoundPhase
import pt.ouvaiouracha.domain.model.Rules
import pt.ouvaiouracha.domain.usecase.AdvanceWhenDue

@OptIn(ExperimentalCoroutinesApi::class)
class GameFlowTest {
    private fun player(uid: String, seat: Int, score: Int) = Player(uid, uid, Avatar.RAIO, seat, seat == 0, true, score)

    private fun lobby(state: GameState, round: Round?, seat: Int = 0, paused: Paused? = null): Lobby {
        val session = GameSession("s1", "123456", state, "p0", GameLanguage.PT_PT, listOf(GameMode.QUIZ), 8, false, 4, round, paused)
        return Lobby(session, (0..3).map { player("p$it", it, 0) }, "p$seat")
    }

    /** Servidor de teste com relógio próprio: só aceita avançar depois do prazo, como o verdadeiro. */
    private class Rooms(val clock: () -> Long) : StubRooms() {
        val calls = mutableListOf<String>()
        var deadline = 0L
        var fail: ErrorReason? = null
        override fun serverNow() = clock()
        override suspend fun advance(sessionId: String, round: Int, phase: RoundPhase): Boolean {
            calls += "$round:${phase.code}@${clock()}"
            fail?.let { fail = null; throw GameException(it) }
            if (clock() < deadline) throw GameException(ErrorReason.TOO_EARLY)
            return true
        }
    }

    @Test fun classificacao_empatesFicamNoMesmoLugar() {
        val r = Rules.ranking(listOf(player("a", 0, 100), player("b", 1, 300), player("c", 2, 100), player("d", 3, -100)))
        assertEquals(listOf("b" to 1, "a" to 2, "c" to 2, "d" to 4), r.map { it.player.uid to it.place })
    }

    @Test fun avancar_soDepoisDoPrazoEUmaVezPorFase() = runTest {
        val rooms = Rooms { testScheduler.currentTime }.apply { deadline = 5_000 }
        val flow = MutableStateFlow<Lobby?>(lobby(GameState.STARTING, Round(0, 8, RoundPhase.COUNTDOWN, 5_000, 0)))
        val job = launch { AdvanceWhenDue(rooms)(flow) }
        advanceTimeBy(5_200)
        assertEquals("antes do prazo não se pede nada", emptyList<String>(), rooms.calls)
        advanceTimeBy(100)
        assertEquals(listOf("0:countdown@5250"), rooms.calls)
        // a mesma fase chega outra vez (alguém respondeu): não se repete o pedido
        flow.value = lobby(GameState.STARTING, Round(0, 8, RoundPhase.COUNTDOWN, 5_000, 0, answered = listOf("p1")))
        advanceTimeBy(10_000)
        assertEquals(1, rooms.calls.size)
        job.cancel()
    }

    @Test fun avancar_cadaTelemovelEsperaConsoanteOLugarEDesisteSeAFaseMudar() = runTest {
        val rooms = Rooms { testScheduler.currentTime }.apply { deadline = 20_000 }
        val flow = MutableStateFlow<Lobby?>(lobby(GameState.PLAYING, Round(1, 8, RoundPhase.ANSWER, 20_000, 0), seat = 3))
        val job = launch { AdvanceWhenDue(rooms)(flow) }
        advanceTimeBy(20_500)
        assertEquals("o lugar 3 espera mais 600 ms", emptyList<String>(), rooms.calls)
        // entretanto outro telemóvel avançou: o servidor já revelou a ronda
        flow.value = lobby(GameState.RESULTS, Round(1, 8, RoundPhase.REVEAL, 30_500, 20_500), seat = 3)
        rooms.deadline = 30_500
        advanceTimeBy(1_000)
        assertEquals(emptyList<String>(), rooms.calls)
        advanceTimeBy(10_000)
        assertEquals(listOf("1:reveal@31350"), rooms.calls)
        job.cancel()
    }

    @Test fun avancar_relogioAdiantadoOuSemRedeTentaOutraVez() = runTest {
        val rooms = Rooms { testScheduler.currentTime }.apply { deadline = 6_000; fail = ErrorReason.NETWORK }
        // este telemóvel julga que o prazo é aos 5 s; o servidor diz 6 s
        val flow = MutableStateFlow<Lobby?>(lobby(GameState.PLAYING, Round(2, 8, RoundPhase.ANSWER, 5_000, 0)))
        val job = launch { AdvanceWhenDue(rooms)(flow) }
        advanceTimeBy(9_000)
        assertEquals(listOf("2:answer@5250", "2:answer@7250"), rooms.calls)
        job.cancel()
    }

    @Test fun avancar_emPausaEDepoisDoFimNaoPedeNada() = runTest {
        val rooms = Rooms { testScheduler.currentTime }
        val round = Round(4, 8, RoundPhase.ANSWER, 1_000, 0)
        val flow = MutableStateFlow<Lobby?>(lobby(GameState.PAUSED, round, paused = Paused(GameState.PLAYING, 500)))
        val job = launch { AdvanceWhenDue(rooms)(flow) }
        advanceTimeBy(60_000)
        flow.value = lobby(GameState.FINISHED, Round(8, 8, RoundPhase.OVER, 1_000, 1_000))
        advanceTimeBy(60_000)
        flow.value = null
        runCurrent()
        assertEquals(emptyList<String>(), rooms.calls)
        job.cancel()
    }
}
