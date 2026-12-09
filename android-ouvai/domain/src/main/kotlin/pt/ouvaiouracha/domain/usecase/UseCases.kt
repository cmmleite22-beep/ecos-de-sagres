package pt.ouvaiouracha.domain.usecase

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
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
