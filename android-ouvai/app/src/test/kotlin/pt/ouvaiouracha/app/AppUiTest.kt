package pt.ouvaiouracha.app

import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertTextContains
import androidx.compose.ui.test.assertTextEquals
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import pt.ouvaiouracha.app.ui.theme.OuVaiTheme
import pt.ouvaiouracha.domain.model.Avatar
import pt.ouvaiouracha.domain.model.GameLanguage
import pt.ouvaiouracha.domain.model.GameMode
import pt.ouvaiouracha.domain.model.Profile
import pt.ouvaiouracha.domain.model.RoomOptions

/** Testes de interface: a app verdadeira (navegação e ecrãs) ligada a um servidor de teste em memória. */
@RunWith(AndroidJUnit4::class)
@Config(qualifiers = "pt-rPT-w411dp-h891dp-xxhdpi")
class AppUiTest {
    @get:Rule val compose = createComposeRule()

    private val server = TestServer()
    private val prefs = TestPrefs()
    private var locale = ""
    private val tv = TestTv(server)

    @Before fun setUp() {
        ApplicationProvider.getApplicationContext<OuVaiApp>().container = testPhone(server, "eu", prefs, tv = tv)
    }

    private fun launch() = compose.setContent {
        OuVaiTheme { OuVaiNavHost(currentLocale = locale, onLocale = { locale = it }) }
    }

    private fun otherPhoneCreates(max: Int = 10): String {
        val room = server.create("anfitria", RoomOptions(GameLanguage.PT_PT, setOf(GameMode.QUIZ), max, false), Profile("Rita", Avatar.GATA))
        return room.pin
    }

    private fun others(pin: String, n: Int) = (1..n).forEach { server.join("p$it", pin, Profile("Jogador $it", Avatar.entries[it])) }

    @Test fun inicio_mostraOsQuatroBotoesESlogan() {
        launch()
        compose.onNodeWithText("Não vale ficar a assistir!").assertIsDisplayed()
        listOf("Criar jogo", "Entrar num jogo", "Regras", "Definições").forEach { compose.onNodeWithText(it).assertIsDisplayed() }
    }

    @Test fun criarJogo_levaASalaDeEsperaComPinEAnfitriao() {
        launch()
        compose.onNodeWithText("Criar jogo").performClick()
        compose.onNodeWithTag("submit").assertIsNotEnabled() // falta o nome
        compose.onNodeWithTag("name").performScrollTo().performTextInput("Carla")
        compose.onNodeWithTag("submit").assertIsEnabled().performClick()
        compose.waitUntil(5_000) { compose.onAllNodesWithTag("lobby-pin").fetchSemanticsNodes().isNotEmpty() }
        val room = server.rooms.value.values.single()
        compose.onNodeWithTag("lobby-pin").assertTextEquals(room.session.pin.chunked(3).joinToString(" "))
        compose.onNodeWithTag("lobby-count").assertTextEquals("1 de 8 jogadores")
        compose.onNodeWithTag("lobby-status").assertTextEquals("Faltam 3 jogadores para começar")
        compose.onNodeWithText("Carla").performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("Anfitrião").assertIsDisplayed()
        compose.onNodeWithText("Tu").assertIsDisplayed()
    }

    @Test fun criarJogo_semModosNaoDeixaCriar() {
        launch()
        compose.onNodeWithText("Criar jogo").performClick()
        compose.onNodeWithTag("name").performScrollTo().performTextInput("Carla")
        GameMode.entries.forEach { compose.onNodeWithTag("mode-${it.code}").performScrollTo().performClick() }
        compose.onNodeWithTag("submit").assertIsNotEnabled()
        compose.onNodeWithTag("mode-quiz").performScrollTo().performClick()
        compose.onNodeWithTag("submit").assertIsEnabled()
    }

