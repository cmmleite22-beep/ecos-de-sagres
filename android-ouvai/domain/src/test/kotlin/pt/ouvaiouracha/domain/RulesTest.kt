package pt.ouvaiouracha.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import pt.ouvaiouracha.domain.model.GameMode
import pt.ouvaiouracha.domain.model.Rules

class RulesTest {
    private val hosts = setOf("risca-e-arrisca.web.app")

    @Test fun limpaNome() {
        assertEquals("Ana Rita", Rules.cleanName("  Ana   Rita \u0007"))
        assertNull(Rules.cleanName("   "))
        assertNull(Rules.cleanName("x".repeat(17)))
        assertEquals(16, Rules.cleanName("🙂".repeat(16))!!.codePointCount(0, 32))
    }

    @Test fun comparaNomesSemAcentos() = assertEquals(Rules.nameKey("JOÃO"), Rules.nameKey("joao"))

    @Test fun lePin() {
        assertEquals("123456", Rules.parsePin("123 456"))
        assertNull(Rules.parsePin("12345"))
    }

    @Test fun lePinDoQr() {
        assertEquals("123456", Rules.pinFromQr("https://risca-e-arrisca.web.app/ouvai/entrar/?pin=123456", hosts))
        assertEquals("123456", Rules.pinFromQr("https://risca-e-arrisca.web.app/ouvai/entrar?x=1&pin=123456", hosts))
        assertEquals("654321", Rules.pinFromQr("654 321", hosts))
        assertNull(Rules.pinFromQr("https://outro.site/ouvai/entrar/?pin=123456", hosts))
        assertNull(Rules.pinFromQr("http://risca-e-arrisca.web.app/ouvai/entrar/?pin=123456", hosts))
        assertNull(Rules.pinFromQr("olá", hosts))
    }

    @Test fun limitesDeJogadores() {
        assertEquals(false, Rules.isValidMaxPlayers(3))
        assertEquals(true, Rules.isValidMaxPlayers(4))
        assertEquals(true, Rules.isValidMaxPlayers(10))
        assertEquals(false, Rules.isValidMaxPlayers(11))
    }

    @Test fun rondasEntreTresEVinte() {
        assertEquals(true, Rules.isValidRounds(null))
        assertEquals(false, Rules.isValidRounds(2))
        assertEquals(true, Rules.isValidRounds(3))
        assertEquals(true, Rules.isValidRounds(20))
        assertEquals(false, Rules.isValidRounds(21))
        assertEquals(true, Rules.ROUND_CHOICES.all { Rules.isValidRounds(it) } && Rules.DEFAULT_ROUNDS in Rules.ROUND_CHOICES)
    }

    @Test fun jogadoresMinimos_doisNoQuizEDesafiosQuatroNoBluffEVotacao() {
        assertEquals(2, Rules.minPlayersFor(setOf(GameMode.QUIZ)))
        assertEquals(2, Rules.minPlayersFor(setOf(GameMode.CHALLENGES, GameMode.WHO)))
        assertEquals(4, Rules.minPlayersFor(setOf(GameMode.BLUFF, GameMode.WHO)))
        assertEquals(true, Rules.groupModesLeftOut(GameMode.entries, 3))
        assertEquals(false, Rules.groupModesLeftOut(GameMode.entries, 4))
        assertEquals(false, Rules.groupModesLeftOut(setOf(GameMode.QUIZ), 2))
        assertEquals(false, Rules.groupModesLeftOut(GameMode.entries, 1))
    }
}
