package pt.ouvaiouracha.app

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import pt.ouvaiouracha.app.ui.CreateViewModel
import pt.ouvaiouracha.app.ui.JoinViewModel
import pt.ouvaiouracha.app.ui.LobbyState
import pt.ouvaiouracha.app.ui.LobbyViewModel
import pt.ouvaiouracha.app.ui.SettingsViewModel
import pt.ouvaiouracha.domain.model.Avatar
import pt.ouvaiouracha.domain.model.Bet
import pt.ouvaiouracha.domain.model.GameState
import pt.ouvaiouracha.domain.model.RoundPhase
import pt.ouvaiouracha.domain.model.ErrorReason
import pt.ouvaiouracha.domain.model.GameLanguage
import pt.ouvaiouracha.domain.model.GameMode
import pt.ouvaiouracha.domain.model.Profile
import pt.ouvaiouracha.domain.model.TvStage
import pt.ouvaiouracha.domain.model.TvStatus

@OptIn(ExperimentalCoroutinesApi::class)
class ViewModelsTest {
    private val server = TestServer()

    private val dispatcher = UnconfinedTestDispatcher()
    @Before fun setUp() = Dispatchers.setMain(dispatcher)
    @After fun tearDown() = Dispatchers.resetMain()

    private fun hostCreates(max: Int = 10): Pair<String, String> {
        val vm = CreateViewModel(testPhone(server, "host"), GameLanguage.PT_PT)
        vm.setName("Rita")
        repeat(10) { vm.changeMax(if (max > 8) 1 else -1) }
        vm.submit()
        val id = vm.state.value.createdSessionId!!
        return id to server.rooms.value.getValue(id).session.pin
    }

    private fun join(uid: String, pin: String, name: String): JoinViewModel =
        JoinViewModel(testPhone(server, uid), "").apply { setPin(pin); setName(name); submit() }

    @Test fun criarSala_guardaOpcoesEscolhidas() = runTest {
        val vm = CreateViewModel(testPhone(server, "host"), GameLanguage.ES)
        assertFalse("sem nome não se pode criar", vm.state.value.canSubmit)
        vm.setName("Rita"); vm.setAvatar(Avatar.GATA); vm.toggleMode(GameMode.BLUFF); vm.setAdult(true); vm.changeMax(-2)
        vm.submit()
        val room = server.rooms.value.getValue(vm.state.value.createdSessionId!!)
        assertEquals(GameLanguage.ES, room.session.language)
        assertEquals(listOf(GameMode.QUIZ), room.session.modes) // os modos que ainda não existem não se podem escolher
        assertEquals(6, room.session.maxPlayers)
        assertTrue(room.session.adultContent)
        assertEquals("Rita", room.players.single().name)
    }

    @Test fun criarSala_maximoFicaEntre4e10() = runTest {
        val vm = CreateViewModel(testPhone(server, "host"), GameLanguage.EN)
        repeat(20) { vm.changeMax(1) }
        assertEquals(10, vm.state.value.maxPlayers)
        repeat(20) { vm.changeMax(-1) }
        assertEquals(4, vm.state.value.maxPlayers)
    }

    @Test fun criarSala_semModosNaoDeixa() = runTest {
        val vm = CreateViewModel(testPhone(server, "host"), GameLanguage.EN)
        vm.setName("Rita")
        GameMode.entries.forEach(vm::toggleMode)
        assertFalse(vm.state.value.canSubmit)
    }

    @Test fun criarSala_semRedeMostraErroEDeixaTentarOutraVez() = runTest {
        val vm = CreateViewModel(testPhone(server, "host"), GameLanguage.EN)
        vm.setName("Rita")
        server.offline = true
        vm.submit()
        assertEquals(ErrorReason.NETWORK, vm.state.value.error)
        assertFalse(vm.state.value.loading)
        server.offline = false
        vm.submit()
        assertNull(vm.state.value.error)
        assertTrue(vm.state.value.createdSessionId != null)
    }