    @Test fun entrar_comPinVeOsOutrosJogadoresEmTempoReal() {
        val pin = otherPhoneCreates()
        launch()
        compose.onNodeWithText("Entrar num jogo").performClick()
        compose.onNodeWithTag("pin").performTextInput(pin)
        compose.onNodeWithTag("name").performScrollTo().performTextInput("Carla")
        compose.onNodeWithTag("submit").performClick()
        compose.waitUntil(5_000) { compose.onAllNodesWithTag("lobby-pin").fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithTag("lobby-count").assertTextEquals("2 de 10 jogadores")
        others(pin, 2) // entram mais dois telemóveis
        compose.waitUntil(5_000) { compose.onAllNodesWithTag("player-p2").fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithTag("lobby-count").assertTextEquals("4 de 10 jogadores")
        compose.onNodeWithTag("lobby-status").assertTextEquals("À espera que o anfitrião comece…")
    }

    @Test fun entrar_salaComDezJogadores() {
        val pin = otherPhoneCreates()
        others(pin, 8)
        launch()
        compose.onNodeWithText("Entrar num jogo").performClick()
        compose.onNodeWithTag("pin").performTextInput(pin)
        compose.onNodeWithTag("name").performScrollTo().performTextInput("Carla")
        compose.onNodeWithTag("submit").performClick()
        compose.waitUntil(5_000) { compose.onAllNodesWithTag("lobby-count").fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithTag("lobby-count").assertTextEquals("10 de 10 jogadores")
        compose.onAllNodes(hasTestTag("player-eu")).assertCountEquals(1)
    }

    @Test fun entrar_salaCheiaMostraAviso() {
        val pin = otherPhoneCreates(max = 4)
        others(pin, 3)
        launch()
        compose.onNodeWithText("Entrar num jogo").performClick()
        compose.onNodeWithTag("pin").performTextInput(pin)
        compose.onNodeWithTag("name").performScrollTo().performTextInput("Carla")
        compose.onNodeWithTag("submit").performClick()
        compose.waitUntil(5_000) { compose.onAllNodes(hasTestTag("submit")).fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithText("Esta sala está cheia.").assertIsDisplayed()
    }

    @Test fun entrar_pinInexistenteMostraAviso() {
        launch()
        compose.onNodeWithText("Entrar num jogo").performClick()
        compose.onNodeWithTag("submit").assertIsNotEnabled()
        compose.onNodeWithTag("pin").performTextInput("999999")
        compose.onNodeWithTag("name").performScrollTo().performTextInput("Carla")
        compose.onNodeWithTag("submit").performClick()
        compose.onNodeWithText("Não há nenhuma sala com esse PIN. Confirma o número na TV.").assertIsDisplayed()
    }

    @Test fun sairDaSala_voltaAoInicio() {
        val pin = otherPhoneCreates()
        launch()
        compose.onNodeWithText("Entrar num jogo").performClick()
        compose.onNodeWithTag("pin").performTextInput(pin)
        compose.onNodeWithTag("name").performScrollTo().performTextInput("Carla")
        compose.onNodeWithTag("submit").performClick()
        compose.waitUntil(5_000) { compose.onAllNodesWithTag("leave").fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithTag("leave").performClick()
        compose.onNodeWithTag("leave-confirm").performClick()
        compose.waitUntil(5_000) { compose.onAllNodes(androidx.compose.ui.test.hasText("Criar jogo")).fetchSemanticsNodes().isNotEmpty() }
        check(server.rooms.value.values.single().players.none { it.uid == "eu" })
    }

    @Test fun salaFechada_avisaEVoltaAoInicio() {
        val pin = otherPhoneCreates()
        val joined = server.join("eu", pin, Profile("Carla", Avatar.DINO))
        prefs.lastSessionId.value = joined.sessionId
        launch()
        compose.onNodeWithText("Voltar ao teu jogo").performClick() // a app tinha fechado sem querer
        compose.waitUntil(5_000) { compose.onAllNodesWithTag("lobby-pin").fetchSemanticsNodes().isNotEmpty() }
        server.cancel(joined.sessionId)
        compose.waitUntil(5_000) { compose.onAllNodesWithTag("closed-ok").fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithText("Esta sala foi fechada.").assertIsDisplayed()
        compose.onNodeWithTag("closed-ok").performClick()
        compose.onNodeWithText("Criar jogo").assertIsDisplayed()
    }

    private fun createAsHost() {
        launch()
        compose.onNodeWithText("Criar jogo").performClick()
        compose.onNodeWithTag("name").performScrollTo().performTextInput("Carla")
        compose.onNodeWithTag("submit").performClick()
        compose.waitUntil(5_000) { compose.onAllNodesWithTag("tv-status").fetchSemanticsNodes().isNotEmpty() }
    }

    @Test fun tv_anfitriaoEscolheATvEASalaPassaParaLa() {
        createAsHost()
        val room = server.rooms.value.values.single()
        compose.onNodeWithTag("tv-status").assertTextEquals("Mostra a sala na televisão com o Chromecast.")
        compose.onNodeWithTag("stage-qr").performScrollTo().assertIsDisplayed() // sem TV, o telemóvel mostra o código
        check(!tv.discovering) { "só procura TVs com a lista aberta" }

        compose.onNodeWithTag("tv-connect").performScrollTo().performClick()
        compose.waitUntil(5_000) { tv.discovering }
        compose.onNodeWithText("Quarto").assertIsDisplayed()
        compose.onNodeWithTag("tv-device-tv-sala").performClick()
        compose.waitUntil(5_000) { tv.showing == room.session.id }
        compose.onNodeWithTag("tv-status").assertTextEquals("A sala está na TV: TV da Sala")
        compose.onAllNodesWithTag("stage-panel").assertCountEquals(0)
        check(!tv.discovering)
        check(server.invites.isEmpty()) { "o convite foi gasto pela TV" }

        // o Wi-Fi cai e volta: a sala é reenviada sozinha, com um convite novo
        tv.dropAndResume()
        compose.waitUntil(5_000) { tv.showing == room.session.id }
        compose.onNodeWithTag("tv-status").assertTextEquals("A sala está na TV: TV da Sala")

        compose.onNodeWithTag("tv-disconnect").performClick()
        compose.waitUntil(5_000) { compose.onAllNodesWithTag("tv-connect").fetchSemanticsNodes().isNotEmpty() }
        check(tv.showing == null)
        compose.onNodeWithTag("stage-qr").performScrollTo().assertIsDisplayed()
    }

    @Test fun tv_semTvsNaRedeExplicaOQueFazer() {
        tv.found = emptyList()
        createAsHost()
        compose.onNodeWithTag("tv-connect").performScrollTo().performClick()
        compose.onNodeWithTag("tv-searching").assertIsDisplayed()
        compose.onNodeWithText("Não aparece? O telemóvel e a TV têm de estar na mesma rede Wi-Fi.").assertIsDisplayed()
        compose.onNodeWithText("Cancelar").performClick()
        compose.onAllNodesWithTag("tv-searching").assertCountEquals(0)
        compose.waitUntil(5_000) { !tv.discovering }
    }

    @Test fun tv_telemovelSemCastMostraASalaNoProprioEcra() {
        ApplicationProvider.getApplicationContext<OuVaiApp>().container = testPhone(server, "eu", prefs, tv = TestTv(server, available = false))
        createAsHost()
        compose.onNodeWithTag("tv-status").assertTextEquals("Este telemóvel não consegue ligar a uma TV. Podem jogar com a sala neste ecrã.")
        compose.onAllNodesWithTag("tv-connect").assertCountEquals(0)
        compose.onNodeWithTag("stage-qr").performScrollTo().assertIsDisplayed()
    }

    @Test fun tv_soOAnfitriaoTemOsBotoesDaTv() {
        val pin = otherPhoneCreates()
        launch()
        compose.onNodeWithText("Entrar num jogo").performClick()
        compose.onNodeWithTag("pin").performTextInput(pin)
        compose.onNodeWithTag("name").performScrollTo().performTextInput("Carla")
        compose.onNodeWithTag("submit").performClick()
        compose.waitUntil(5_000) { compose.onAllNodesWithTag("lobby-pin").fetchSemanticsNodes().isNotEmpty() }
        compose.onAllNodesWithTag("tv-panel").assertCountEquals(0)
        compose.onAllNodesWithTag("stage-panel").assertCountEquals(0)
    }

    @Test fun qrLidoForaDaApp_abreEntrarComOPinPreenchido() {
        val pin = otherPhoneCreates()
        compose.setContent { OuVaiTheme { OuVaiNavHost(currentLocale = "", onLocale = {}, linkPin = pin) } }
        compose.waitUntil(5_000) { compose.onAllNodesWithTag("pin").fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithTag("name").performScrollTo().performTextInput("Carla")
        compose.onNodeWithTag("submit").performClick() // não foi preciso escrever o PIN
        compose.waitUntil(5_000) { compose.onAllNodesWithTag("lobby-pin").fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithTag("lobby-count").assertTextEquals("2 de 10 jogadores")
    }

    @Test fun semConfiguracao_avisaNoInicio() {
        ApplicationProvider.getApplicationContext<OuVaiApp>().container = testPhone(server, "eu", prefs, configured = false)
        launch()
        compose.onNodeWithText("Esta versão ainda não está ligada ao servidor do jogo. Criar e entrar em jogos está desligado.").assertIsDisplayed()
    }

    @Test fun regras_mostramAPontuacaoDoServidor() {
        launch()
        compose.onNodeWithText("Regras").performClick()
        compose.onNodeWithText("VAI ou RACHA").performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("+200").performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("−100").performScrollTo().assertIsDisplayed()
    }

    @Test @Config(qualifiers = "en-w411dp-h891dp-xxhdpi")
    fun idioma_ingles() {
        launch()
        compose.onNodeWithText("No watching from the sidelines!").assertIsDisplayed()
        compose.onNodeWithText("Create game").assertIsDisplayed()
    }

    @Test @Config(qualifiers = "es-w411dp-h891dp-xxhdpi")
    fun idioma_espanhol() {
        launch()
        compose.onNodeWithText("¡No vale quedarse mirando!").assertIsDisplayed()
        compose.onNodeWithText("Crear partida").performClick()
        compose.onNodeWithText("Idioma del juego").assertIsDisplayed()
    }

    @Test @Config(qualifiers = "fr-w411dp-h891dp-xxhdpi")
    fun idioma_semTraducaoUsaIngles() {
        launch()
        compose.onNodeWithText("Join a game").assertIsDisplayed()
    }

    @Test fun definicoes_escolherIdiomaDaApp() {
        launch()
        compose.onNodeWithText("Definições").performClick()
        compose.onNodeWithTag("locale-es").performClick()
        check(locale == "es")
        compose.onNodeWithTag("name").performScrollTo().performTextInput("Carla")
        compose.onNodeWithTag("save").performClick()
        compose.onNodeWithTag("save").assertTextContains("Guardado!")
        check(prefs.profile.value?.name == "Carla")
    }
}
