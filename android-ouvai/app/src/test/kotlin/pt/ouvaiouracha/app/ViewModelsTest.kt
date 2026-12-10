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
import pt.ouvaiouracha.app.ui.UnlockMessage
import pt.ouvaiouracha.domain.model.StorePurchase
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

    private fun hostCreates(max: Int = 10, modes: Set<GameMode> = setOf(GameMode.QUIZ), rounds: Int? = null): Pair<String, String> {
        val vm = CreateViewModel(testPhone(server, "host"), GameLanguage.PT_PT)
        vm.setName("Rita")
        rounds?.let(vm::setRounds)
        GameMode.entries.filter { it !in modes }.forEach(vm::toggleMode) // por omissão vêm os quatro modos escolhidos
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
        assertEquals(setOf(GameMode.QUIZ, GameMode.CHALLENGES, GameMode.WHO), room.session.modes.toSet()) // vêm todos escolhidos; tirou-se o bluff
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
        val (id, pin) = hostCreates(modes = setOf(GameMode.BLUFF, GameMode.WHO))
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
        dispatcher.scheduler.advanceTimeBy(30_000)
        assertEquals(TvStage.ATTACHING, host.tv.value.stage) // uma TV a abrir a app pode demorar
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
    private fun fourPhones(modes: Set<GameMode> = setOf(GameMode.QUIZ), rounds: Int? = null): List<LobbyViewModel> {
        val (id, pin) = hostCreates(max = 8, modes = modes, rounds = rounds)
        listOf("a" to "Ana", "b" to "Bruno", "c" to "Carla").forEach { (uid, name) -> join(uid, pin, name) }
        return listOf("host", "a", "b", "c").map { LobbyViewModel(testPhone(server, it), id) }
    }

    @Test fun salaDeEspera_quizComecaADoisEAvisaQueOBluffFicaDeFora() = runTest {
        val (id, pin) = hostCreates(modes = setOf(GameMode.QUIZ, GameMode.WHO))
        val lobby = LobbyViewModel(testPhone(server, "host"), id)
        fun ready() = (lobby.state.value as LobbyState.Ready).lobby
        assertEquals(1, ready().missingPlayers)
        assertFalse(ready().canStart)
        join("a", pin, "Ana")
        assertEquals(0, ready().missingPlayers)
        assertTrue(ready().canStart)
        assertTrue(ready().groupModesLeftOut)
        lobby.start()
        assertNull((lobby.state.value as LobbyState.Ready).error)
        assertEquals(GameState.STARTING, ready().session.state)
    }

    @Test fun jogo_soOAnfitriaoComecaEPrecisaDeQuatro() = runTest {
        val (id, pin) = hostCreates(max = 8, modes = setOf(GameMode.WHO))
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
        val (host, a, b, c) = fourPhones(rounds = 8) // o anfitrião escolhe 8 rondas (uma pergunta de teste para cada)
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

        // 2.º jogo na mesma sala: recomeça na ronda 1 e a jogada da última ronda do 1.º jogo não pode ficar a contar
        // (caso real de 10/12/2026: escolhia VAI, a app dizia «ficaste de fora» e o servidor tirava 100)
        host.start()
        assertNull(ready(a).myRound)
        guard = 0
        while (ready(host).lobby.session.state != GameState.FINISHED && guard++ < 2_000) {
            val r = round(host)
            if (r.phase == RoundPhase.BET && ready(a).myRound == null) {
                a.bet(Bet.VAI); b.bet(Bet.RACHA)
                assertEquals("a app mostra a escolha que acabou de fazer", Bet.VAI, ready(a).myRound?.bet)
            }
            if (r.phase == RoundPhase.ANSWER && ready(a).myRound?.answer == null && (!r.vaiOrRacha || ready(a).myRound?.bet == Bet.VAI)) {
                a.answer(server.questions[r.n - 1].correct)
            }
            pass(500)
        }
        assertEquals(6 * 125 + 2 * 225, ready(c).lobby.players.first { it.uid == "a" }.score)
    }

    // ---------- fase 4: desafios, bluff e votação ----------

    private fun scores(vm: LobbyViewModel) = ready(vm).lobby.players.associate { it.uid to it.score }

    @Test fun desafio_umAtuaOsOutrosVotamEOServidorPontua() = runTest {
        val (host, a, b, c) = fourPhones(setOf(GameMode.CHALLENGES))
        host.start()
        pass(5_300)
        assertEquals(RoundPhase.SHOW, round(a).phase)
        assertEquals(GameMode.CHALLENGES, round(a).mode)
        assertEquals("host", round(a).actor) // a vez roda pelos lugares, a começar no primeiro
        assertEquals("Canta os parabéns como se fosses um cantor de ópera.", round(c).question)
        a.vote("yes")
        assertEquals("ainda não se vota", ErrorReason.BAD_STATE, ready(a).error)
        a.finishTurn()
        assertEquals("só quem atua ou o anfitrião acaba a atuação", ErrorReason.NOT_YOUR_TURN, ready(a).error)
        host.finishTurn()
        assertEquals(RoundPhase.VOTE, round(a).phase)
        assertEquals(GameState.VOTING, ready(a).lobby.session.state)
        host.vote("yes")
        assertEquals("quem atua não vota", ErrorReason.NOT_YOUR_TURN, ready(host).error)
        a.vote("yes"); b.vote("no")
        assertEquals("yes", ready(a).myRound?.vote)
        assertNull("cada um só vê o seu voto", ready(c).myRound)
        assertNull("sem contagem antes da revelação", round(c).reveal)
        a.vote("no")
        assertEquals(ErrorReason.ALREADY_ANSWERED, ready(a).error)
        c.vote("yes") // já votaram todos: revela sem esperar pelo relógio
        assertEquals(RoundPhase.REVEAL, round(host).phase)
        val reveal = round(host).reveal!!
        assertTrue(reveal.approved)
        assertEquals(2 to 1, reveal.yes to reveal.no)
        assertEquals(mapOf("host" to 100, "a" to 0, "b" to 0, "c" to 0), scores(b))
        pass(11_000)
        assertEquals(2, round(a).n)
        assertEquals("a", round(a).actor)
        assertNull("o voto da ronda anterior não passa para a seguinte", ready(a).myRound)
    }

    @Test fun desafio_vaiOuRacha_soQuemAtuaEscolhe() = runTest {
        val (host, a, b, c) = fourPhones(setOf(GameMode.CHALLENGES))
        host.start()
        while (round(host).n < 3) pass(1_000) // rondas 1 e 2 pelo relógio, sem votos
        assertEquals(RoundPhase.BET, round(a).phase)
        assertEquals("b", round(a).actor)
        assertEquals("o desafio só aparece depois da escolha", "", round(a).question)
        assertEquals("dance", round(a).category)
        a.bet(Bet.VAI)
        assertEquals(ErrorReason.NOT_YOUR_TURN, ready(a).error)
        val before = scores(host).getValue("b")
        b.bet(Bet.VAI)
        assertEquals(RoundPhase.SHOW, round(c).phase)
        assertEquals("Dança como um robô durante dez segundos.", round(c).question)
        b.finishTurn()
        host.vote("no"); a.vote("no"); c.vote("yes")
        assertEquals(RoundPhase.REVEAL, round(c).phase)
        assertEquals(-100, round(c).reveal!!.players.getValue("b").delta)
        assertEquals(before - 100, scores(host).getValue("b"))
        while (round(host).n < 6) pass(1_000)
        assertEquals(RoundPhase.BET, round(a).phase)
        val actor = listOf(host, a, b, c)[listOf("host", "a", "b", "c").indexOf(round(a).actor)]
        actor.bet(Bet.RACHA) // joga pelo seguro: passa a vez sem atuar
        assertEquals(RoundPhase.REVEAL, round(a).phase)
        assertTrue(round(a).reveal!!.skipped)
        assertEquals("", round(a).question)
    }

    @Test fun bluff_soQuemApresentaSabeAVerdade() = runTest {
        val (host, a, b, c) = fourPhones(setOf(GameMode.BLUFF))
        host.start()
        pass(5_300)
        assertEquals(RoundPhase.TELL, round(a).phase)
        assertEquals("host", round(a).actor)
        assertEquals("a afirmação ainda não é pública", "", round(a).question)
        assertEquals("Os polvos têm três corações.", ready(host).myRound?.text)
        assertEquals(true, ready(host).myRound?.truth)
        assertNull(ready(a).myRound)
        host.finishTurn()
        assertEquals(RoundPhase.VOTE, round(a).phase)
        assertEquals("Os polvos têm três corações.", round(a).question)
        a.vote("no"); b.vote("no")
        assertNull(round(c).reveal)
        c.vote("yes")
        val reveal = round(host).reveal!!
        assertEquals(true, reveal.truth)
        assertEquals(2, reveal.fooled)
        assertTrue(reveal.why.isNotEmpty())
        // quem acertou +50; quem apresentou enganou dois em três: +100
        assertEquals(mapOf("host" to 100, "a" to 0, "b" to 0, "c" to 50), scores(a))
    }

    @Test fun quemEQue_votoSecretoNumJogador() = runTest {
        val (host, a, b, c) = fourPhones(setOf(GameMode.WHO))
        host.start()
        pass(5_300)
        assertEquals(RoundPhase.VOTE, round(a).phase)
        assertEquals(GameState.VOTING, ready(a).lobby.session.state)
        assertEquals("Quem é mais provável que se perca numa viagem?", round(a).question)
        a.vote("a")
        assertEquals("ninguém vota em si próprio", ErrorReason.INVALID_ANSWER, ready(a).error)
        host.vote("a"); a.vote("b"); b.vote("a")
        assertEquals("a", ready(host).myRound?.vote)
        assertNull(round(c).reveal)
        c.vote("a")
        val reveal = round(host).reveal!!
        assertEquals(mapOf("a" to 3, "b" to 1), reveal.counts)
        assertEquals(listOf("a"), reveal.top)
        assertEquals(mapOf("host" to 50, "a" to 0, "b" to 50, "c" to 50), scores(a))
    }

    @Test fun quatroModos_dezRondasAlternadasAteAoFim() = runTest {
        val (host, a, b, c) = fourPhones(GameMode.entries.toSet())
        host.start()
        val seen = mutableListOf<GameMode>()
        var guard = 0
        while (ready(host).lobby.session.state != GameState.FINISHED && guard++ < 4_000) {
            val r = round(host)
            if (r.n > seen.size) seen += r.mode
            if (r.phase == RoundPhase.VOTE && r.mode == GameMode.WHO && ready(a).myRound?.vote == null) { a.vote("b"); c.vote("b") }
            pass(500)
        }
        assertEquals(GameState.FINISHED, ready(c).lobby.session.state)
        assertEquals(10, round(b).total)
        assertEquals(
            listOf(GameMode.QUIZ, GameMode.CHALLENGES, GameMode.BLUFF, GameMode.WHO, GameMode.QUIZ, GameMode.CHALLENGES, GameMode.BLUFF, GameMode.WHO, GameMode.QUIZ, GameMode.CHALLENGES),
            seen,
        )
        assertEquals("dois «Quem É Que…?» em que a Ana e a Carla votaram no mais votado", 100, scores(host).getValue("a"))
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

    // ---------- jogos grátis e compra «Anfitrião» ----------

    @Test fun gratis_oitoJogosDepoisAbreAJanelaEComprarComecaLogo() = runTest {
        val vms = fourPhones()
        val host = vms[0]
        server.freeUsed["host"] = 7
        host.start()
        assertEquals("o 8.º jogo ainda é grátis", GameState.STARTING, ready(host).lobby.session.state)
        assertEquals(0, host.access.value!!.freeLeft)
        // volta à sala de espera e tenta o 9.º
        val id = ready(host).lobby.session.id
        server.rooms.value = server.rooms.value + (id to server.rooms.value.getValue(id).let { r -> r.copy(session = r.session.copy(state = GameState.FINISHED)) })
        host.playAgain()
        host.start()
        assertNull("não é um erro: abre a janela", ready(host).error)
        assertEquals(GameState.WAITING, ready(host).lobby.session.state)
        assertEquals("3,99 €", host.unlock.value!!.price)
        host.buyUnlock()
        assertNull(host.unlock.value)
        assertTrue(host.access.value!!.paid)
        assertEquals("depois de comprar o jogo começa sozinho", GameState.STARTING, ready(host).lobby.session.state)
        assertEquals(8, server.freeUsed["host"]) // jogos pagos já não contam
    }

    @Test fun gratis_cancelarPendenteERestaurar() = runTest {
        val store = TestStore(server)
        val (id, pin) = hostCreates(max = 8)
        listOf("a" to "Ana", "b" to "Bruno", "c" to "Carla").forEach { (uid, name) -> join(uid, pin, name) }
        val host = LobbyViewModel(testPhone(server, "host", store = store), id)
        server.freeUsed["host"] = 8
        host.start()
        store.next = StorePurchase.Cancelled
        host.buyUnlock()
        assertEquals(UnlockMessage.CANCELLED, host.unlock.value!!.message)
        assertFalse(host.unlock.value!!.working)
        store.next = StorePurchase.Pending
        host.buyUnlock()
        assertEquals(UnlockMessage.PENDING, host.unlock.value!!.message)
        host.restoreUnlock()
        assertEquals(UnlockMessage.NOTHING_TO_RESTORE, host.unlock.value!!.message)
        // compra feita noutro telemóvel com a mesma conta Google
        server.playPurchases["comprado-antes"] = true
        store.owned += "comprado-antes"
        host.restoreUnlock()
        assertNull(host.unlock.value)
        assertEquals(GameState.STARTING, ready(host).lobby.session.state)
    }

    @Test fun gratis_convidadosNuncaPagamEContaQuemCriouASala() = runTest {
        val vms = fourPhones()
        server.freeUsed["a"] = 8 // a Ana já gastou os seus, mas aqui é convidada
        vms[0].start()
        assertEquals(GameState.STARTING, ready(vms[1]).lobby.session.state)
        assertEquals(1, server.freeUsed["host"])
        assertEquals(8, server.freeUsed["a"])
        assertNull("o convidado não vê a linha dos jogos grátis", vms[1].access.value)
    }

    @Test fun gratis_compraUsadaEmDemasiadosTelemoveis() = runTest {
        server.playPurchases["partilhada"] = true
        (1..5).forEach { server.registerPurchase("t$it", "partilhada") }
        val store = TestStore(server).apply { owned += "partilhada" }
        val vm = SettingsViewModel(testPhone(server, "sexto", store = store))
        vm.restore()
        assertEquals(UnlockMessage.LIMIT, vm.state.value.restoreMessage)
        assertFalse(vm.state.value.access!!.paid)
    }

    @Test fun definicoes_mostraJogosGratisERestauraCompra() = runTest {
        server.freeUsed["a"] = 3
        val store = TestStore(server)
        val vm = SettingsViewModel(testPhone(server, "a", store = store))
        assertEquals(5, vm.state.value.access!!.freeLeft)
        vm.restore()
        assertEquals(UnlockMessage.NOTHING_TO_RESTORE, vm.state.value.restoreMessage)
        server.playPurchases["x"] = true; store.owned += "x"
        vm.restore()
        assertTrue(vm.state.value.restored)
        assertTrue(vm.state.value.access!!.paid)
    }
}