    @Test fun entrar_pinErradoSalaCheiaENomeRepetido() = runTest {
        val (_, pin) = hostCreates(max = 4)
        assertEquals(ErrorReason.PIN_NOT_FOUND, join("x", "000000", "Xico").state.value.error)
        assertEquals(ErrorReason.NAME_TAKEN, join("x", pin, "rita").state.value.error)
        listOf("a", "b", "c").forEach { assertNull(join(it, pin, "J$it").state.value.error) }
        assertEquals(ErrorReason.ROOM_FULL, join("d", pin, "Dora").state.value.error)
    }

    @Test fun entrar_dezJogadoresEOndecimoRecusado() = runTest {
        val (id, pin) = hostCreates(max = 10)
        (1..9).forEach { assertNull(join("p$it", pin, "Jogador $it").state.value.error) }
        assertEquals(10, server.rooms.value.getValue(id).players.size)
        assertEquals(ErrorReason.ROOM_FULL, join("p10", pin, "Onze").state.value.error)
    }

    @Test fun entrar_qrSoDeSalasDesteJogo() = runTest {
        val vm = JoinViewModel(testPhone(server, "a"), "")
        assertFalse(vm.onQrScanned("https://exemplo.com/?pin=123456"))
        assertTrue(vm.onQrScanned("https://risca-e-arrisca.web.app/ouvai/entrar/?pin=654321"))
        assertEquals("654321", vm.state.value.pin)
    }

    @Test fun entrar_lembraNomeEAvatar() = runTest {
        val prefs = TestPrefs().apply { profile.value = Profile("Rui", Avatar.POLVO) }
        val vm = JoinViewModel(testPhone(server, "a", prefs), "123456")
        assertEquals("Rui", vm.state.value.name)
        assertEquals(Avatar.POLVO, vm.state.value.avatar)
        assertEquals("123456", vm.state.value.pin)
    }

    @Test fun salaDeEspera_atualizaQuandoEntramESoComecaComQuatro() = runTest {
        val (id, pin) = hostCreates()
        val lobby = LobbyViewModel(testPhone(server, "host"), id)
        fun ready() = (lobby.state.value as LobbyState.Ready).lobby
        assertEquals(1, ready().players.size)
        assertEquals(3, ready().missingPlayers)
        listOf("a", "b").forEach { join(it, pin, "J$it") }
        assertEquals(3, ready().players.size)
        assertFalse(ready().canStart)
        join("c", pin, "Jc")
        assertTrue(ready().canStart)
        assertTrue(ready().amHost)
    }

    @Test fun salaDeEspera_anfitriaoSaiEOPapelPassa() = runTest {
        val (id, pin) = hostCreates()
        join("a", pin, "Ana")
        val guest = LobbyViewModel(testPhone(server, "a"), id)
        val host = LobbyViewModel(testPhone(server, "host"), id)
        host.leave()
        assertEquals(LobbyState.Closed(byMe = true), host.state.value)
        val l = (guest.state.value as LobbyState.Ready).lobby
        assertTrue(l.amHost)
        assertEquals(1, l.players.size)
    }

    @Test fun salaDeEspera_salaFechadaAvisaOJogador() = runTest {
        val (id, pin) = hostCreates()
        val prefs = TestPrefs()
        JoinViewModel(testPhone(server, "a", prefs), "").apply { setPin(pin); setName("Ana"); submit() }
        assertEquals(id, prefs.lastSessionId.value)
        val guest = LobbyViewModel(testPhone(server, "a", prefs), id)
        server.cancel(id)
        assertEquals(LobbyState.Closed(byMe = false), guest.state.value)
        assertNull("a sala fechada deixa de aparecer em «voltar ao jogo»", prefs.lastSessionId.value)
    }

    @Test fun salaDeEspera_sairSemRedeMantemNaSala() = runTest {
        val (id, _) = hostCreates()
        val host = LobbyViewModel(testPhone(server, "host"), id)
        server.offline = true
        host.leave()
        val s = host.state.value as LobbyState.Ready
        assertEquals(ErrorReason.NETWORK, s.error)
        assertFalse(s.leaving)
    }

