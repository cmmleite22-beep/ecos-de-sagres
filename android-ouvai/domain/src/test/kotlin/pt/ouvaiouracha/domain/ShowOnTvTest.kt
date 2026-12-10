package pt.ouvaiouracha.domain

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.flow.toList
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Test
import pt.ouvaiouracha.domain.model.ErrorReason
import pt.ouvaiouracha.domain.model.GameException
import pt.ouvaiouracha.domain.model.GameSession
import pt.ouvaiouracha.domain.model.Player
import pt.ouvaiouracha.domain.model.Profile
import pt.ouvaiouracha.domain.model.RoomOptions
import pt.ouvaiouracha.domain.model.TvConnection
import pt.ouvaiouracha.domain.model.TvDevice
import pt.ouvaiouracha.domain.model.TvReply
import pt.ouvaiouracha.domain.model.TvStage
import pt.ouvaiouracha.domain.model.TvStatus
import pt.ouvaiouracha.domain.repo.CreatedRoom
import pt.ouvaiouracha.domain.repo.JoinedRoom
import pt.ouvaiouracha.domain.repo.RoomRepository
import pt.ouvaiouracha.domain.repo.TvLink
import pt.ouvaiouracha.domain.usecase.ShowOnTv

/** TV de teste: regista o que o telemóvel envia e responde como o recetor verdadeiro responderia. */
private class FakeTv(var answer: (sessionId: String, invite: String) -> TvReply? = { s, _ -> TvReply(s, true) }) : TvLink {
    override val connection = MutableStateFlow<TvConnection>(TvConnection.Disconnected)
    override val devices = MutableStateFlow<List<TvDevice>>(emptyList())
    override val replies = MutableSharedFlow<TvReply>(extraBufferCapacity = 8)
    val sent = mutableListOf<String>()
    var sendWorks = true
    override fun startDiscovery() = Unit
    override fun stopDiscovery() = Unit
    override fun connect(deviceId: String) { connection.value = TvConnection.Connected("Sala") }
    override fun disconnect() { connection.value = TvConnection.Disconnected }
    override suspend fun sendAttach(sessionId: String, invite: String): Boolean {
        if (!sendWorks) return false
        sent += "$sessionId:$invite"
        answer(sessionId, invite)?.let { replies.emit(it) }
        return true
    }
}

private class InviteRooms : StubRooms() {
    var count = 0
    var error: ErrorReason? = null
    override suspend fun createTvInvite(sessionId: String): String {
        error?.let { throw GameException(it) }
        return "convite${++count}"
    }
    override suspend fun createRoom(options: RoomOptions, profile: Profile) = CreatedRoom("s1", "123456")
    override suspend fun joinRoom(pin: String, profile: Profile?) = JoinedRoom("s1", false)
    override suspend fun leaveRoom(sessionId: String) = Unit
    override suspend fun startGame(sessionId: String) = Unit
    override fun observeSession(sessionId: String): Flow<GameSession?> = emptyFlow()
    override fun observePlayers(sessionId: String): Flow<List<Player>> = emptyFlow()
}

@OptIn(ExperimentalCoroutinesApi::class)
class ShowOnTvTest {
    private fun stages(list: List<TvStatus>) = list.map { it.stage }

    @Test fun ligaPedeConviteEnviaEConfirma() = runTest(UnconfinedTestDispatcher()) {
        val tv = FakeTv(); val rooms = InviteRooms()
        val seen = mutableListOf<TvStatus>()
        val job = launch { ShowOnTv(rooms, tv)("s1").toList(seen) }
        assertEquals(listOf(TvStage.DISCONNECTED), stages(seen))
        tv.connect("tv")
        assertEquals(listOf(TvStage.DISCONNECTED, TvStage.ATTACHING, TvStage.SHOWING), stages(seen))
        assertEquals("Sala", seen.last().deviceName)
        assertEquals(listOf("s1:convite1"), tv.sent)
        job.cancel()
    }

    @Test fun depoisDeRecuperarALigacaoPedeConviteNovo() = runTest(UnconfinedTestDispatcher()) {
        val tv = FakeTv(); val rooms = InviteRooms()
        val seen = mutableListOf<TvStatus>()
        val job = launch { ShowOnTv(rooms, tv)("s1").toList(seen) }
        tv.connect("tv"); tv.disconnect(); tv.connect("tv")
        assertEquals(listOf("s1:convite1", "s1:convite2"), tv.sent) // os convites são de uso único
        assertEquals(TvStage.SHOWING, seen.last().stage)
        job.cancel()
    }

