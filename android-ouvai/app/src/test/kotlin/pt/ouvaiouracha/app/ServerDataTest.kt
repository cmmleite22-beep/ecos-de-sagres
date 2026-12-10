package pt.ouvaiouracha.app

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import pt.ouvaiouracha.app.data.parsePoints
import pt.ouvaiouracha.app.data.parseRound
import pt.ouvaiouracha.app.data.parseTeams
import pt.ouvaiouracha.app.ui.signedPoints
import pt.ouvaiouracha.domain.model.Points
import pt.ouvaiouracha.domain.model.TeamStanding

/** O que a app lê do servidor para os conteúdos novos, os pontos configuráveis e o ranking por equipas. */
class ServerDataTest {
    @Test fun pontos_doServidorOuOsHabituais() {
        assertEquals(Points(), parsePoints(null))
        assertEquals(Points(vaiWin = 300, vaiLose = -150), parsePoints(mapOf("vaiWin" to 300L, "vaiLose" to -150L, "quiz" to "x")))
        assertEquals("+300", signedPoints(300))
        assertEquals("−150", signedPoints(-150))
        assertEquals("0", signedPoints(0))
    }

    @Test fun ronda_trazNomeDoTemaEDesafioEmGrupo() {
        val r = parseRound(mapOf("n" to 2L, "total" to 10L, "phase" to "show", "mode" to "challenges", "cat" to "jardim", "catName" to "Jardinagem", "group" to true))!!
        assertEquals("jardim", r.category)
        assertEquals("Jardinagem", r.categoryName)
        assertTrue(r.group)
    }

    @Test fun equipas_preparadoParaOFuturo() {
        assertEquals(emptyList<TeamStanding>(), parseTeams(null))
        val t = parseTeams(listOf(mapOf("team" to "azul", "members" to listOf("a", "b"), "total" to 400L, "average" to 200L, "place" to 1L), "lixo"))
        assertEquals(listOf(TeamStanding("azul", listOf("a", "b"), 400, 200, 1)), t)
    }
}
