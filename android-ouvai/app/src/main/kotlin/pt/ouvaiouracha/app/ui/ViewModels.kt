package pt.ouvaiouracha.app.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import pt.ouvaiouracha.app.AppContainer
import pt.ouvaiouracha.domain.model.Avatar
import pt.ouvaiouracha.domain.model.Bet
import pt.ouvaiouracha.domain.model.MyRound
import pt.ouvaiouracha.domain.model.ErrorReason
import pt.ouvaiouracha.domain.model.GameException
import pt.ouvaiouracha.domain.model.GameLanguage
import pt.ouvaiouracha.domain.model.GameMode
import pt.ouvaiouracha.domain.model.Lobby
import pt.ouvaiouracha.domain.model.Profile
import pt.ouvaiouracha.domain.model.RoomOptions
import pt.ouvaiouracha.domain.model.Rules
import pt.ouvaiouracha.domain.model.TvDevice
import pt.ouvaiouracha.domain.model.TvStage
import pt.ouvaiouracha.domain.model.TvStatus

private fun Throwable.reason(): ErrorReason = (this as? GameException)?.reason ?: ErrorReason.UNKNOWN

// ---------- Início ----------

class HomeViewModel(container: AppContainer) : ViewModel() {
    val isConfigured: Boolean = container.isConfigured
    /** Sala onde o jogador estava, para poder voltar se a app fechou sem querer. */
    val lastSessionId: StateFlow<String?> = container.prefs.lastSessionId.stateIn(viewModelScope, SharingStarted.Eagerly, null)
}

// ---------- Criar jogo ----------

data class CreateState(
    val language: GameLanguage,
    val modes: Set<GameMode> = Rules.PLAYABLE_MODES,
    val maxPlayers: Int = 8,
    val adultContent: Boolean = false,
    val name: String = "",
    val avatar: Avatar = Avatar.RAIO,
    val loading: Boolean = false,
    val error: ErrorReason? = null,
    val createdSessionId: String? = null,
) {
    val canSubmit: Boolean get() = !loading && modes.isNotEmpty() && Rules.cleanName(name) != null
}

class CreateViewModel(private val container: AppContainer, defaultLanguage: GameLanguage) : ViewModel() {
    private val _state = MutableStateFlow(CreateState(language = defaultLanguage))
    val state = _state.asStateFlow()

    init {
        viewModelScope.launch {
            container.prefs.profile.first()?.let { p -> _state.update { it.copy(name = p.name, avatar = p.avatar) } }
        }
    }

    fun setLanguage(l: GameLanguage) = _state.update { it.copy(language = l) }
    /** Só se escolhem modos que o jogo já sabe jogar; os outros aparecem como «em breve». */
    fun toggleMode(m: GameMode) = _state.update {
        if (m !in Rules.PLAYABLE_MODES) it else it.copy(modes = if (m in it.modes) it.modes - m else it.modes + m, error = null)
    }
    fun changeMax(delta: Int) = _state.update { it.copy(maxPlayers = (it.maxPlayers + delta).coerceIn(Rules.MIN_PLAYERS, Rules.MAX_PLAYERS)) }
    fun setAdult(on: Boolean) = _state.update { it.copy(adultContent = on) }
    fun setName(n: String) = _state.update { it.copy(name = n, error = null) }
    fun setAvatar(a: Avatar) = _state.update { it.copy(avatar = a) }

    fun submit() {
        val s = _state.value
        if (s.loading) return
        _state.update { it.copy(loading = true, error = null) }
        viewModelScope.launch {
            try {
                val room = container.createRoom(RoomOptions(s.language, s.modes, s.maxPlayers, s.adultContent), Profile(s.name, s.avatar))
                _state.update { it.copy(loading = false, createdSessionId = room.sessionId) }
            } catch (e: Exception) {
                _state.update { it.copy(loading = false, error = e.reason()) }
            }
        }
    }

    fun consumed() = _state.update { it.copy(createdSessionId = null) }
}

// ---------- Entrar num jogo ----------

data class JoinState(
    val pin: String = "",
    val name: String = "",
    val avatar: Avatar = Avatar.COMETA,
    val loading: Boolean = false,
    val error: ErrorReason? = null,
    val joinedSessionId: String? = null,
) {
    val canSubmit: Boolean get() = !loading && pin.length == Rules.PIN_LENGTH && Rules.cleanName(name) != null
}

class JoinViewModel(private val container: AppContainer, initialPin: String) : ViewModel() {
    private val _state = MutableStateFlow(JoinState(pin = Rules.parsePin(initialPin).orEmpty()))
    val state = _state.asStateFlow()

    init {
        viewModelScope.launch {
            container.prefs.profile.first()?.let { p -> _state.update { it.copy(name = p.name, avatar = p.avatar) } }
        }
    }