    @Test fun tv_anfitriaoLigaEASalaVaiParaATv() = runTest {
        val (id, pin) = hostCreates()
        val tv = TestTv(server)
        val host = LobbyViewModel(testPhone(server, "host", tv = tv), id)
        assertEquals(TvStage.DISCONNECTED, host.tv.value.stage)
        host.searchTvs()
        assertEquals(listOf("TV da Sala", "Quarto"), host.tvDevices.value.map { it.name })
        host.connectTv("tv-sala")
        assertEquals(TvStatus(TvStage.SHOWING, "TV da Sala"), host.tv.value)
        assertEquals(id, tv.showing)
        assertFalse(tv.discovering)

        // um convidado nunca manda na TV, mesmo com o telemóvel ligado a uma
        val guestTv = TestTv(server)
        join("a", pin, "Ana")
        val guest = LobbyViewModel(testPhone(server, "a", tv = guestTv), id)
        guestTv.startDiscovery(); guestTv.connect("tv-quarto")
        assertEquals(TvStage.UNAVAILABLE, guest.tv.value.stage)
        assertNull(guestTv.showing)
    }

    @Test fun tv_naoRespondeFalhaEPodeTentarOutraVez() = runTest {
        val (id, _) = hostCreates()
        val tv = TestTv(server).apply { answers = false }
        val host = LobbyViewModel(testPhone(server, "host", tv = tv), id)
        host.searchTvs(); host.connectTv("tv-sala")
        assertEquals(TvStage.ATTACHING, host.tv.value.stage)
        dispatcher.scheduler.advanceTimeBy(16_000)
        assertEquals(TvStage.FAILED, host.tv.value.stage)
        tv.answers = true
        host.retryTv()
        assertEquals(TvStage.SHOWING, host.tv.value.stage)
        assertEquals(id, tv.showing)
    }

    @Test fun tv_anfitriaoNovoPassaAMandarEQuemSaiDesligaASua() = runTest {
        val (id, pin) = hostCreates()
        join("a", pin, "Ana")
        val hostTv = TestTv(server)
        val guestTv = TestTv(server)
        val host = LobbyViewModel(testPhone(server, "host", tv = hostTv), id)
        val guest = LobbyViewModel(testPhone(server, "a", tv = guestTv), id)
        host.searchTvs(); host.connectTv("tv-sala")
        assertEquals(id, hostTv.showing)
        host.leave()
        assertNull("a TV do anfitrião que saiu fecha", hostTv.showing)
        // a Ana passou a anfitriã: ao ligar-se a uma TV, a sala vai para lá
        guestTv.startDiscovery(); guestTv.connect("tv-sala")
        assertEquals(TvStage.SHOWING, guest.tv.value.stage)
        assertEquals(id, guestTv.showing)
    }

    @Test fun definicoes_guardaNomeLimpoERecusaVazio() = runTest {
        val prefs = TestPrefs()
        val vm = SettingsViewModel(testPhone(server, "a", prefs))
        vm.setName("   "); vm.save()
        assertEquals(ErrorReason.INVALID_NAME, vm.state.value.error)
        vm.setName("  Zé  Manel "); vm.setAvatar(Avatar.DINO); vm.save()
        assertEquals(Profile("Zé Manel", Avatar.DINO), prefs.profile.value)
        assertTrue(vm.state.value.saved)
    }

    // ---------- jogo ----------

    /** O tempo passa no servidor e nos telemóveis. */
    private fun pass(ms: Long) {
        server.now += ms
        dispatcher.scheduler.advanceTimeBy(ms)
        dispatcher.scheduler.runCurrent()
    }

    private fun ready(vm: LobbyViewModel) = vm.state.value as LobbyState.Ready
    private fun round(vm: LobbyViewModel) = ready(vm).lobby.session.round!!

