package pt.ouvaiouracha.domain.usecase

import pt.ouvaiouracha.domain.model.HostAccess
import pt.ouvaiouracha.domain.model.StorePurchase
import pt.ouvaiouracha.domain.model.UnlockResult
import pt.ouvaiouracha.domain.repo.AccessRepository
import pt.ouvaiouracha.domain.repo.PlayStore

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.flow.mapLatest
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.onSubscription
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.coroutines.launch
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
        if (!Rules.isValidRounds(options.rounds)) throw GameException(ErrorReason.INVALID_ROUNDS)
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
class ShowOnTv(
    private val rooms: RoomRepository,
    private val tv: TvLink,
    // uma TV que ainda está a abrir a app (Chromecast «a frio») pode demorar mais de 20 s a responder
    private val replyTimeoutMs: Long = 45_000,
    private val staleGraceMs: Long = 4_000,
) {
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
                            .filter { it.sessionId == sessionId }
                            // «convite inválido» pode ser a resposta atrasada a um convite anterior (já substituído):
                            // espera um pouco pela confirmação do convite novo antes de dar a ligação por falhada
                            .mapLatest { r -> if (!r.attached && r.reason == INVITE_INVALID) kotlinx.coroutines.delay(staleGraceMs); r }
                            .first()
                    }
                    reply?.attached == true
                } catch (e: GameException) {
                    false
                }
                emit(TvStatus(if (shown) TvStage.SHOWING else TvStage.FAILED, c.deviceName))
            }
        }
    }

    private companion object {
        const val INVITE_INVALID = "invite-invalid"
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

/**
 * Presença: enquanto estou numa sala dou sinal de vida a cada [beatMs]. Se me vejo ausente (perdi a rede e voltei)
 * ou, fora do jogo, vejo alguém sem dar sinal há mais de [staleMs], peço ao servidor que verifique com a hora dele.
 * Durante o jogo não é preciso pedir: quem avança de fase já faz essa verificação no servidor.
 */
class KeepPresence(
    private val rooms: RoomRepository,
    private val beatMs: Long = 25_000,
    private val staleMs: Long = 70_000,
    private val sweepEveryMs: Long = 20_000,
) {
    @OptIn(kotlinx.coroutines.ExperimentalCoroutinesApi::class)
    suspend operator fun invoke(lobby: kotlinx.coroutines.flow.StateFlow<Lobby?>) {
        var lastSweep = Long.MIN_VALUE / 2
        suspend fun check(l: Lobby) {
            if (needsSweep(l, rooms.serverNow()) && rooms.serverNow() - lastSweep > sweepEveryMs) {
                lastSweep = rooms.serverNow()
                try { rooms.sweep(l.session.id) } catch (e: Exception) { /* sem rede: volta a tentar no próximo sinal */ }
            }
        }
        lobby.map { it?.session?.id }.distinctUntilChanged().collectLatest { id ->
            if (id == null) return@collectLatest
            kotlinx.coroutines.coroutineScope {
                launch { lobby.collect { l -> if (l != null && l.session.id == id) check(l) } }
                while (true) {
                    try { rooms.beat(id) } catch (e: Exception) { /* sem rede: tenta no próximo */ }
                    lobby.value?.let { if (it.session.id == id) check(it) }
                    kotlinx.coroutines.delay(beatMs) // Long.MAX_VALUE: espera para sempre, sem agendar nada
                }
            }
        }
    }

    fun needsSweep(l: Lobby, now: Long): Boolean {
        val me = l.me
        if (me != null && me.away && !me.connected) return true
        if (l.session.state !in IDLE) return false
        return l.players.any { it.connected && it.uid != l.myUid && it.lastSeen > 0 && it.lastSeen < now - staleMs }
    }

    private companion object {
        val IDLE = setOf(GameState.WAITING, GameState.PAUSED, GameState.FINISHED)
    }
}

/**
 * Desbloquear o jogo: compra na Google Play, confirmação no servidor (só ele desbloqueia) e restauro de compras
 * antigas. Um token que o servidor recusa nunca desbloqueia nada no telemóvel.
 */
class Unlock(private val access: AccessRepository, private val store: PlayStore) {
    suspend fun status(): HostAccess = access.status()
    suspend fun price(): String? = try { store.price() } catch (e: Exception) { null }

    suspend fun buy(): UnlockResult = when (val p = store.buy()) {
        is StorePurchase.Bought -> confirm(listOf(p.token))
        StorePurchase.Pending -> UnlockResult.Pending
        StorePurchase.Cancelled -> UnlockResult.Cancelled
        StorePurchase.Unavailable -> UnlockResult.StoreUnavailable
        StorePurchase.Failed -> UnlockResult.Failed(ErrorReason.UNKNOWN)
    }

    suspend fun restore(): UnlockResult {
        val tokens = try { store.ownedTokens() } catch (e: Exception) { return UnlockResult.StoreUnavailable }
        if (tokens.isEmpty()) return UnlockResult.NothingToRestore
        return confirm(tokens)
    }

    private suspend fun confirm(tokens: List<String>): UnlockResult {
        var last: UnlockResult = UnlockResult.Pending
        for (t in tokens) {
            last = try {
                val a = access.registerPurchase(t)
                if (a.paid) return UnlockResult.Unlocked(a) else UnlockResult.Pending
            } catch (e: GameException) {
                UnlockResult.Failed(e.reason)
            } catch (e: Exception) {
                UnlockResult.Failed(ErrorReason.UNKNOWN)
            }
        }
        return last
    }
}
