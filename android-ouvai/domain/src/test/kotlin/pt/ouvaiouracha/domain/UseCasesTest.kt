package pt.ouvaiouracha.domain

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import pt.ouvaiouracha.domain.model.Avatar
import pt.ouvaiouracha.domain.model.ErrorReason
import pt.ouvaiouracha.domain.model.GameException
import pt.ouvaiouracha.domain.model.GameLanguage
import pt.ouvaiouracha.domain.model.GameMode
import pt.ouvaiouracha.domain.model.GameSession
import pt.ouvaiouracha.domain.model.GameState
import pt.ouvaiouracha.domain.model.Player
import pt.ouvaiouracha.domain.model.Profile
import pt.ouvaiouracha.domain.model.RoomOptions
import pt.ouvaiouracha.domain.repo.AuthRepository
import pt.ouvaiouracha.domain.repo.CreatedRoom
import pt.ouvaiouracha.domain.repo.JoinedRoom
import pt.ouvaiouracha.domain.repo.PreferencesRepository
import pt.ouvaiouracha.domain.repo.RoomRepository
import pt.ouvaiouracha.domain.usecase.CreateRoom
import pt.ouvaiouracha.domain.usecase.JoinRoom
import pt.ouvaiouracha.domain.usecase.LeaveRoom
import pt.ouvaiouracha.domain.usecase.ObserveLobby

/** Repositórios falsos só para testar os casos de uso; a app real usa o Firebase. */
private class FakeAuth : AuthRepository {
    var uid: String? = null
    override suspend fun ensureSignedIn(): String = (uid ?: "me").also { uid = it }
    override fun currentUid() = uid
}

private class FakeRooms : StubRooms() {
    val calls = mutableListOf<String>()
    val session = MutableStateFlow<GameSession?>(null)
    val players = MutableStateFlow<List<Player>>(emptyList())
    override suspend fun createRoom(options: RoomOptions, profile: Profile) = CreatedRoom("s1", "123456").also { calls += "create:${profile.name}" }
    override suspend fun joinRoom(pin: String, profile: Profile?) = JoinedRoom("s1", false).also { calls += "join:$pin:${profile?.name}" }
    override suspend fun leaveRoom(sessionId: String) { calls += "leave:$sessionId" }
    override suspend fun startGame(sessionId: String) { calls += "start:$sessionId" }
    override suspend fun createTvInvite(sessionId: String) = "convite".also { calls += "invite:$sessionId" }
    override fun observeSession(sessionId: String): Flow<GameSession?> = session
    override fun observePlayers(sessionId: String): Flow<List<Player>> = players
}

private class FakePrefs : PreferencesRepository {
    override val profile = MutableStateFlow<Profile?>(null)
    override val lastSessionId = MutableStateFlow<String?>(null)
    override suspend fun saveProfile(profile: Profile) { this.profile.value = profile }
    override suspend fun setLastSessionId(id: String?) { lastSessionId.value = id }
}

class UseCasesTest {
    private val options = RoomOptions(GameLanguage.PT_PT, setOf(GameMode.QUIZ), 8, false)

    private suspend fun reasonOf(block: suspend () -> Unit): ErrorReason? =
        try { block(); null } catch (e: GameException) { e.reason }

    @Test fun criarSalaGuardaPerfilESala() = runTest {
        val auth = FakeAuth(); val rooms = FakeRooms(); val prefs = FakePrefs()
        val room = CreateRoom(auth, rooms, prefs)(options, Profile("  Rita ", Avatar.GATA))
        assertEquals("123456", room.pin)
        assertEquals(listOf("create:Rita"), rooms.calls)
        assertEquals(Profile("Rita", Avatar.GATA), prefs.profile.value)
        assertEquals("s1", prefs.lastSessionId.value)
    }

