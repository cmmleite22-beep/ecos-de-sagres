package pt.ouvaiouracha.app

import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.hapticfeedback.HapticFeedback
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsDisplayed
import pt.ouvaiouracha.domain.model.Sfx
import androidx.compose.ui.test.assertIsOff
import androidx.compose.ui.test.assertIsOn
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertIsNotSelected
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.assertTextContains
import androidx.compose.ui.test.assertTextEquals
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onAllNodesWithText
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
    private val sounds = TestSounds()

    @Before fun setUp() {
        ApplicationProvider.getApplicationContext<OuVaiApp>().container = testPhone(server, "eu", prefs, tv = tv, sounds = sounds)
    }

    /** Regista as vibrações pedidas pela app, em vez de vibrar. */
    private val buzzes = mutableListOf<HapticFeedbackType>()
    private val recorder = object : HapticFeedback {
        override fun performHapticFeedback(hapticFeedbackType: HapticFeedbackType) { buzzes += hapticFeedbackType }
    }

    private fun launch() = compose.setContent {
        CompositionLocalProvider(LocalHapticFeedback provides recorder) {
            OuVaiTheme { OuVaiNavHost(currentLocale = locale, onLocale = { locale = it }) }
        }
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
        compose.onNodeWithTag("lobby-status").assertTextEquals("Falta 1 jogador para começar") // com quiz bastam 2
        compose.onNodeWithText("Carla").performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("Anfitrião").assertIsDisplayed()
        compose.onNodeWithText("Tu").assertIsDisplayed()
    }

    @Test fun criarJogo_anfitriaoEscolheONumeroDeRondas() {
        launch()
        compose.onNodeWithText("Criar jogo").performClick()
        compose.onNodeWithText("Rondas").performScrollTo().assertIsDisplayed()
        compose.onNodeWithTag("rounds-10").performScrollTo().assertIsSelected() // 10 por omissão
        compose.onNodeWithTag("rounds-5").performScrollTo().performClick().assertIsSelected()
        compose.onNodeWithTag("rounds-10").assertIsNotSelected()
        compose.onNodeWithTag("name").performScrollTo().performTextInput("Carla")
        compose.onNodeWithTag("submit").performClick()
        compose.waitUntil(5_000) { compose.onAllNodesWithTag("lobby-pin").fetchSemanticsNodes().isNotEmpty() }
        val room = server.rooms.value.values.single()
        check(server.roundsOf[room.session.id] == 5) { "a sala foi criada com 5 rondas" }
        others(room.session.pin, 1)
        compose.waitUntil(5_000) { compose.onAllNodesWithTag("player-p1").fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithTag("start").performClick()
        wait("countdown")
        server.timeUp(room.session.id)
        wait("question")
        compose.onNodeWithText("Ronda 1 de 5").assertIsDisplayed()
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

    /** Cria uma sala neste telemóvel só com os modos pedidos (por omissão vêm os quatro escolhidos). */
    private fun createAsHost(modes: Set<GameMode> = setOf(GameMode.QUIZ)) {
        launch()
        compose.onNodeWithText("Criar jogo").performClick()
        compose.onNodeWithTag("name").performScrollTo().performTextInput("Carla")
        GameMode.entries.filter { it !in modes }.forEach { compose.onNodeWithTag("mode-${it.code}").performScrollTo().performClick() }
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

    // ---------- jogo ----------

    private fun wait(tag: String) = compose.waitUntil(5_000) { compose.onAllNodesWithTag(tag).fetchSemanticsNodes().isNotEmpty() }

    /** Anfitrião neste telemóvel, mais três jogadores noutros; devolve a sala. */
    private fun hostWithFour(modes: Set<GameMode> = setOf(GameMode.QUIZ)): String {
        createAsHost(modes)
        val room = server.rooms.value.values.single()
        others(room.session.pin, 3)
        compose.waitUntil(5_000) { compose.onAllNodesWithTag("player-p3").fetchSemanticsNodes().isNotEmpty() }
        return room.session.id
    }

    /** Salta rondas inteiras sem ninguém responder, até à ronda [n] estar aberta. */
    private fun skipToRound(id: String, n: Int) {
        while (true) {
            val r = server.rooms.value.getValue(id).session.round!!
            if (r.n == n && r.phase != pt.ouvaiouracha.domain.model.RoundPhase.REVEAL && r.phase != pt.ouvaiouracha.domain.model.RoundPhase.COUNTDOWN) return
            server.timeUp(id)
        }
    }

    @Test fun jogo_botaoComecarADoisNoQuizEAvisaQueAVotacaoFicaDeFora() {
        createAsHost(setOf(GameMode.QUIZ, GameMode.WHO))
        val room = server.rooms.value.values.single()
        compose.onNodeWithTag("start").assertIsNotEnabled()
        compose.onNodeWithTag("lobby-status").assertTextEquals("Falta 1 jogador para começar")
        others(room.session.pin, 1)
        compose.waitUntil(5_000) { compose.onAllNodesWithTag("player-p1").fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithTag("lobby-status").assertTextEquals("Já dá para jogar! Com menos de 4 jogadores só há quiz e desafios.")
        compose.onNodeWithTag("start").assertIsEnabled().performClick()
        wait("countdown")
        compose.onNodeWithText("Prepara-te!").assertIsDisplayed()
        check(server.rooms.value.getValue(room.session.id).session.state == pt.ouvaiouracha.domain.model.GameState.STARTING)
    }

    @Test fun jogo_soBluffEVotacaoPrecisaDeQuatro() {
        createAsHost(setOf(GameMode.BLUFF, GameMode.WHO))
        val room = server.rooms.value.values.single()
        others(room.session.pin, 2)
        compose.waitUntil(5_000) { compose.onAllNodesWithTag("player-p2").fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithTag("start").assertIsNotEnabled()
        compose.onNodeWithTag("lobby-status").assertTextEquals("Falta 1 jogador para começar")
        others(room.session.pin, 3)
        compose.waitUntil(5_000) { compose.onAllNodesWithTag("player-p3").fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithTag("start").assertIsEnabled()
    }

    @Test fun jogo_convidadoNaoTemBotoesDeAnfitriao() {
        val pin = otherPhoneCreates()
        others(pin, 2)
        launch()
        compose.onNodeWithText("Entrar num jogo").performClick()
        compose.onNodeWithTag("pin").performTextInput(pin)
        compose.onNodeWithTag("name").performScrollTo().performTextInput("Carla")
        compose.onNodeWithTag("submit").performClick()
        wait("lobby-pin")
        compose.onAllNodesWithTag("start").assertCountEquals(0)
        val id = server.rooms.value.values.single().session.id
        server.start("anfitria", id)
        wait("countdown")
        compose.onAllNodesWithTag("pause").assertCountEquals(0)
    }

    @Test fun jogo_responderVerResultadoEClassificacao() {
        val id = hostWithFour()
        compose.onNodeWithTag("start").performClick()
        wait("countdown")
        server.timeUp(id) // acaba a contagem: outro telemóvel pede para avançar
        wait("question")
        compose.onNodeWithTag("question").assertTextEquals("Qual é a capital de Portugal?")
        compose.onNodeWithTag("category").assertTextEquals("Geografia")
        compose.onNodeWithText("Ronda 1 de 10").assertIsDisplayed() // 10 rondas por omissão no ecrã «Criar jogo»
        compose.onNodeWithTag("option-1").performScrollTo().performClick()
        wait("answer-sent")
        // a resposta certa não aparece em lado nenhum antes de o servidor revelar
        compose.onAllNodesWithTag("result").assertCountEquals(0)
        server.now += 3_000
        server.answer("p1", id, 1, 0)
        server.answer("p2", id, 1, 1)
        server.answer("p3", id, 1, 2) // já responderam todos: o servidor revela logo
        wait("result")
        compose.onNodeWithTag("result-title").assertTextEquals("Certo!")
        compose.onNodeWithTag("result-delta").assertTextEquals("+125")
        compose.onNodeWithTag("result-bonus").assertTextEquals("Foste o mais rápido: +25")
        compose.onNodeWithTag("right-answer").performScrollTo().assertTextEquals("Resposta certa: Lisboa")
        compose.onNodeWithTag("score-line").performScrollTo().assertTextEquals("125 pontos · Lugar 1 de 4")
    }

    @Test fun jogo_vaiOuRacha_quemJogaPeloSeguroSoAssiste() {
        val id = hostWithFour()
        compose.onNodeWithTag("start").performClick()
        wait("countdown")
        skipToRound(id, 3)
        wait("bet-theme")
        compose.onNodeWithTag("bet-theme").assertTextEquals("A próxima pergunta é de História")
        compose.onAllNodesWithTag("question").assertCountEquals(0) // a pergunta ainda não se vê
        compose.onNodeWithTag("bet-racha").performScrollTo().performClick()
        wait("bet-chosen")
        server.bet("p1", id, 3, pt.ouvaiouracha.domain.model.Bet.VAI)
        server.bet("p2", id, 3, pt.ouvaiouracha.domain.model.Bet.VAI)
        server.bet("p3", id, 3, pt.ouvaiouracha.domain.model.Bet.RACHA)
        wait("sitting-out")
        compose.onAllNodesWithTag("option-0").assertCountEquals(0)
        server.answer("p1", id, 3, 2)
        server.answer("p2", id, 3, 0)
        wait("result")
        compose.onNodeWithTag("result-title").assertTextEquals("Ficaste de fora, sem ganhar nem perder.")
        compose.onNodeWithTag("result-delta").assertTextEquals("0")
        val scores = server.rooms.value.getValue(id).players.associate { it.uid to it.score }
        check(scores == mapOf("eu" to 0, "p1" to 225, "p2" to -100, "p3" to 0)) { scores }
    }

    @Test fun jogo_vaiOuRacha_arriscarEFalhar() {
        val id = hostWithFour()
        compose.onNodeWithTag("start").performClick()
        wait("countdown")
        skipToRound(id, 3)
        wait("bet-vai")
        compose.onNodeWithTag("bet-vai").performScrollTo().performClick()
        wait("bet-chosen")
        listOf("p1", "p2", "p3").forEach { server.bet(it, id, 3, pt.ouvaiouracha.domain.model.Bet.RACHA) }
        wait("question")
        compose.onNodeWithTag("option-0").performScrollTo().performClick()
        wait("result")
        compose.onNodeWithTag("result-title").assertTextEquals("Errado!")
        compose.onNodeWithTag("result-delta").assertTextEquals("−100")
    }

    @Test fun jogo_pausaFimEJogarOutraVez() {
        val id = hostWithFour()
        compose.onNodeWithTag("start").performClick()
        wait("countdown")
        skipToRound(id, 1)
        wait("question")
        compose.onNodeWithTag("pause").performClick()
        wait("paused")
        check(server.rooms.value.getValue(id).session.state == pt.ouvaiouracha.domain.model.GameState.PAUSED)
        compose.onNodeWithTag("option-1").performScrollTo().assertIsNotEnabled()
        compose.onNodeWithTag("resume").performClick()
        compose.waitUntil(5_000) { compose.onAllNodesWithTag("paused").fetchSemanticsNodes().isEmpty() }
        compose.onNodeWithTag("option-1").performScrollTo().assertIsEnabled()
        while (server.rooms.value.getValue(id).session.state != pt.ouvaiouracha.domain.model.GameState.FINISHED) server.timeUp(id)
        wait("play-again")
        compose.onNodeWithText("Fim do jogo!").assertIsDisplayed()
        compose.onNodeWithTag("rank-eu").performScrollTo().assertIsDisplayed()
        compose.onNodeWithTag("play-again").performClick()
        wait("lobby-pin")
        compose.onNodeWithTag("lobby-count").assertTextEquals("4 de 8 jogadores")
        compose.onNodeWithTag("start").assertIsEnabled()
    }

    // ---------- fase 4: desafios, bluff e votação ----------

    private fun text(value: String) = compose.onAllNodesWithText(value).fetchSemanticsNodes().size

    @Test fun desafio_atuoCarregoEmFeitoEVejoOQueOsOutrosVotaram() {
        val id = hostWithFour(setOf(GameMode.CHALLENGES))
        compose.onNodeWithTag("start").performClick()
        wait("countdown")
        server.timeUp(id)
        wait("challenge") // a primeira vez é do anfitrião (lugar 1)
        compose.onNodeWithTag("challenge").assertTextEquals("Canta os parabéns como se fosses um cantor de ópera.")
        compose.onNodeWithTag("category").assertTextEquals("Cantar")
        compose.onNodeWithTag("done").performScrollTo().performClick()
        wait("judged")
        compose.onAllNodesWithTag("vote-yes").assertCountEquals(0) // quem atua não vota
        server.vote("p1", id, 1, "yes"); server.vote("p2", id, 1, "yes"); server.vote("p3", id, 1, "no")
        wait("result")
        compose.onNodeWithTag("result-title").assertTextEquals("Desafio cumprido!")
        compose.onNodeWithTag("result-delta").assertTextEquals("+100")
        compose.onNodeWithTag("detail").performScrollTo().assertTextEquals("Sim: 2 · Não: 1")
        compose.onNodeWithTag("score-line").performScrollTo().assertTextEquals("100 pontos · Lugar 1 de 4")
    }

    @Test fun desafio_outroAtuaEEuVotoEmSegredo() {
        val id = hostWithFour(setOf(GameMode.CHALLENGES))
        compose.onNodeWithTag("start").performClick()
        wait("countdown")
        server.timeUp(id)
        wait("challenge")
        skipToRound(id, 2) // ronda 2: atua o Jogador 1
        wait("watch")
        compose.onAllNodesWithTag("challenge").assertCountEquals(0)
        compose.onNodeWithTag("done").performScrollTo().performClick() // o anfitrião pode abrir a votação
        wait("vote-yes")
        compose.onNodeWithTag("question").assertTextEquals("Jogador 1 cumpriu o desafio?")
        compose.onNodeWithTag("vote-no").performScrollTo().performClick()
        wait("voted")
        compose.onAllNodesWithTag("result").assertCountEquals(0) // sem resultado antes de todos votarem
        server.vote("p2", id, 2, "no"); server.vote("p3", id, 2, "yes")
        wait("result")
        compose.onNodeWithTag("result-title").assertTextEquals("Obrigado pelo teu voto!")
        compose.onNodeWithTag("result-delta").assertTextEquals("0")
        compose.onNodeWithTag("detail").performScrollTo().assertTextEquals("Sim: 1 · Não: 2")
    }

    @Test fun desafio_vaiOuRacha_jogoPeloSeguroEPassoAVez() {
        val id = hostWithFour(setOf(GameMode.CHALLENGES))
        compose.onNodeWithTag("start").performClick()
        wait("countdown")
        server.timeUp(id)
        wait("challenge")
        skipToRound(id, 3) // ronda 3 é VAI ou RACHA e atua o Jogador 2
        wait("wait-bet")
        compose.onAllNodesWithTag("bet-vai").assertCountEquals(0) // só quem atua escolhe
        server.bet("p2", id, 3, pt.ouvaiouracha.domain.model.Bet.RACHA)
        wait("result")
        compose.onNodeWithTag("result-title").assertTextEquals("Jogador 2 jogou pelo seguro e passou a vez.")
        compose.onAllNodesWithTag("detail").assertCountEquals(0)
    }

    @Test fun desafioEmGrupo_eTemaNovoDaConsola_mostramOsNomesQueOServidorManda() {
        server.roundTweak = { it.copy(category = "jardim", categoryName = "Jardinagem", group = true) }
        val id = hostWithFour(setOf(GameMode.CHALLENGES))
        compose.onNodeWithTag("start").performClick()
        wait("countdown")
        server.timeUp(id)
        wait("challenge")
        compose.onNodeWithTag("category").assertTextEquals("Jardinagem")
        compose.onNodeWithTag("group").assertTextEquals("Em grupo")
        compose.onNodeWithTag("group-note").assertTextEquals("Desafio em grupo: tu lideras e toda a gente entra.")
    }

    @Test fun temasNovos_televisaoEConfissoes() {
        server.roundTweak = { if (it.mode == GameMode.QUIZ) it.copy(category = "tv") else it }
        val id = hostWithFour(setOf(GameMode.QUIZ))
        compose.onNodeWithTag("start").performClick()
        wait("countdown")
        server.timeUp(id)
        wait("category")
        compose.onNodeWithTag("category").assertTextEquals("Televisão")
    }

    @Test fun vaiOuRacha_mostraOsPontosConfiguradosNoServidor() {
        server.points = pt.ouvaiouracha.domain.model.Points(vaiWin = 300, vaiLose = -150)
        val id = hostWithFour(setOf(GameMode.QUIZ))
        compose.onNodeWithTag("start").performClick()
        wait("countdown")
        server.timeUp(id)
        wait("option-0")
        skipToRound(id, 3) // a ronda 3 é VAI ou RACHA
        wait("bet-vai")
        compose.onNodeWithText("Acertas +300, erras \u2212150", substring = true).assertExists()
    }

    @Test fun bluff_apresentoAAfirmacaoESoEuSeiSeEVerdade() {
        val id = hostWithFour(setOf(GameMode.BLUFF))
        compose.onNodeWithTag("start").performClick()
        wait("countdown")
        server.timeUp(id)
        wait("statement")
        compose.onNodeWithTag("statement").assertTextEquals("Os polvos têm três corações.")
        compose.onNodeWithTag("truth").assertTextEquals("É VERDADE. Convence-os como quiseres!")
        compose.onNodeWithTag("done").performScrollTo().performClick()
        wait("judged")
        server.vote("p1", id, 1, "no"); server.vote("p2", id, 1, "no"); server.vote("p3", id, 1, "yes")
        wait("result")
        compose.onNodeWithTag("result-title").assertTextEquals("Enganaste-os bem!")
        compose.onNodeWithTag("result-delta").assertTextEquals("+100")
        compose.onNodeWithTag("detail").performScrollTo().assertTextContains("É VERDADE!", substring = true)
    }

    @Test fun bluff_ouvoVotoEVejoAVerdadeSoNoFim() {
        val id = hostWithFour(setOf(GameMode.BLUFF))
        compose.onNodeWithTag("start").performClick()
        wait("countdown")
        server.timeUp(id)
        wait("statement")
        skipToRound(id, 2) // ronda 2: apresenta o Jogador 1, e a afirmação é mentira
        wait("listen")
        check(text("Os morcegos são cegos.") == 0) { "a afirmação só aparece na votação" }
        server.finishTurn("p1", id, 2)
        wait("vote-no")
        compose.onNodeWithTag("question").assertTextEquals("Os morcegos são cegos.")
        compose.onAllNodesWithTag("truth").assertCountEquals(0)
        compose.onNodeWithTag("vote-no").performScrollTo().performClick()
        wait("voted")
        server.vote("p2", id, 2, "yes"); server.vote("p3", id, 2, "yes")
        wait("result")
        compose.onNodeWithTag("result-title").assertTextEquals("Acertaste!")
        compose.onNodeWithTag("result-delta").assertTextEquals("+50")
        compose.onNodeWithTag("detail").performScrollTo().assertTextContains("É PAPO!", substring = true)
    }

    @Test fun quemEQue_votoNoutroJogadorEVejoOMaisVotado() {
        val id = hostWithFour(setOf(GameMode.WHO))
        compose.onNodeWithTag("start").performClick()
        wait("countdown")
        server.timeUp(id)
        wait("pick-p1")
        compose.onNodeWithTag("question").assertTextEquals("Quem é mais provável que se perca numa viagem?")
        compose.onAllNodesWithTag("pick-eu").assertCountEquals(0) // ninguém vota em si próprio
        compose.onNodeWithTag("pick-p2").performScrollTo().performClick()
        wait("voted")
        server.vote("p1", id, 1, "p2"); server.vote("p2", id, 1, "p1"); server.vote("p3", id, 1, "p2")
        wait("result")
        compose.onNodeWithTag("result-title").assertTextEquals("Votaste no mais votado!")
        compose.onNodeWithTag("result-delta").assertTextEquals("+50")
        compose.onNodeWithTag("detail").performScrollTo().assertTextEquals("Mais votado: Jogador 2")
    }

    @Test fun criarJogo_osQuatroModosVemEscolhidosEJogamSe() {
        launch()
        compose.onNodeWithText("Criar jogo").performClick()
        compose.onNodeWithTag("name").performScrollTo().performTextInput("Carla")
        check(text("Em breve") == 0) { "já não há modos por chegar" }
        compose.onNodeWithTag("submit").performClick()
        compose.waitUntil(5_000) { compose.onAllNodesWithTag("tv-status").fetchSemanticsNodes().isNotEmpty() }
        val room = server.rooms.value.values.single()
        check(room.session.modes.toSet() == GameMode.entries.toSet())
        others(room.session.pin, 3)
        compose.waitUntil(5_000) { compose.onAllNodesWithTag("player-p3").fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithTag("start").performClick()
        wait("countdown")
        server.timeUp(room.session.id)
        wait("question")
        compose.onNodeWithText("Ronda 1 de 10").assertIsDisplayed()
    }

    // ---------- fase 5: animações, classificação e pódio ----------

    /** Ronda 1 jogada: eu acerto primeiro (125), p2 acerta (100), p1 e p3 falham. Devolve a sala. */
    private fun playFirstRound(): String {
        val id = hostWithFour()
        compose.onNodeWithTag("start").performClick()
        wait("countdown")
        server.timeUp(id)
        wait("question")
        compose.onNodeWithTag("option-1").performScrollTo().performClick()
        wait("answer-sent")
        server.now += 3_000
        server.answer("p1", id, 1, 0)
        server.answer("p2", id, 1, 1)
        server.answer("p3", id, 1, 2)
        wait("result")
        return id
    }

    @Test fun classificacao_setasDeQuemSubiuEDesceuEPontosAContar() {
        playFirstRound()
        compose.onNodeWithTag("rank-p3").performScrollTo()
        // na 1.ª ronda estavam todos a zero: ninguém tem seta
        listOf("eu", "p1", "p2", "p3").forEach { compose.onNodeWithTag("move-$it", useUnmergedTree = true).assertTextEquals("") }
        // os pontos contam de 0 até ao valor novo e param no valor certo
        compose.waitUntil(5_000) { runCatching { compose.onNodeWithTag("points-eu", useUnmergedTree = true).assertTextEquals("125 pts"); true }.getOrDefault(false) }
        compose.onNodeWithTag("points-p2", useUnmergedTree = true).assertTextEquals("100 pts")
        // ronda 2: o Jogador 3 acerta sozinho e passa o Jogador 1, que fica para trás
        val id = server.rooms.value.values.single().session.id
        skipToRound(id, 2)
        wait("question")
        server.now += 1_000
        server.answer("p3", id, 2, 0) // «Seis» lados: certo
        listOf("eu", "p1", "p2").forEach { server.answer(it, id, 2, 1) }
        wait("result")
        compose.onNodeWithTag("rank-p3").performScrollTo()
        compose.onNodeWithTag("move-p3", useUnmergedTree = true).assertTextEquals("▲")
        compose.onNodeWithTag("move-p1", useUnmergedTree = true).assertTextEquals("▼")
    }

    @Test fun vibracao_acertoVibraCelebrandoEErroVibraDiferente() {
        val id = playFirstRound()
        compose.waitForIdle()
        check(HapticFeedbackType.Confirm in buzzes) { buzzes }
        check(HapticFeedbackType.Reject !in buzzes) { buzzes }
        check(buzzes.count { it == HapticFeedbackType.Confirm } == 1) { "o mesmo resultado só vibra uma vez: $buzzes" }
        // ronda 3, VAI e falho: vibração de erro
        skipToRound(id, 3)
        wait("bet-vai")
        compose.onNodeWithTag("bet-vai").performScrollTo().performClick()
        wait("bet-chosen")
        listOf("p1", "p2", "p3").forEach { server.bet(it, id, 3, pt.ouvaiouracha.domain.model.Bet.RACHA) }
        wait("question")
        compose.onNodeWithTag("option-0").performScrollTo().performClick()
        wait("result")
        compose.waitForIdle()
        check(buzzes.last() == HapticFeedbackType.Reject) { buzzes }
    }

    // ---------- animações e som ----------

    @Test fun animacao_acertoMostraOVistoEToca_erroMostraACruz() {
        val id = playFirstRound()
        wait("lottie-correct")
        compose.onAllNodesWithTag("lottie-wrong").assertCountEquals(0)
        check(Sfx.TAP in sounds.played) { "tocar numa resposta faz som: ${sounds.played}" }
        check(sounds.played.count { it == Sfx.CORRECT } == 1) { "o acerto toca uma vez: ${sounds.played}" }
        skipToRound(id, 3)
        wait("bet-vai")
        compose.onNodeWithTag("bet-vai").performScrollTo().performClick()
        wait("lottie-vai")
        check(sounds.played.last() == Sfx.VAI) { sounds.played }
        listOf("p1", "p2", "p3").forEach { server.bet(it, id, 3, pt.ouvaiouracha.domain.model.Bet.RACHA) }
        wait("question")
        compose.onNodeWithTag("option-0").performScrollTo().performClick()
        wait("lottie-wrong")
        compose.waitForIdle()
        check(sounds.played.last() == Sfx.WRONG) { sounds.played }
    }

    @Test fun animacao_racharMostraOEscudo() {
        val id = hostWithFour()
        compose.onNodeWithTag("start").performClick()
        skipToRound(id, 3)
        wait("bet-racha")
        compose.onNodeWithTag("bet-racha").performScrollTo().performClick()
        wait("lottie-racha")
        check(sounds.played.last() == Sfx.RACHA) { sounds.played }
    }

    @Test fun animacao_quemGanhaVeAVitoriaEOuveAFanfarra() {
        val id = playFirstRound()
        while (server.rooms.value.getValue(id).session.state != pt.ouvaiouracha.domain.model.GameState.FINISHED) server.timeUp(id)
        wait("lottie-win")
        compose.waitForIdle()
        check(sounds.played.last() == Sfx.WIN) { sounds.played }
    }

    @Test fun definicoes_desligarOsSons() {
        launch()
        compose.onNodeWithText("Definições").performClick()
        compose.onNodeWithTag("sound").performScrollTo().assertIsOn().performClick()
        compose.onNodeWithTag("sound").assertIsOff()
        compose.waitForIdle()
        check(!prefs.soundOn.value) { "fica guardado logo, sem carregar em Guardar" }
        compose.onNodeWithTag("sound").performClick()
        compose.waitForIdle()
        check(prefs.soundOn.value && sounds.played.last() == Sfx.CORRECT) { "ao ligar toca um exemplo: ${sounds.played}" }
    }

    @Test fun fim_mostraOMeuLugarEPodioComOVencedorAoCentro() {
        val id = playFirstRound()
        while (server.rooms.value.getValue(id).session.state != pt.ouvaiouracha.domain.model.GameState.FINISHED) server.timeUp(id)
        wait("podium")
        compose.onNodeWithTag("place-text").assertTextEquals("Ganhaste!")
        compose.onNodeWithTag("podium-name-1", useUnmergedTree = true).assertTextEquals("Carla")
        compose.onNodeWithTag("podium-name-2", useUnmergedTree = true).assertTextEquals("Jogador 2")
        val x = (1..3).map { compose.onNodeWithTag("podium-$it").fetchSemanticsNode().boundsInRoot.left }
        check(x[1] < x[0] && x[0] < x[2]) { "ordem do pódio: 2.º à esquerda, 1.º ao centro, 3.º à direita: $x" }
        compose.waitForIdle()
        check(buzzes.last() == HapticFeedbackType.Confirm) { buzzes }
    }

    @Test fun fim_quemNaoGanhaVeOLugar() {
        val id = hostWithFour()
        compose.onNodeWithTag("start").performClick()
        wait("countdown")
        server.timeUp(id)
        wait("question")
        compose.onNodeWithTag("option-0").performScrollTo().performClick() // erro
        wait("answer-sent")
        server.answer("p2", id, 1, 1) // o Jogador 2 acerta e fica sozinho à frente
        while (server.rooms.value.getValue(id).session.state != pt.ouvaiouracha.domain.model.GameState.FINISHED) server.timeUp(id)
        wait("place-text")
        compose.onNodeWithTag("place-text").assertTextEquals("Ficaste em 2.º lugar")
        compose.onNodeWithTag("podium-name-1", useUnmergedTree = true).assertTextEquals("Jogador 2")
    }

    @Test fun fim_premiosComAMaiorSequenciaEmDestaque() {
        val id = playFirstRound() // ronda 1: eu acerto
        skipToRound(id, 2)
        wait("question")
        compose.onNodeWithTag("option-0").performScrollTo().performClick() // ronda 2: «Seis» lados, certo outra vez
        wait("answer-sent")
        while (server.rooms.value.getValue(id).session.state != pt.ouvaiouracha.domain.model.GameState.FINISHED) server.timeUp(id)
        wait("awards")
        compose.onNodeWithTag("award-streak").performScrollTo().assertIsDisplayed()
        compose.onNodeWithTag("award-streak-who", useUnmergedTree = true).assertTextEquals("Carla")
        compose.onNodeWithText("2 certas seguidas").assertIsDisplayed()
    }

    @Test fun fim_semMeritoNaoHaPremios() {
        val id = playFirstRound() // só uma certa: uma sequência de 1 não é prémio
        while (server.rooms.value.getValue(id).session.state != pt.ouvaiouracha.domain.model.GameState.FINISHED) server.timeUp(id)
        wait("podium")
        compose.onAllNodesWithTag("awards").assertCountEquals(0)
    }

    // ---------- fase 6: presença e anfitrião que retira jogadores ----------

    /** Entra como convidado numa sala criada noutro telemóvel, com mais [n] jogadores. */
    private fun joinAsGuest(n: Int = 2): String {
        val pin = otherPhoneCreates()
        others(pin, n)
        launch()
        compose.onNodeWithText("Entrar num jogo").performClick()
        compose.onNodeWithTag("pin").performTextInput(pin)
        compose.onNodeWithTag("name").performScrollTo().performTextInput("Carla")
        compose.onNodeWithTag("submit").performClick()
        wait("lobby-pin")
        return server.rooms.value.values.single().session.id
    }

    @Test fun presenca_aAppDaSinalDeVidaNaSala() {
        joinAsGuest()
        compose.waitUntil(5_000) { "eu" in server.beats }
        val me = server.rooms.value.values.single().players.single { it.uid == "eu" }
        check(me.lastSeen == server.now) { me }
    }

    /**
     * O anfitrião deixa de dar sinal: quando um telemóvel pede a limpeza (o pedido em si está testado em PresenceTest,
     * no domínio), o anfitrião passa para outro jogador e a app mostra «Sem sinal» junto do nome.
     */
    @Test fun presenca_anfitriaoSemSinalPassaAOutroSozinho() {
        val id = joinAsGuest()
        server.now += 1_000_000
        server.beat("anfitria", id) // o anfitrião deu sinal pela última vez agora
        server.now += 80_000 // e depois desligou o telemóvel
        server.sweep("p1", id) // outro telemóvel da sala pede ao servidor que veja quem desapareceu
        val room = server.rooms.value.getValue(id)
        check(room.session.hostUid == "p1") { room.session }
        check(room.players.single { it.uid == "anfitria" }.let { !it.connected && it.away })
        wait("player-anfitria")
        compose.onNodeWithTag("player-anfitria").performScrollTo()
        compose.waitUntil(5_000) { compose.onAllNodesWithText("Sem sinal").fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithText("Sem sinal").assertIsDisplayed()
    }

    @Test fun anfitriao_retiraUmJogadorDepoisDeConfirmar() {
        createAsHost()
        val room = server.rooms.value.values.single()
        others(room.session.pin, 3)
        wait("player-p3")
        compose.onNodeWithTag("kick-p2", useUnmergedTree = true).performScrollTo().performClick()
        compose.onNodeWithText("Retirar Jogador 2 da sala?").assertIsDisplayed()
        compose.onNodeWithTag("kick-cancel").performClick()
        check("p2" !in server.banned)
        compose.onNodeWithTag("kick-p2", useUnmergedTree = true).performScrollTo().performClick()
        compose.onNodeWithTag("kick-confirm").performClick()
        compose.waitUntil(5_000) { compose.onAllNodesWithTag("player-p2").fetchSemanticsNodes().isEmpty() }
        check("p2" in server.banned)
        compose.onNodeWithTag("lobby-count").assertTextEquals("3 de 8 jogadores")
        // não pode voltar a entrar com o mesmo telemóvel
        val reason = runCatching { server.join("p2", room.session.pin, Profile("Outro", Avatar.GATA)) }.exceptionOrNull() as? pt.ouvaiouracha.domain.model.GameException
        check(reason?.reason == pt.ouvaiouracha.domain.model.ErrorReason.KICKED)
        // o anfitrião não tem botão para se retirar a si próprio
        compose.onAllNodesWithTag("kick-eu", useUnmergedTree = true).assertCountEquals(0)
    }

    @Test fun convidado_naoTemBotaoParaRetirar() {
        joinAsGuest()
        compose.onAllNodesWithTag("kick-p1", useUnmergedTree = true).assertCountEquals(0)
        compose.onAllNodesWithTag("kick-anfitria", useUnmergedTree = true).assertCountEquals(0)
    }

    @Test fun retirado_veQueSaiuDaSala() {
        val id = joinAsGuest()
        server.kick("anfitria", id, "eu")
        compose.waitUntil(5_000) { compose.onAllNodesWithTag("closed-ok").fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithText("O anfitrião saiu, retirou-te da sala ou o jogo acabou.").assertIsDisplayed()
        compose.onNodeWithTag("closed-ok").performClick()
        compose.onNodeWithText("Entrar num jogo").assertIsDisplayed()
    }

    // ---------- jogos grátis e compra «Anfitrião» ----------

    @Test fun gratis_anfitriaoVeQuantosFaltamEDesbloqueiaQuandoAcabam() {
        hostWithFour()
        wait("free-games")
        compose.onNodeWithTag("free-games").assertTextEquals("Restam 8 jogos grátis")
        server.freeUsed["eu"] = 8
        compose.onNodeWithTag("start").performClick()
        wait("unlock-dialog")
        compose.onNodeWithText("Desbloquear o jogo").assertIsDisplayed()
        compose.onNodeWithText("Quem entra na tua sala nunca paga.").assertIsDisplayed()
        compose.waitUntil(5_000) { compose.onAllNodesWithText("Desbloquear por 3,99 €").fetchSemanticsNodes().isNotEmpty() }
        compose.onNodeWithTag("unlock-buy").performClick()
        wait("countdown")
        compose.onAllNodesWithTag("unlock-dialog").assertCountEquals(0)
        check("eu" in server.paid)
    }

    @Test fun gratis_agoraNaoFechaAJanelaSemComecar() {
        hostWithFour()
        server.freeUsed["eu"] = 8
        compose.onNodeWithTag("start").performClick()
        wait("unlock-dialog")
        compose.onNodeWithTag("unlock-restore").performClick()
        wait("unlock-message")
        compose.onNodeWithTag("unlock-message").assertTextEquals("Não há nenhuma compra para restaurar nesta conta Google.")
        compose.onNodeWithTag("unlock-later").performClick()
        compose.onAllNodesWithTag("unlock-dialog").assertCountEquals(0)
        wait("free-games")
        compose.onNodeWithTag("free-games").assertTextEquals("Já não há jogos grátis")
        check(server.rooms.value.values.single().session.state == pt.ouvaiouracha.domain.model.GameState.WAITING)
    }

    @Test fun definicoes_jogosGratisERestaurarCompra() {
        server.freeUsed["eu"] = 7
        server.playPurchases["compra-antiga"] = true
        val store = TestStore(server).apply { owned += "compra-antiga" }
        ApplicationProvider.getApplicationContext<OuVaiApp>().container = testPhone(server, "eu", prefs, tv = tv, store = store)
        launch()
        compose.onNodeWithText("Definições").performClick()
        wait("free-games")
        compose.onNodeWithTag("free-games").performScrollTo().assertTextEquals("Resta 1 jogo grátis")
        compose.onNodeWithTag("restore").performScrollTo().performClick()
        wait("access-paid")
        compose.onNodeWithTag("access-paid").performScrollTo().assertTextEquals("Compra restaurada!")
        check("eu" in server.paid)
    }
}
