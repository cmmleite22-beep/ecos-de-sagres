package pt.ouvaiouracha.domain.usecase

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.onSubscription
import kotlinx.coroutines.withTimeoutOrNull
import pt.ouvaiouracha.domain.model.TvConnection
import pt.ouvaiouracha.domain.model.TvStage
import pt.ouvaiouracha.domain.model.TvStatus
import pt.ouvaiouracha.domain.repo.TvLink
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.emitAll
import kotlinx.coroutines.flow.flow
import pt.ouvaiouracha.domain.model.ErrorReason
import pt.ouvaiouracha.domain.model.GameException
import pt.ouvaiouracha.domain.model.GameState
import pt.ouvaiouracha.domain.model.Lobby
import pt.ouvaiouracha.domain.model.Profile
import pt.ouvaiouracha.domain.model.RoomOptions
import pt.ouvaiouracha.domain.model.Rules
import pt.ouvaiouracha.domain.repo.AuthRepository
import pt.ouvaiouracha.domain.repo.CreatedRoom
import pt.ouvaiouracha.domain.repo.JoinedRoom
import pt.ouvaiouracha.domain.repo.PreferencesRepository
import pt.ouvaiouracha.domain.repo.RoomRepository

class CreateRoom(
    private val auth: AuthRepository,
    private val rooms: RoomRepository,
    private val prefs: PreferencesRepository,
) {
    suspend operator fun invoke(options: RoomOptions, profile: Profile): CreatedRoom {
        val name = Rules.cleanName(profile.name) ?: throw GameException(ErrorReason.INVALID_NAME)
        if (options.modes.isEmpty()) throw GameException(ErrorReason.INVALID_MODES)
        if (!Rules.isValidMaxPlayers(options.maxPlayers)) throw GameException(ErrorReason.INVALID_MAX)
        auth.ensureSignedIn()
        val clean = profile.copy(name = name)
        val room = rooms.createRoom(options, clean)
        prefs.saveProfile(clean)
        prefs.setLastSessionId(room.sessionId)
        return room
    }
}

class JoinRoom(
    private val auth: AuthRepository,
    private val rooms: RoomRepository,
    private val prefs: PreferencesRepository,
) {
    suspend operator fun invoke(rawPin: String, profile: Profile): JoinedRoom {
        val pin = Rules.parsePin(rawPin) ?: throw GameException(ErrorReason.INVALID_PIN)
        val name = Rules.cleanName(profile.name) ?: throw GameException(ErrorReason.INVALID_NAME)
        auth.ensureSignedIn()
        val clean = profile.copy(name = name)
        val joined = rooms.joinRoom(pin, clean)
        prefs.saveProfile(clean)
        prefs.setLastSessionId(joined.sessionId)
        return joined
    }
}

class LeaveRoom(private val rooms: RoomRepository, private val prefs: PreferencesRepository) {
    suspend operator fun invoke(sessionId: String) {
        rooms.leaveRoom(sessionId)
        prefs.setLastSessionId(null)
    }
}

class ObserveLobby(private val auth: AuthRepository, private val rooms: RoomRepository) {
    /** Emite a sala de espera em tempo real, ou null quando a sala deixou de existir para este jogador. */
    operator fun invoke(sessionId: String): Flow<Lobby?> = flow {
        val uid = auth.ensureSignedIn()
        emitAll(
            combine(rooms.observeSession(sessionId), rooms.observePlayers(sessionId)) { s, p ->
                if (s == null || s.state == GameState.CANCELLED) null else Lobby(s, p.sortedBy { it.seat }, uid)
            },
        )
    }
}

/**
 * Mostra a sala na TV: sempre que o telemóvel do anfitrião fica ligado a uma TV (primeira vez ou depois de
 * recuperar a ligação), pede um convite novo ao servidor, envia-o pelo canal Cast e espera que a TV confirme.
 */
class ShowOnTv(private val rooms: RoomRepository, private val tv: TvLink, private val replyTimeoutMs: Long = 15_000) {
    @OptIn(kotlinx.coroutines.ExperimentalCoroutinesApi::class)
    operator fun invoke(sessionId: String): Flow<TvStatus> = tv.connection.flatMapLatest { c ->
        when (c) {
            TvConnection.Unavailable -> flowOf(TvStatus(TvStage.UNAVAILABLE))
            TvConnection.Disconnected -> flowOf(TvStatus(TvStage.DISCONNECTED))
            is TvConnection.Connecting -> flowOf(TvStatus(TvStage.CONNECTING, c.deviceName))
            is TvConnection.Connected -> flow {
                emit(TvStatus(TvStage.ATTACHING, c.deviceName))
                val shown = try {
                    val invite = rooms.createTvInvite(sessionId)
                    val reply = withTimeoutOrNull(replyTimeoutMs) {
                        tv.replies
                            // só se envia depois de estar à escuta, para a resposta da TV nunca se perder
                            .onSubscription { if (!tv.sendAttach(sessionId, invite)) throw GameException(ErrorReason.UNKNOWN) }
                            .first { it.sessionId == sessionId }
                    }
                    reply?.attached == true
                } catch (e: GameException) {
                    false
                }
                emit(TvStatus(if (shown) TvStage.SHOWING else TvStage.FAILED, c.deviceName))
            }
        }
    }
}

/**
 * O servidor não tem temporizadores: quando o prazo de uma fase passa, os telemóveis da sala pedem para avançar,
 * e o servidor confirma a hora e a fase (pedidos a mais não fazem nada). Cada telemóvel espera um pouco mais
 * consoante o seu lugar, para não pedirem todos ao mesmo tempo.
 */
class AdvanceWhenDue(private val rooms: RoomRepository) {
    @OptIn(kotlinx.coroutines.ExperimentalCoroutinesApi::class)
    suspend operator fun invoke(lobby: Flow<Lobby?>) {
        lobby.map { l ->
            val r = l?.session?.round
            val active = l != null && l.session.state in ACTIVE && r != null && r.phase != pt.ouvaiouracha.domain.model.RoundPhase.OVER
            if (active) Due(l!!.session.id, r!!.n, r.phase, r.deadline, l.me?.seat ?: 0) else null
        }.distinctUntilChanged().collectLatest { due ->
            if (due == null) return@collectLatest
            kotlinx.coroutines.delay((due.deadline - rooms.serverNow() + 250 + due.seat * 200L).coerceAtLeast(0))
            repeat(MAX_TRIES) {
                try {
                    rooms.advance(due.sessionId, due.n, due.phase)
                    return@collectLatest
                } catch (e: GameException) {
                    when (e.reason) {
                        // relógios desacertados ou rede a falhar: tenta de novo daqui a pouco
                        ErrorReason.TOO_EARLY -> kotlinx.coroutines.delay(700)
                        ErrorReason.NETWORK, ErrorReason.UNKNOWN -> kotlinx.coroutines.delay(2_000)
                        else -> return@collectLatest
                    }
                }
            }
        }
    }

    private data class Due(val sessionId: String, val n: Int, val phase: pt.ouvaiouracha.domain.model.RoundPhase, val deadline: Long, val seat: Int)

    private companion object {
        val ACTIVE = setOf(GameState.STARTING, GameState.PLAYING, GameState.VOTING, GameState.RESULTS)
        const val MAX_TRIES = 8
    }
}