    fun setPin(p: String) = _state.update { it.copy(pin = p, error = null) }
    fun setName(n: String) = _state.update { it.copy(name = n, error = null) }
    fun setAvatar(a: Avatar) = _state.update { it.copy(avatar = a) }

    /** Texto lido de um código QR; devolve false se não for de uma sala deste jogo. */
    fun onQrScanned(text: String): Boolean {
        val pin = Rules.pinFromQr(text, container.joinHosts) ?: return false
        _state.update { it.copy(pin = pin, error = null) }
        return true
    }

    fun submit() {
        val s = _state.value
        if (s.loading) return
        _state.update { it.copy(loading = true, error = null) }
        viewModelScope.launch {
            try {
                val joined = container.joinRoom(s.pin, Profile(s.name, s.avatar))
                _state.update { it.copy(loading = false, joinedSessionId = joined.sessionId) }
            } catch (e: Exception) {
                _state.update { it.copy(loading = false, error = e.reason()) }
            }
        }
    }

    fun consumed() = _state.update { it.copy(joinedSessionId = null) }
}

// ---------- Sala de espera ----------

sealed interface LobbyState {
    data object Loading : LobbyState
    data class Ready(
        val lobby: Lobby,
        val leaving: Boolean = false,
        val error: ErrorReason? = null,
        /** Há um pedido de jogo a caminho do servidor (começar, responder, pausar…). */
        val busy: Boolean = false,
        /** A minha escolha e a minha resposta na ronda em curso. */
        val mine: MyRound? = null,
    ) : LobbyState {
        /** A minha jogada nesta ronda, ou null se ainda não fiz nada. */
        val myRound: MyRound? get() = mine?.takeIf { it.n == lobby.session.round?.n }
    }
    /** A sala fechou, ou este jogador já não faz parte dela. */
    data class Closed(val byMe: Boolean) : LobbyState
}

class LobbyViewModel(private val container: AppContainer, private val sessionId: String) : ViewModel() {
    private val _state = MutableStateFlow<LobbyState>(LobbyState.Loading)
    val state = _state.asStateFlow()
    private var left = false

    // ----- TV (só o anfitrião) -----
    private val tvRetry = MutableStateFlow(0)
    private val amHost = _state.map { (it as? LobbyState.Ready)?.lobby?.amHost == true }.distinctUntilChanged()

    /** Estado da TV: sempre que o anfitrião fica ligado a uma TV, a sala é-lhe enviada sozinha. */
    @OptIn(kotlinx.coroutines.ExperimentalCoroutinesApi::class)
    val tv: StateFlow<TvStatus> = combine(amHost, tvRetry) { host, _ -> host }
        .flatMapLatest { host -> if (host) container.showOnTv(sessionId) else flowOf(TvStatus(TvStage.UNAVAILABLE)) }
        .stateIn(viewModelScope, SharingStarted.Eagerly, TvStatus(TvStage.UNAVAILABLE))
    val tvDevices: StateFlow<List<TvDevice>> = container.tv.devices
    /** Endereço do código QR desta sala (o mesmo que a TV mostra). */
    val joinUrl: String = container.joinUrl

    fun searchTvs() = container.tv.startDiscovery()
    fun stopSearchingTvs() = container.tv.stopDiscovery()
    fun connectTv(deviceId: String) { container.tv.connect(deviceId); container.tv.stopDiscovery() }
    fun disconnectTv() = container.tv.disconnect()
    fun retryTv() { tvRetry.value++ }

    override fun onCleared() { container.tv.stopDiscovery() }

    /** Hora do servidor, para os temporizadores do ecrã. */
    fun now(): Long = container.rooms.serverNow()

    private val lobbies = MutableStateFlow<Lobby?>(null)

    init {
        viewModelScope.launch {
            container.observeLobby(sessionId)
                .catch { emit(null) }
                .collect { lobby ->
                    if (left) return@collect
                    if (lobby == null || (lobby.players.isNotEmpty() && lobby.me == null)) {
                        // sala fechada, ou o anfitrião retirou-me (deixei de estar na lista de jogadores)
                        lobbies.value = null
                        container.prefs.setLastSessionId(null)
                        _state.value = LobbyState.Closed(byMe = false)
                    } else if (lobby.players.isNotEmpty()) {
                        lobbies.value = lobby
                        _state.update { old ->
                            val ready = old as? LobbyState.Ready ?: return@update LobbyState.Ready(lobby)
                            // um erro (por exemplo «o tempo acabou») só fica no ecrã até o jogo mudar de fase
                            val moved = ready.lobby.session.state != lobby.session.state || ready.lobby.session.round?.let { it.n to it.phase } != lobby.session.round?.let { it.n to it.phase }
                            ready.copy(lobby = lobby, error = if (moved) null else ready.error)
                        }
                    }
                }
        }
        // quando o prazo de uma fase acaba, este telemóvel pede ao servidor para avançar
        viewModelScope.launch { container.advanceWhenDue(lobbies) }
        // dar sinal de vida e pedir ao servidor que veja quem desapareceu (presença)
        viewModelScope.launch { container.keepPresence(lobbies) }
        viewModelScope.launch { try { container.rooms.syncClock() } catch (e: Exception) { /* fica com o relógio do telemóvel */ } }
        viewModelScope.launch {
            try {
                val uid = container.auth.ensureSignedIn()
                container.rooms.observeMine(sessionId, uid).catch { }.collect { m -> if (m != null) remember(m) }
            } catch (e: Exception) { /* sem sessão: a sala fecha pelo outro lado */ }
        }
    }

