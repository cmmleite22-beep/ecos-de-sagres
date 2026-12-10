package pt.ouvaiouracha.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import pt.ouvaiouracha.domain.model.Avatar
import pt.ouvaiouracha.domain.model.Bet
import pt.ouvaiouracha.domain.model.Buzz
import pt.ouvaiouracha.domain.model.Feel
import pt.ouvaiouracha.domain.model.GameLanguage
import pt.ouvaiouracha.domain.model.GameMode
import pt.ouvaiouracha.domain.model.GameSession
import pt.ouvaiouracha.domain.model.GameState
import pt.ouvaiouracha.domain.model.Lobby
import pt.ouvaiouracha.domain.model.Move
import pt.ouvaiouracha.domain.model.Player
import pt.ouvaiouracha.domain.model.PlayerResult
import pt.ouvaiouracha.domain.model.Reveal
import pt.ouvaiouracha.domain.model.Round
import pt.ouvaiouracha.domain.model.RoundPhase
import pt.ouvaiouracha.domain.model.Sfx

class FeelTest {
    private fun p(uid: String, seat: Int, score: Int) = Player(uid, uid, Avatar.RAIO, seat, seat == 0, true, score)

    @Test fun classificacao_quemSobeEQuemDesce() {
        // antes: Ana 300, Bruno 200, Carla 100; nesta ronda Carla +250 e Ana −100
        val m = Feel.movement(listOf(p("ana", 0, 200), p("bruno", 1, 200), p("carla", 2, 350)), mapOf("ana" to -100, "carla" to 250))
        assertEquals(Move(3, 1, 100), m["carla"])
        assertEquals(Move(1, 2, 300), m["ana"])
        assertEquals(Move(2, 2, 200), m["bruno"])
        assertTrue(m.getValue("carla").up)
        assertTrue(m.getValue("ana").down)
    }

    @Test fun classificacao_semPontosNinguemMexe() {
        val m = Feel.movement(listOf(p("a", 0, 100), p("b", 1, 100), p("c", 2, 0)), emptyMap())
        assertTrue(m.values.none { it.up || it.down })
        assertEquals(1, m.getValue("b").after) // empate: mesmo lugar
    }

    @Test fun classificacao_primeiraRondaSemSetas() {
        // todos a zero antes da ronda: a classificação só agora se forma
        val m = Feel.movement(listOf(p("a", 0, 125), p("b", 1, 100), p("c", 2, 0)), mapOf("a" to 125, "b" to 100))
        assertTrue(m.values.none { it.up || it.down })
        assertEquals(0, m.getValue("a").prevScore)
    }

    private fun lobby(state: GameState, round: Round?, me: String = "me") = Lobby(
        GameSession(id = "s", pin = "123456", state = state, hostUid = "h", language = GameLanguage.PT_PT, modes = listOf(GameMode.QUIZ),
            maxPlayers = 8, adultContent = false, playerCount = 4, round = round),
        emptyList(), me,
    )
    private fun round(phase: RoundPhase, mode: GameMode = GameMode.QUIZ, actor: String = "", delta: Int? = null) =
        Round(1, 8, phase, 0, 0, mode = mode, actor = actor,
            reveal = delta?.let { Reveal(0, null, mapOf("me" to PlayerResult(null, 0, it > 0, it, 0))) })

    @Test fun vibra_quandoEPrecisoEscolherOuResponder() {
        assertEquals(Buzz.TURN, Feel.buzzFor(lobby(GameState.PLAYING, round(RoundPhase.ANSWER))))
        assertEquals(Buzz.TURN, Feel.buzzFor(lobby(GameState.PLAYING, round(RoundPhase.BET))))
    }

    @Test fun vibra_noDesafioSoParaQuemAtua() {
        assertNull(Feel.buzzFor(lobby(GameState.PLAYING, round(RoundPhase.BET, GameMode.CHALLENGES, actor = "outro"))))
        assertEquals(Buzz.STAGE, Feel.buzzFor(lobby(GameState.PLAYING, round(RoundPhase.SHOW, GameMode.CHALLENGES, actor = "me"))))
        assertNull(Feel.buzzFor(lobby(GameState.VOTING, round(RoundPhase.VOTE, GameMode.CHALLENGES, actor = "me"))))
        assertEquals(Buzz.TURN, Feel.buzzFor(lobby(GameState.VOTING, round(RoundPhase.VOTE, GameMode.WHO))))
    }

    @Test fun vibra_naRevelacaoConformeOsPontos() {
        assertEquals(Buzz.WON, Feel.buzzFor(lobby(GameState.RESULTS, round(RoundPhase.REVEAL, delta = 125))))
        assertEquals(Buzz.LOST, Feel.buzzFor(lobby(GameState.RESULTS, round(RoundPhase.REVEAL, delta = -100))))
        assertNull(Feel.buzzFor(lobby(GameState.RESULTS, round(RoundPhase.REVEAL, delta = 0))))
    }

    @Test fun som_nosMesmosMomentosDaVibracao() {
        assertEquals(Sfx.TURN, Feel.soundFor(lobby(GameState.PLAYING, round(RoundPhase.ANSWER))))
        assertEquals(Sfx.TURN, Feel.soundFor(lobby(GameState.PLAYING, round(RoundPhase.SHOW, GameMode.CHALLENGES, actor = "me"))))
        assertEquals(Sfx.CORRECT, Feel.soundFor(lobby(GameState.RESULTS, round(RoundPhase.REVEAL, delta = 125))))
        assertEquals(Sfx.WRONG, Feel.soundFor(lobby(GameState.RESULTS, round(RoundPhase.REVEAL, delta = -100))))
        assertNull(Feel.soundFor(lobby(GameState.RESULTS, round(RoundPhase.REVEAL, delta = 0))))
        assertNull(Feel.soundFor(lobby(GameState.PAUSED, round(RoundPhase.ANSWER))))
        assertEquals(Sfx.WIN, Feel.soundFor(lobby(GameState.FINISHED, null)))
        assertEquals(Sfx.VAI, Feel.soundFor(Bet.VAI))
        assertEquals(Sfx.RACHA, Feel.soundFor(Bet.RACHA))
    }

    @Test fun vibra_emPausaNaoEnoFimFesteja() {
        assertNull(Feel.buzzFor(lobby(GameState.PAUSED, round(RoundPhase.ANSWER))))
        assertEquals(Buzz.CELEBRATE, Feel.buzzFor(lobby(GameState.FINISHED, null)))
    }
}
