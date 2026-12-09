package pt.ouvaiouracha.domain

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.emptyFlow
import pt.ouvaiouracha.domain.model.Bet
import pt.ouvaiouracha.domain.model.GameSession
import pt.ouvaiouracha.domain.model.MyRound
import pt.ouvaiouracha.domain.model.Player
import pt.ouvaiouracha.domain.model.Profile
import pt.ouvaiouracha.domain.model.RoomOptions
import pt.ouvaiouracha.domain.model.RoundPhase
import pt.ouvaiouracha.domain.repo.CreatedRoom
import pt.ouvaiouracha.domain.repo.JoinedRoom
import pt.ouvaiouracha.domain.repo.RoomRepository

/** Base para os repositórios de teste: cada teste só escreve as operações que lhe interessam. */
open class StubRooms : RoomRepository {
    override suspend fun createRoom(options: RoomOptions, profile: Profile) = CreatedRoom("s1", "123456")
    override suspend fun joinRoom(pin: String, profile: Profile?) = JoinedRoom("s1", false)
    override suspend fun leaveRoom(sessionId: String) = Unit
    override suspend fun startGame(sessionId: String) = Unit
    override suspend fun createTvInvite(sessionId: String) = "convite"
    override suspend fun advance(sessionId: String, round: Int, phase: RoundPhase) = true
    override suspend fun submitBet(sessionId: String, round: Int, bet: Bet) = Unit
    override suspend fun submitAnswer(sessionId: String, round: Int, answer: Int) = Unit
    override suspend fun submitVote(sessionId: String, round: Int, vote: String) = Unit
    override suspend fun finishTurn(sessionId: String, round: Int) = Unit
    override suspend fun pauseGame(sessionId: String) = Unit
    override suspend fun resumeGame(sessionId: String) = Unit
    override suspend fun playAgain(sessionId: String) = Unit
    override suspend fun beat(sessionId: String) = Unit
    override suspend fun sweep(sessionId: String) = Unit
    override suspend fun kickPlayer(sessionId: String, uid: String) = Unit
    override fun observeMine(sessionId: String, uid: String): Flow<MyRound?> = emptyFlow()
    override fun serverNow(): Long = 0
    override suspend fun syncClock() = Unit
    override fun observeSession(sessionId: String): Flow<GameSession?> = emptyFlow()
    override fun observePlayers(sessionId: String): Flow<List<Player>> = emptyFlow()
}
