package pt.ouvaiouracha.app

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.map
import pt.ouvaiouracha.domain.model.Bet
import pt.ouvaiouracha.domain.model.ErrorReason
import pt.ouvaiouracha.domain.model.MyRound
import pt.ouvaiouracha.domain.model.Paused
import pt.ouvaiouracha.domain.model.PlayerResult
import pt.ouvaiouracha.domain.model.Reveal
import pt.ouvaiouracha.domain.model.Round
import pt.ouvaiouracha.domain.model.RoundPhase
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
        if (room.session.state != GameState.WAITING) {
            // a meio do jogo ninguém é eliminado: fica desligado, e o anfitrião passa ao jogador ligado seguinte
            val heir = if (room.session.hostUid == uid) room.players.firstOrNull { it.uid != uid && it.connected }?.uid else null
            val host = heir ?: room.session.hostUid
            put(Room(room.session.copy(hostUid = host), room.players.map { it.copy(connected = it.connected && it.uid != uid, isHost = it.uid == host) }))
            return
        }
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

    // ---------- jogo: as mesmas regras do motor do servidor (functions-ouvai/src/game.ts), em memória ----------

    /** Hora do servidor de teste; os testes fazem o tempo passar. */
    var now = 1_000_000L
    data class Question(val text: String, val options: List<String>, val correct: Int, val category: String)
    val questions = listOf(
        Question("Qual é a capital de Portugal?", listOf("Porto", "Lisboa", "Coimbra", "Faro"), 1, "geo"),
        Question("Quantos lados tem um hexágono?", listOf("Seis", "Cinco", "Sete", "Oito"), 0, "science"),
        Question("Em que ano foi o 25 de Abril?", listOf("1968", "1980", "1974", "1910"), 2, "history"),
        Question("Quantos jogadores tem uma equipa de futebol em campo?", listOf("Nove", "Dez", "Doze", "Onze"), 3, "sport"),
        Question("Qual destes é um fruto?", listOf("Tomate", "Cenoura", "Alface", "Batata"), 0, "food"),
        Question("Qual é o maior oceano?", listOf("Atlântico", "Pacífico", "Índico", "Ártico"), 1, "geo"),
        Question("Quantas cordas tem um violino?", listOf("Seis", "Cinco", "Quatro", "Três"), 2, "culture"),
        Question("Qual é o animal terrestre mais rápido?", listOf("Leão", "Cavalo", "Gazela", "Chita"), 3, "nature"),
    )
    private class Action(var bet: Bet? = null, var answer: Int? = null, var ms: Long = 0)
    private val actions = mutableMapOf<String, MutableMap<String, Action>>()
    /** O que cada jogador pode ler de si próprio: chave «sala/jogador». */
    val mine = MutableStateFlow<Map<String, MyRound>>(emptyMap())

    private fun put(room: Room) { rooms.value += room.session.id to room }
    private fun room(uid: String, sessionId: String): Room {
        check()
        return rooms.value[sessionId]?.takeIf { r -> r.players.any { it.uid == uid } } ?: throw GameException(ErrorReason.NOT_MEMBER)
    }
    private fun host(uid: String, sessionId: String): Room =
        room(uid, sessionId).also { if (it.session.hostUid != uid) throw GameException(ErrorReason.NOT_HOST) }

    fun start(uid: String, sessionId: String) {
        val room = host(uid, sessionId)
        if (room.session.state != GameState.WAITING) throw GameException(ErrorReason.BAD_STATE)
        if (room.players.size < Rules.MIN_PLAYERS) throw GameException(ErrorReason.NOT_ENOUGH_PLAYERS)
        if (room.session.modes.none { it in Rules.PLAYABLE_MODES }) throw GameException(ErrorReason.MODES_NOT_READY)
        val round = Round(0, questions.size, RoundPhase.COUNTDOWN, now + 5_000, now)
        put(Room(room.session.copy(state = GameState.STARTING, round = round), room.players.map { it.copy(score = 0) }))
    }

    private fun begin(room: Room, n: Int) {
        actions[room.session.id] = mutableMapOf()
        val q = questions[n - 1]
        val vai = n % 3 == 0
        val round = if (vai) {
            Round(n, questions.size, RoundPhase.BET, now + 12_000, now, vaiOrRacha = true, category = q.category)
        } else {
            Round(n, questions.size, RoundPhase.ANSWER, now + 20_000, now, category = q.category, question = q.text, options = q.options)
        }
        put(Room(room.session.copy(state = GameState.PLAYING, round = round), room.players))
    }

    private fun open(room: Room) {
        val r = room.session.round!!
        val q = questions[r.n - 1]
        val anyVai = actions[room.session.id].orEmpty().values.any { it.bet == Bet.VAI }
        val round = r.copy(phase = RoundPhase.ANSWER, startedAt = now, deadline = now + if (anyVai) 20_000 else 5_000, answered = emptyList(), question = q.text, options = q.options)
        put(Room(room.session.copy(round = round), room.players))
    }

    private fun reveal(room: Room) {
        val r = room.session.round!!
        val q = questions[r.n - 1]
        val acts = actions[room.session.id].orEmpty()
        var fastest: String? = null
        var best = Long.MAX_VALUE
        val results = room.players.associate { p ->
            val a = acts[p.uid]
            val right = a?.answer == q.correct
            val bet = if (r.vaiOrRacha) (if (a?.bet == Bet.VAI) Bet.VAI else Bet.RACHA) else null
            val delta = when {
                !r.vaiOrRacha -> if (right) 100 else 0
                bet == Bet.RACHA -> 0
                right -> 200
                else -> -100
            }
            val counts = right && delta > 0
            if (counts && a!!.ms < best) { best = a.ms; fastest = p.uid }
            p.uid to PlayerResult(bet, if (bet == Bet.RACHA) null else a?.answer, counts, delta, 0)
        }.toMutableMap()
        fastest?.let { f -> results[f] = results.getValue(f).let { it.copy(delta = it.delta + 25, bonus = 25) } }
        val round = r.copy(phase = RoundPhase.REVEAL, startedAt = now, deadline = now + 10_000, reveal = Reveal(q.correct, fastest, results))
        put(Room(room.session.copy(state = GameState.RESULTS, round = round), room.players.map { it.copy(score = it.score + results.getValue(it.uid).delta) }))
    }

    fun advance(uid: String, sessionId: String, n: Int, phase: RoundPhase): Boolean {
        val room = room(uid, sessionId)
        val r = room.session.round
        if (r == null || room.session.state !in setOf(GameState.STARTING, GameState.PLAYING, GameState.RESULTS)) return false
        if (r.n != n || r.phase != phase) return false
        if (now < r.deadline) throw GameException(ErrorReason.TOO_EARLY)
        when (r.phase) {
            RoundPhase.COUNTDOWN -> begin(room, 1)
            RoundPhase.BET -> open(room)
            RoundPhase.ANSWER -> reveal(room)
            RoundPhase.REVEAL -> if (r.n >= r.total) {
                put(Room(room.session.copy(state = GameState.FINISHED, round = Round(r.n, r.total, RoundPhase.OVER, now, now)), room.players))
            } else {
                begin(room, r.n + 1)
            }
            RoundPhase.OVER -> Unit
        }
        return true
    }

    /** O tempo da fase acaba e outro telemóvel da sala pede para avançar (como aconteceria num jogo verdadeiro). */
    fun timeUp(sessionId: String) {
        val room = rooms.value.getValue(sessionId)
        val r = room.session.round!!
        now = maxOf(now, r.deadline)
        advance(room.session.hostUid, sessionId, r.n, r.phase)
    }

    private fun openRound(uid: String, sessionId: String, n: Int, phase: RoundPhase): Room {
        val room = room(uid, sessionId)
        val r = room.session.round
        if (room.session.state != GameState.PLAYING || r == null || r.phase != phase || r.n != n) throw GameException(ErrorReason.BAD_STATE)
        if (now > r.deadline) throw GameException(ErrorReason.TOO_LATE)
        return room
    }

    fun bet(uid: String, sessionId: String, n: Int, bet: Bet) {
        val room = openRound(uid, sessionId, n, RoundPhase.BET)
        val acts = actions.getOrPut(sessionId) { mutableMapOf() }
        if (acts[uid]?.bet != null) throw GameException(ErrorReason.ALREADY_ANSWERED)
        acts.getOrPut(uid) { Action() }.bet = bet
        mine.value += "$sessionId/$uid" to MyRound(n, bet, null)
        val r = room.session.round!!
        val updated = Room(room.session.copy(round = r.copy(answered = r.answered + uid)), room.players)
        put(updated)
        if (room.players.filter { it.connected }.all { acts[it.uid]?.bet != null }) open(updated)
    }

    fun answer(uid: String, sessionId: String, n: Int, answer: Int) {
        if (answer !in 0..3) throw GameException(ErrorReason.INVALID_ANSWER)
        val room = openRound(uid, sessionId, n, RoundPhase.ANSWER)
        val r = room.session.round!!
        val acts = actions.getOrPut(sessionId) { mutableMapOf() }
        val a = acts.getOrPut(uid) { Action() }
        if (a.answer != null) throw GameException(ErrorReason.ALREADY_ANSWERED)
        if (r.vaiOrRacha && a.bet != Bet.VAI) throw GameException(ErrorReason.NOT_YOUR_TURN)
        a.answer = answer
        a.ms = now - r.startedAt
        mine.value += "$sessionId/$uid" to MyRound(n, a.bet, answer)
        val updated = Room(room.session.copy(round = r.copy(answered = r.answered + uid)), room.players)
        put(updated)
        val expected = room.players.filter { it.connected && (!r.vaiOrRacha || acts[it.uid]?.bet == Bet.VAI) }
        if (expected.all { acts[it.uid]?.answer != null }) reveal(updated)
    }

    fun pause(uid: String, sessionId: String) {
        val room = host(uid, sessionId)
        val r = room.session.round
        if (r == null || room.session.state !in setOf(GameState.STARTING, GameState.PLAYING, GameState.RESULTS)) throw GameException(ErrorReason.BAD_STATE)
        pausedElapsed[sessionId] = now - r.startedAt
        put(Room(room.session.copy(state = GameState.PAUSED, paused = Paused(room.session.state, (r.deadline - now).coerceAtLeast(0))), room.players))
    }
    private val pausedElapsed = mutableMapOf<String, Long>()

    fun resume(uid: String, sessionId: String) {
        val room = host(uid, sessionId)
        val p = room.session.paused
        if (room.session.state != GameState.PAUSED || p == null) throw GameException(ErrorReason.BAD_STATE)
        val r = room.session.round!!
        put(Room(room.session.copy(state = p.state, paused = null, round = r.copy(deadline = now + p.remainingMs, startedAt = now - pausedElapsed.getValue(sessionId))), room.players))
    }

    fun playAgain(uid: String, sessionId: String) {
        val room = host(uid, sessionId)
        if (room.session.state != GameState.FINISHED) throw GameException(ErrorReason.BAD_STATE)
        val stay = room.players.filter { it.connected }.map { it.copy(score = 0) }
        put(Room(room.session.copy(state = GameState.WAITING, round = null, playerCount = stay.size), stay))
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
    override suspend fun startGame(sessionId: String) = server.start(uid, sessionId)
    override suspend fun createTvInvite(sessionId: String) = server.invite(uid, sessionId)
    override suspend fun advance(sessionId: String, round: Int, phase: RoundPhase) = server.advance(uid, sessionId, round, phase)
    override suspend fun submitBet(sessionId: String, round: Int, bet: Bet) = server.bet(uid, sessionId, round, bet)
    override suspend fun submitAnswer(sessionId: String, round: Int, answer: Int) = server.answer(uid, sessionId, round, answer)
    override suspend fun pauseGame(sessionId: String) = server.pause(uid, sessionId)
    override suspend fun resumeGame(sessionId: String) = server.resume(uid, sessionId)
    override suspend fun playAgain(sessionId: String) = server.playAgain(uid, sessionId)
    override fun observeMine(sessionId: String, uid: String): Flow<MyRound?> = server.mine.map { it["$sessionId/$uid"] }
    override fun serverNow(): Long = server.now
    override suspend fun syncClock() = Unit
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
