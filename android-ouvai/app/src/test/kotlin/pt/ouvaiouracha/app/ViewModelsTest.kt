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
        assertEquals(listOf(GameMode.QUIZ, GameMode.CHALLENGES, GameMode.WHO), room.session.modes)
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
}
