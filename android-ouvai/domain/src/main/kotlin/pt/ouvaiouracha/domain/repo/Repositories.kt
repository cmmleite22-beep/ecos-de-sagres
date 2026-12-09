package pt.ouvaiouracha.domain.repo

import kotlinx.coroutines.flow.Flow
import pt.ouvaiouracha.domain.model.GameSession
import pt.ouvaiouracha.domain.model.Player
import pt.ouvaiouracha.domain.model.Profile
import pt.ouvaiouracha.domain.model.RoomOptions

/** Identidade anónima do telemóvel (Firebase Authentication na app). */
interface AuthRepository {
    /** Garante uma sessão anónima e devolve o identificador do utilizador. Mantém-se entre aberturas da app. */
    suspend fun ensureSignedIn(): String
    fun currentUid(): String?
}

data class CreatedRoom(val sessionId: String, val pin: String)
data class JoinedRoom(val sessionId: String, val rejoined: Boolean)

/** Salas: todas as alterações passam pelas funções do servidor; as leituras são em tempo real. */
interface RoomRepository {
    suspend fun createRoom(options: RoomOptions, profile: Profile): CreatedRoom
    suspend fun joinRoom(pin: String, profile: Profile?): JoinedRoom
    suspend fun leaveRoom(sessionId: String)
    suspend fun startGame(sessionId: String)
    /** Só o anfitrião: pede ao servidor um convite de uso único para a TV. */
    suspend fun createTvInvite(sessionId: String): String
    fun observeSession(sessionId: String): Flow<GameSession?>
    fun observePlayers(sessionId: String): Flow<List<Player>>
}

/** Preferências guardadas no telemóvel. */
interface PreferencesRepository {
    val profile: Flow<Profile?>
    suspend fun saveProfile(profile: Profile)
    /** Última sala em que o jogador esteve, para voltar se a app fechar sem querer. */
    val lastSessionId: Flow<String?>
    suspend fun setLastSessionId(id: String?)
}

/**
 * Ligação à TV pelo Google Cast. O canal só leva duas coisas: qual é a sala e um convite de uso único.
 * O estado do jogo nunca passa por aqui: a TV lê-o do servidor, tal como os telemóveis.
 */
interface TvLink {
    val connection: kotlinx.coroutines.flow.StateFlow<pt.ouvaiouracha.domain.model.TvConnection>
    /** Televisões encontradas enquanto a procura está ativa. */
    val devices: kotlinx.coroutines.flow.StateFlow<List<pt.ouvaiouracha.domain.model.TvDevice>>
    val replies: kotlinx.coroutines.flow.SharedFlow<pt.ouvaiouracha.domain.model.TvReply>
    fun startDiscovery()
    fun stopDiscovery()
    fun connect(deviceId: String)
    fun disconnect()
    /** Envia a sala e o convite à TV. Devolve false se a mensagem não saiu. */
    suspend fun sendAttach(sessionId: String, invite: String): Boolean
}
