package pt.ouvaiouracha.domain.repo

import kotlinx.coroutines.flow.Flow
import pt.ouvaiouracha.domain.model.GameSession
import pt.ouvaiouracha.domain.model.HostAccess
import pt.ouvaiouracha.domain.model.StorePurchase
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
    // ----- jogo: o servidor valida o estado, o prazo e quem pede -----
    /** Pede para passar à fase seguinte quando o prazo acaba. Devolve false se a fase já tinha mudado. */
    suspend fun advance(sessionId: String, round: Int, phase: pt.ouvaiouracha.domain.model.RoundPhase): Boolean
    suspend fun submitBet(sessionId: String, round: Int, bet: pt.ouvaiouracha.domain.model.Bet)
    suspend fun submitAnswer(sessionId: String, round: Int, answer: Int)
    /** Voto secreto: «yes» ou «no» (desafio e bluff) ou o identificador de outro jogador («Quem É Que…?»). */
    suspend fun submitVote(sessionId: String, round: Int, vote: String)
    /** Quem atua (ou o anfitrião) acaba a atuação antes do tempo e abre a votação. */
    suspend fun finishTurn(sessionId: String, round: Int)
    suspend fun pauseGame(sessionId: String)
    suspend fun resumeGame(sessionId: String)
    suspend fun playAgain(sessionId: String)
    // ----- presença -----
    /** «Continuo aqui»: escreve o meu lastSeen com a hora do servidor (as regras só deixam isto). */
    suspend fun beat(sessionId: String)
    /** Pede ao servidor que marque quem deixou de dar sinal (e troque de anfitrião se for preciso). */
    suspend fun sweep(sessionId: String)
    /** Só o anfitrião: retira um jogador da sala (não pode voltar a entrar com o mesmo telemóvel). */
    suspend fun kickPlayer(sessionId: String, uid: String)
    /** A escolha e a resposta deste jogador na ronda em curso (mais ninguém as consegue ler). */
    fun observeMine(sessionId: String, uid: String): Flow<pt.ouvaiouracha.domain.model.MyRound?>
    /** Hora do servidor (ms), acertada a cada resposta do servidor. Os temporizadores contam por aqui. */
    fun serverNow(): Long
    /** Acerta o relógio pelo servidor (para quem abre a app a meio de um jogo). */
    suspend fun syncClock()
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
    /** Efeitos de som da app (ligados por omissão). */
    val soundOn: kotlinx.coroutines.flow.Flow<Boolean> get() = kotlinx.coroutines.flow.flowOf(true)
    suspend fun setSoundOn(on: Boolean) {}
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

/** Jogos grátis e compra «Anfitrião», guardados e confirmados no servidor. */
interface AccessRepository {
    suspend fun status(): HostAccess
    /** Envia ao servidor o token da Google Play; o servidor confirma com a Google antes de desbloquear. */
    suspend fun registerPurchase(token: String): HostAccess
}

/** A loja da Google Play no telemóvel (Play Billing). A app nunca vê dados de pagamento. */
interface PlayStore {
    /** Preço do desbloqueio na moeda do utilizador (por exemplo «3,99 €»), ou null se a loja não responder. */
    suspend fun price(): String?
    /** Abre a janela de pagamento da Google Play. */
    suspend fun buy(): StorePurchase
    /** Tokens das compras «anfitriao» que esta conta Google já fez (para restaurar noutro telemóvel). */
    suspend fun ownedTokens(): List<String>
}