    /** Anfitrião e três convidados, cada um com o seu telemóvel. */
    private fun fourPhones(): List<LobbyViewModel> {
        val (id, pin) = hostCreates(max = 8)
        listOf("a" to "Ana", "b" to "Bruno", "c" to "Carla").forEach { (uid, name) -> join(uid, pin, name) }
        return listOf("host", "a", "b", "c").map { LobbyViewModel(testPhone(server, it), id) }
    }

    @Test fun jogo_soOAnfitriaoComecaEPrecisaDeQuatro() = runTest {
        val (id, pin) = hostCreates(max = 8)
        join("a", pin, "Ana")
        val host = LobbyViewModel(testPhone(server, "host"), id)
        val guest = LobbyViewModel(testPhone(server, "a"), id)
        host.start()
        assertEquals(ErrorReason.NOT_ENOUGH_PLAYERS, ready(host).error)
        join("b", pin, "Bruno"); join("c", pin, "Carla")
        guest.start()
        assertEquals(ErrorReason.NOT_HOST, ready(guest).error)
        server.offline = true
        host.start()
        assertEquals(ErrorReason.NETWORK, ready(host).error)
        assertFalse(ready(host).busy)
        server.offline = false
        host.start()
        assertNull(ready(host).error)
        assertEquals(GameState.STARTING, ready(guest).lobby.session.state)
        assertTrue(ready(guest).lobby.inGame)
    }

    @Test fun jogo_rondaNormal_servidorPontuaERevelaATodos() = runTest {
        val (host, a, b, c) = fourPhones()
        host.start()
        pass(5_000)
        assertEquals("ainda na contagem: os telemóveis esperam um pouco depois do prazo", RoundPhase.COUNTDOWN, round(a).phase)
        pass(300) // o telemóvel do anfitrião pede para avançar
        assertEquals(RoundPhase.ANSWER, round(c).phase)
        assertEquals("Qual é a capital de Portugal?", round(c).question)
        assertNull("sem resposta certa antes da revelação", round(c).reveal)

        pass(2_000); a.answer(1)
        assertEquals(1, ready(a).myRound?.answer)
        a.answer(0)
        assertEquals(ErrorReason.ALREADY_ANSWERED, ready(a).error)
        pass(1_000); host.answer(1)
        b.answer(3)
        assertNull("cada um só vê a sua resposta", ready(c).myRound)
        assertEquals(listOf("a", "host", "b"), round(c).answered)
        assertEquals(RoundPhase.ANSWER, round(c).phase)

        pass(18_000) // o tempo acaba sem a Carla responder
        assertEquals(RoundPhase.REVEAL, round(c).phase)
        val scores = ready(c).lobby.players.associate { it.uid to it.score }
        assertEquals(mapOf("host" to 100, "a" to 125, "b" to 0, "c" to 0), scores)
        assertEquals(1, ready(a).lobby.myPlace)
        assertEquals(3, ready(c).lobby.myPlace)
        assertNull("o erro some quando a fase muda", ready(a).error)

        pass(11_000)
        assertEquals(2, round(a).n)
        assertNull("a resposta da ronda anterior não passa para a seguinte", ready(a).myRound)
    }

    @Test fun jogo_vaiOuRacha_escolhasSecretasEPontos() = runTest {
        val (host, a, b, c) = fourPhones()
        host.start()
        while (round(host).n < 3) pass(1_000) // rondas 1 e 2 sem ninguém responder
        assertEquals(RoundPhase.BET, round(a).phase)
        assertEquals("", round(a).question)
        a.bet(Bet.VAI); b.bet(Bet.RACHA); c.bet(Bet.VAI)
        assertEquals(Bet.VAI, ready(a).myRound?.bet)
        assertNull(ready(host).myRound)
        assertEquals(RoundPhase.BET, round(a).phase)
        host.bet(Bet.RACHA) // já escolheram todos: a pergunta abre logo
        assertEquals(RoundPhase.ANSWER, round(a).phase)
        b.answer(2)
        assertEquals(ErrorReason.NOT_YOUR_TURN, ready(b).error)
        pass(1_000); a.answer(2)
        c.answer(0) // quem arriscou já respondeu: revela
        assertEquals(RoundPhase.REVEAL, round(host).phase)
        val results = round(host).reveal!!.players
        assertEquals(225, results.getValue("a").delta)
        assertEquals(-100, results.getValue("c").delta)
        assertEquals(0, results.getValue("b").delta)
        assertEquals(Bet.RACHA, results.getValue("host").bet)
        assertEquals(mapOf("host" to 0, "a" to 225, "b" to 0, "c" to -100), ready(b).lobby.players.associate { it.uid to it.score })
    }

