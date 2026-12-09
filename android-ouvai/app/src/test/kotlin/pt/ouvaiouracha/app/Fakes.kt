package pt.ouvaiouracha.app

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.map
import pt.ouvaiouracha.domain.model.ErrorReason
import pt.ouvaiouracha.domain.model.GameException
import pt.ouvaiouracha.domain.model.GameSession
import pt.ouvaiouracha.domain.model.GameState
import pt.ouvaiouracha.domain.model.Player
import pt.ouvaiouracha.domain.model.Profile
import pt.ouvaiouracha.domain.model.RoomOptions
import pt.ouvaiouracha.domain.model.Rules
import pt.ouvaiouracha.domain.model.TvConnection
import pt.ouvaiouracha.domain.model.TvDevice
import pt.ouvaiouracha.domain.model.TvReply
import pt.ouvaiouracha.domain.repo.AuthRepository
import pt.ouvaiouracha.domain.repo.CreatedRoom
import pt.ouvaiouracha.domain.repo.JoinedRoom
import pt.ouvaiouracha.domain.repo.PreferencesRepository
import pt.ouvaiouracha.domain.repo.RoomRepository
import pt.ouvaiouracha.domain.repo.TvLink

/**
 * Servidor de teste em memória, só para os testes da app: aplica as mesmas regras de sala que as funções
 * reais (que têm os seus próprios testes contra o emulador do Firestore em functions-ouvai/test).
 */
class TestServer {
    data class Room(val session: GameSession, val players: List<Player>)

    val rooms = MutableStateFlow<Map<String, Room>>(emptyMap())
    var offline = false
    private var counter = 0

    private fun check() { if (offline) throw GameException(ErrorReason.NETWORK) }

    fun create(uid: String, o: RoomOptions, p: Profile): CreatedRoom {
        check()
        val id = "sala${++counter}"
        val pin = (123455 + counter).toString()
        val session = GameSession(id, pin, GameState.WAITING, uid, o.language, o.modes.toList(), o.maxPlayers, o.adultContent, 1)
        rooms.value += id to Room(session, listOf(Player(uid, p.name, p.avatar, 0, true, true, 0)))
        return CreatedRoom(id, pin)
    }

    fun join(uid: String, pin: String, p: Profile?): JoinedRoom {
        check()
        val room = rooms.value.values.firstOrNull { it.session.pin == pin && it.session.state != GameState.CANCELLED }
            ?: throw GameException(ErrorReason.PIN_NOT_FOUND)
        if (room.players.any { it.uid == uid }) return JoinedRoom(room.session.id, true)
        p ?: throw GameException(ErrorReason.INVALID_NAME)
        if (room.session.state != GameState.WAITING) throw GameException(ErrorReason.GAME_STARTED)
        if (room.players.size >= room.session.maxPlayers) throw GameException(ErrorReason.ROOM_FULL)
        if (room.players.any { Rules.nameKey(it.name) == Rules.nameKey(p.name) }) throw GameException(ErrorReason.NAME_TAKEN)
        val players = room.players + Player(uid, p.name, p.avatar, room.players.maxOf { it.seat } + 1, false, true, 0)
        rooms.value += room.session.id to Room(room.session.copy(playerCount = players.size), players)
        return JoinedRoom(room.session.id, false)
    }

    fun leave(uid: String, sessionId: String) {
        check()
        val room = rooms.value[sessionId] ?: throw GameException(ErrorReason.NOT_MEMBER)
        val rest = room.players.filter { it.uid != uid }
        rooms.value += sessionId to if (rest.isEmpty()) {
            Room(room.session.copy(state = GameState.CANCELLED, playerCount = 0), rest)
        } else {
            val host = if (room.session.hostUid == uid) rest.first().uid else room.session.hostUid
            Room(room.session.copy(hostUid = host, playerCount = rest.size), rest.map { it.copy(isHost = it.uid == host) })
        }
    }