    @Test fun criarSalaRecusaAntesDeIrAoServidor() = runTest {
        val rooms = FakeRooms()
        val create = CreateRoom(FakeAuth(), rooms, FakePrefs())
        assertEquals(ErrorReason.INVALID_NAME, reasonOf { create(options, Profile(" ", Avatar.GATA)) })
        assertEquals(ErrorReason.INVALID_MODES, reasonOf { create(options.copy(modes = emptySet()), Profile("Rita", Avatar.GATA)) })
        assertEquals(ErrorReason.INVALID_MAX, reasonOf { create(options.copy(maxPlayers = 11), Profile("Rita", Avatar.GATA)) })
        assertEquals(ErrorReason.INVALID_ROUNDS, reasonOf { create(options.copy(rounds = 2), Profile("Rita", Avatar.GATA)) })
        assertEquals(ErrorReason.INVALID_ROUNDS, reasonOf { create(options.copy(rounds = 21), Profile("Rita", Avatar.GATA)) })
        assertTrue(rooms.calls.isEmpty())
    }

    @Test fun entrarLimpaOPin() = runTest {
        val rooms = FakeRooms()
        JoinRoom(FakeAuth(), rooms, FakePrefs())("123 456", Profile("Rui", Avatar.POLVO))
        assertEquals(listOf("join:123456:Rui"), rooms.calls)
        assertEquals(ErrorReason.INVALID_PIN, reasonOf { JoinRoom(FakeAuth(), rooms, FakePrefs())("12", Profile("Rui", Avatar.POLVO)) })
    }

    @Test fun sairEsqueceASala() = runTest {
        val prefs = FakePrefs().apply { lastSessionId.value = "s1" }
        LeaveRoom(FakeRooms(), prefs)("s1")
        assertEquals(null, prefs.lastSessionId.value)
    }

    @Test fun salaDeEsperaSoDeixaComecarComQuatro() = runTest {
        val auth = FakeAuth().apply { uid = "me" }
        val rooms = FakeRooms()
        rooms.session.value = GameSession("s1", "123456", GameState.WAITING, "me", GameLanguage.PT_PT, listOf(GameMode.BLUFF, GameMode.WHO), 10, false, 3)
        fun p(uid: String, seat: Int) = Player(uid, uid, Avatar.DINO, seat, uid == "me", true, 0)
        rooms.players.value = listOf(p("c", 2), p("me", 0), p("b", 1))
        val lobby = ObserveLobby(auth, rooms)("s1")
        var l = lobby.first()!!
        assertEquals(listOf("me", "b", "c"), l.players.map { it.uid })
        assertTrue(l.amHost)
        assertFalse(l.canStart)
        assertEquals(1, l.missingPlayers)
        rooms.players.value = rooms.players.value + p("d", 3)
        l = lobby.first()!!
        assertTrue(l.canStart)
    }

    @Test fun naoAnfitriaoNuncaPodeComecar() = runTest {
        val auth = FakeAuth().apply { uid = "b" }
        val rooms = FakeRooms()
        rooms.session.value = GameSession("s1", "123456", GameState.WAITING, "me", GameLanguage.PT_PT, listOf(GameMode.QUIZ), 10, false, 4)
        rooms.players.value = (0..3).map { Player("u$it", "J$it", Avatar.DINO, it, it == 0, true, 0) }
        if (ObserveLobby(auth, rooms)("s1").first()!!.canStart) fail("só o anfitrião começa")
    }

    @Test fun salaCanceladaOuApagadaFechaASalaDeEspera() = runTest {
        val auth = FakeAuth().apply { uid = "me" }
        val rooms = FakeRooms()
        assertEquals(null, ObserveLobby(auth, rooms)("s1").first())
        rooms.session.value = GameSession("s1", "123456", GameState.CANCELLED, "me", GameLanguage.PT_PT, listOf(GameMode.QUIZ), 10, false, 0)
        assertEquals(null, ObserveLobby(auth, rooms)("s1").first())
    }
}