    @Test fun jogo_pausa_paraORelogioESoOAnfitriaoManda() = runTest {
        val (host, a) = fourPhones()
        host.start()
        pass(5_300)
        a.pause()
        assertEquals(ErrorReason.NOT_HOST, ready(a).error)
        pass(4_000)
        host.pause()
        assertEquals(GameState.PAUSED, ready(a).lobby.session.state)
        assertEquals(GameState.PLAYING, ready(a).lobby.playState)
        val left = ready(a).lobby.session.paused!!.remainingMs
        pass(120_000) // dois minutos em pausa: ninguém avança o jogo
        assertEquals(GameState.PAUSED, ready(a).lobby.session.state)
        a.answer(1)
        assertEquals(ErrorReason.BAD_STATE, ready(a).error)
        host.resume()
        assertEquals(GameState.PLAYING, ready(a).lobby.session.state)
        assertEquals(left, round(a).deadline - server.now)
        pass(left - 1_000)
        assertEquals(RoundPhase.ANSWER, round(a).phase)
        pass(2_000)
        assertEquals(RoundPhase.REVEAL, round(a).phase)
    }

    @Test fun jogo_inteiroAteAoFim_eJogarOutraVez() = runTest {
        val (host, a, b, c) = fourPhones()
        host.start()
        var guard = 0
        while (ready(host).lobby.session.state != GameState.FINISHED && guard++ < 2_000) {
            val r = round(host)
            if (r.phase == RoundPhase.BET && ready(a).myRound == null) { a.bet(Bet.VAI); b.bet(Bet.RACHA) }
            if (r.phase == RoundPhase.ANSWER && ready(a).myRound?.answer == null && (!r.vaiOrRacha || ready(a).myRound?.bet == Bet.VAI)) {
                a.answer(server.questions[r.n - 1].correct)
            }
            pass(500)
        }
        assertEquals(GameState.FINISHED, ready(c).lobby.session.state)
        // 6 rondas normais (100 + 25 de mais rápida) e 2 VAI ou RACHA (200 + 25)
        assertEquals(6 * 125 + 2 * 225, ready(c).lobby.players.first { it.uid == "a" }.score)
        assertEquals(1, ready(a).lobby.myPlace)
        assertEquals(2, ready(c).lobby.myPlace)
        a.playAgain()
        assertEquals(ErrorReason.NOT_HOST, ready(a).error)
        host.playAgain()
        assertEquals(GameState.WAITING, ready(c).lobby.session.state)
        assertFalse(ready(c).lobby.inGame)
        assertTrue(ready(c).lobby.players.all { it.score == 0 })
    }

    @Test fun jogo_anfitriaoSaiAMeio_oSeguintePassaAMandar() = runTest {
        val (host, a, b) = fourPhones()
        host.start()
        pass(5_300)
        host.leave()
        assertEquals(LobbyState.Closed(byMe = true), host.state.value)
        assertTrue(ready(a).lobby.amHost)
        assertFalse(ready(b).lobby.amHost)
        assertEquals(4, ready(b).lobby.players.size) // quem saiu continua na classificação, desligado
        a.pause()
        assertEquals(GameState.PAUSED, ready(b).lobby.session.state)
    }
}