    @Test fun tvRecusaOuNaoResponde() = runTest(UnconfinedTestDispatcher()) {
        val refuses = FakeTv { s, _ -> TvReply(s, false, "invite-invalid") }
        val seen = mutableListOf<TvStatus>()
        val job = launch { ShowOnTv(InviteRooms(), refuses)("s1").toList(seen) }
        refuses.connect("tv")
        // espera um pouco: a recusa pode ser de um convite antigo e a confirmação do novo vir logo a seguir
        assertEquals(TvStage.ATTACHING, seen.last().stage)
        advanceTimeBy(4_100)
        assertEquals(TvStage.FAILED, seen.last().stage)
        job.cancel()

        val other = FakeTv { s, _ -> TvReply(s, false, "internal") }
        val seen3 = mutableListOf<TvStatus>()
        val job3 = launch { ShowOnTv(InviteRooms(), other)("s1").toList(seen3) }
        other.connect("tv")
        assertEquals(TvStage.FAILED, seen3.last().stage) // outros erros falham logo
        job3.cancel()

        val silent = FakeTv { _, _ -> null }
        val seen2 = mutableListOf<TvStatus>()
        val job2 = launch { ShowOnTv(InviteRooms(), silent, replyTimeoutMs = 1_000)("s1").toList(seen2) }
        silent.connect("tv")
        assertEquals(TvStage.ATTACHING, seen2.last().stage)
        advanceTimeBy(1_100)
        assertEquals(TvStage.FAILED, seen2.last().stage)
        job2.cancel()
    }

    /** Caso real (10/12/2026): a TV a frio demorou, o anfitrião tentou outra vez e a TV usou os dois convites. */
    @Test fun recusaDoConviteAntigoSeguidaDaConfirmacaoMostraASala() = runTest(UnconfinedTestDispatcher()) {
        val tv = FakeTv { _, _ -> null }
        val seen = mutableListOf<TvStatus>()
        val job = launch { ShowOnTv(InviteRooms(), tv)("s1").toList(seen) }
        tv.connect("tv")
        tv.replies.emit(TvReply("s1", false, "invite-invalid"))
        advanceTimeBy(500)
        tv.replies.emit(TvReply("s1", true))
        assertEquals(TvStage.SHOWING, seen.last().stage)
        job.cancel()
    }

    @Test fun respostaDeOutraSalaNaoConta() = runTest(UnconfinedTestDispatcher()) {
        val tv = FakeTv { _, _ -> TvReply("outra", true) }
        val seen = mutableListOf<TvStatus>()
        val job = launch { ShowOnTv(InviteRooms(), tv, replyTimeoutMs = 500)("s1").toList(seen) }
        tv.connect("tv")
        advanceTimeBy(600)
        assertEquals(TvStage.FAILED, seen.last().stage)
        job.cancel()
    }

    @Test fun semConviteOuSemEnvioFalhaSemRebentar() = runTest(UnconfinedTestDispatcher()) {
        val rooms = InviteRooms().apply { error = ErrorReason.NOT_HOST }
        val tv = FakeTv()
        val seen = mutableListOf<TvStatus>()
        val job = launch { ShowOnTv(rooms, tv)("s1").toList(seen) }
        tv.connect("tv")
        assertEquals(TvStage.FAILED, seen.last().stage)
        assertEquals(emptyList<String>(), tv.sent)
        job.cancel()

        val broken = FakeTv().apply { sendWorks = false }
        val seen2 = mutableListOf<TvStatus>()
        val job2 = launch { ShowOnTv(InviteRooms(), broken)("s1").toList(seen2) }
        broken.connect("tv")
        assertEquals(TvStage.FAILED, seen2.last().stage)
        job2.cancel()
    }

    @Test fun semCastNoTelemovel() = runTest(UnconfinedTestDispatcher()) {
        val tv = FakeTv().apply { connection.value = TvConnection.Unavailable }
        val seen = mutableListOf<TvStatus>()
        val job = launch { ShowOnTv(InviteRooms(), tv)("s1").toList(seen) }
        assertEquals(listOf(TvStage.UNAVAILABLE), stages(seen))
        job.cancel()
    }
}