    /** Como no servidor: só o anfitrião recebe convites, e cada um só serve uma vez. */
    val invites = mutableMapOf<String, String>()
    fun invite(uid: String, sessionId: String): String {
        check()
        val room = rooms.value[sessionId] ?: throw GameException(ErrorReason.NOT_MEMBER)
        if (room.session.hostUid != uid) throw GameException(ErrorReason.NOT_HOST)
        return "convite${++counter}".also { invites[sessionId] = it }
    }

    fun cancel(sessionId: String) {
        val room = rooms.value.getValue(sessionId)
        rooms.value += sessionId to Room(room.session.copy(state = GameState.CANCELLED), emptyList())
    }
}

class TestAuth(private val uid: String) : AuthRepository {
    override suspend fun ensureSignedIn() = uid
    override fun currentUid() = uid
}

class TestRooms(private val server: TestServer, private val uid: String) : RoomRepository {
    override suspend fun createRoom(options: RoomOptions, profile: Profile) = server.create(uid, options, profile)
    override suspend fun joinRoom(pin: String, profile: Profile?) = server.join(uid, pin, profile)
    override suspend fun leaveRoom(sessionId: String) = server.leave(uid, sessionId)
    override suspend fun startGame(sessionId: String) = Unit
    override suspend fun createTvInvite(sessionId: String) = server.invite(uid, sessionId)
    /** Como nas regras do Firestore: quem não é da sala não a vê. */
    override fun observeSession(sessionId: String): Flow<GameSession?> =
        server.rooms.map { r -> r[sessionId]?.takeIf { room -> room.players.any { it.uid == uid } }?.session }
    override fun observePlayers(sessionId: String): Flow<List<Player>> = server.rooms.map { it[sessionId]?.players.orEmpty() }
}

class TestPrefs : PreferencesRepository {
    override val profile = MutableStateFlow<Profile?>(null)
    override val lastSessionId = MutableStateFlow<String?>(null)
    override suspend fun saveProfile(profile: Profile) { this.profile.value = profile }
    override suspend fun setLastSessionId(id: String?) { lastSessionId.value = id }
}

/**
 * Televisão de teste, só para os testes da app: comporta-se como o recetor verdadeiro (troca o convite no
 * servidor de teste e responde pelo canal). A app real usa o Google Cast (CastTvLink).
 */
class TestTv(private val server: TestServer, available: Boolean = true) : TvLink {
    override val connection = MutableStateFlow<TvConnection>(if (available) TvConnection.Disconnected else TvConnection.Unavailable)
    override val devices = MutableStateFlow<List<TvDevice>>(emptyList())
    override val replies = MutableSharedFlow<TvReply>(extraBufferCapacity = 8)
    var found = listOf(TvDevice("tv-sala", "TV da Sala"), TvDevice("tv-quarto", "Quarto"))
    var answers = true
    var discovering = false
    /** Sala que a TV está a mostrar. */
    var showing: String? = null

    override fun startDiscovery() { discovering = true; devices.value = found }
    override fun stopDiscovery() { discovering = false }
    override fun connect(deviceId: String) {
        connection.value = TvConnection.Connected(found.first { it.id == deviceId }.name)
    }
    override fun disconnect() { showing = null; connection.value = TvConnection.Disconnected }
    /** A ligação cai (Wi-Fi) e volta sozinha. */
    fun dropAndResume() {
        val c = connection.value
        connection.value = TvConnection.Connecting((c as? TvConnection.Connected)?.deviceName)
        showing = null
        connection.value = c
    }
    override suspend fun sendAttach(sessionId: String, invite: String): Boolean {
        if (!answers) return true
        val ok = server.invites.remove(sessionId) == invite
        if (ok) showing = sessionId
        replies.emit(TvReply(sessionId, ok, if (ok) null else "invite-invalid"))
        return true
    }
}

/** Um telemóvel de teste ligado ao servidor de teste. */
fun testPhone(
    server: TestServer, uid: String, prefs: TestPrefs = TestPrefs(), configured: Boolean = true, tv: TvLink = TestTv(server),
) = AppContainer(
    TestAuth(uid), TestRooms(server, uid), prefs, configured, setOf("risca-e-arrisca.web.app"), tv,
    "https://risca-e-arrisca.web.app/ouvai/entrar/",
)