    /** Guarda a minha jogada: a mais recente ganha, e na mesma ronda nunca se perde o que já se sabia. */
    private fun remember(m: MyRound) = _state.update { old ->
        val ready = old as? LobbyState.Ready ?: return@update old
        val cur = ready.mine
        val merged = when {
            cur == null || m.n > cur.n -> m
            m.n == cur.n -> MyRound(m.n, m.bet ?: cur.bet, m.answer ?: cur.answer, m.vote ?: cur.vote, m.text.ifEmpty { cur.text }, m.truth ?: cur.truth)
            else -> cur
        }
        ready.copy(mine = merged)
    }

    private fun action(block: suspend () -> Unit) {
        val s = _state.value as? LobbyState.Ready ?: return
        if (s.busy) return
        _state.value = s.copy(busy = true, error = null)
        viewModelScope.launch {
            val error = try { block(); null } catch (e: Exception) { e.reason() }
            _state.update { (it as? LobbyState.Ready)?.copy(busy = false, error = error) ?: it }
        }
    }

    fun start() = action { container.rooms.startGame(sessionId) }
    fun pause() = action { container.rooms.pauseGame(sessionId) }
    fun resume() = action { container.rooms.resumeGame(sessionId) }
    fun playAgain() = action { container.rooms.playAgain(sessionId) }
    /** Só o anfitrião: retira um jogador da sala. */
    fun kick(uid: String) = action { container.rooms.kickPlayer(sessionId, uid) }

    fun bet(bet: Bet) {
        val n = (_state.value as? LobbyState.Ready)?.lobby?.session?.round?.n ?: return
        action { container.rooms.submitBet(sessionId, n, bet); remember(MyRound(n, bet, null)) }
    }

    fun answer(option: Int) {
        val n = (_state.value as? LobbyState.Ready)?.lobby?.session?.round?.n ?: return
        action { container.rooms.submitAnswer(sessionId, n, option); remember(MyRound(n, null, option)) }
    }

    /** Voto secreto: «yes», «no», ou o identificador do jogador escolhido. */
    fun vote(vote: String) {
        val n = (_state.value as? LobbyState.Ready)?.lobby?.session?.round?.n ?: return
        action { container.rooms.submitVote(sessionId, n, vote); remember(MyRound(n, null, null, vote)) }
    }

    /** «Feito!»: acaba a atuação ou a apresentação e abre a votação. */
    fun finishTurn() {
        val n = (_state.value as? LobbyState.Ready)?.lobby?.session?.round?.n ?: return
        action { container.rooms.finishTurn(sessionId, n) }
    }

    fun leave() {
        val s = _state.value as? LobbyState.Ready ?: return
        if (s.leaving) return
        _state.value = s.copy(leaving = true, error = null)
        viewModelScope.launch {
            try {
                left = true
                val wasHost = s.lobby.amHost
                container.leaveRoom(sessionId)
                if (wasHost) container.tv.disconnect() // a TV era deste anfitrião: fecha com ele
                _state.value = LobbyState.Closed(byMe = true)
            } catch (e: Exception) {
                left = false
                _state.update { (it as? LobbyState.Ready)?.copy(leaving = false, error = e.reason()) ?: it }
            }
        }
    }
}

// ---------- Definições ----------

data class SettingsState(val name: String = "", val avatar: Avatar = Avatar.RAIO, val saved: Boolean = false, val error: ErrorReason? = null)

class SettingsViewModel(private val container: AppContainer) : ViewModel() {
    private val _state = MutableStateFlow(SettingsState())
    val state = _state.asStateFlow()

    init {
        viewModelScope.launch {
            container.prefs.profile.first()?.let { p -> _state.update { it.copy(name = p.name, avatar = p.avatar) } }
        }
    }

    fun setName(n: String) = _state.update { it.copy(name = n, saved = false, error = null) }
    fun setAvatar(a: Avatar) = _state.update { it.copy(avatar = a, saved = false) }

    fun save() {
        val s = _state.value
        val name = Rules.cleanName(s.name)
        if (name == null) {
            _state.update { it.copy(error = ErrorReason.INVALID_NAME) }
            return
        }
        viewModelScope.launch {
            container.prefs.saveProfile(Profile(name, s.avatar))
            _state.update { it.copy(name = name, saved = true) }
        }
    }
}
