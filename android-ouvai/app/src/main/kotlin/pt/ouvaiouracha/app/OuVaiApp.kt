package pt.ouvaiouracha.app

import android.app.Application
import pt.ouvaiouracha.app.data.CastTvLink
import pt.ouvaiouracha.app.data.DataStorePreferences
import pt.ouvaiouracha.app.data.FirebaseAuthRepository
import pt.ouvaiouracha.app.data.FirebaseBackend
import pt.ouvaiouracha.app.data.FirebaseRoomRepository
import pt.ouvaiouracha.app.data.PlayBillingStore
import pt.ouvaiouracha.app.sound.SoundPlayer
import pt.ouvaiouracha.app.sound.SoundPoolPlayer
import kotlinx.coroutines.MainScope
import pt.ouvaiouracha.domain.repo.AccessRepository
import pt.ouvaiouracha.domain.repo.AuthRepository
import pt.ouvaiouracha.domain.repo.PlayStore
import pt.ouvaiouracha.domain.usecase.Unlock
import pt.ouvaiouracha.domain.repo.PreferencesRepository
import pt.ouvaiouracha.domain.repo.RoomRepository
import pt.ouvaiouracha.domain.repo.TvLink
import pt.ouvaiouracha.domain.usecase.AdvanceWhenDue
import pt.ouvaiouracha.domain.usecase.KeepPresence
import pt.ouvaiouracha.domain.usecase.CreateRoom
import pt.ouvaiouracha.domain.usecase.JoinRoom
import pt.ouvaiouracha.domain.usecase.LeaveRoom
import pt.ouvaiouracha.domain.usecase.ObserveLobby
import pt.ouvaiouracha.domain.usecase.ShowOnTv

/** Tudo o que os ecrãs precisam, criado uma vez. Os testes trocam os repositórios por versões de teste. */
class AppContainer(
    val auth: AuthRepository,
    val rooms: RoomRepository,
    val prefs: PreferencesRepository,
    val isConfigured: Boolean,
    val joinHosts: Set<String>,
    val tv: TvLink,
    /** Endereço que o código QR abre (comando web, ou a app se estiver instalada). */
    val joinUrl: String,
    /** Jogos grátis e compra «Anfitrião» (servidor) e a loja da Google Play (telemóvel). */
    access: AccessRepository,
    store: PlayStore,
    /** De quanto em quanto tempo o telemóvel dá sinal de vida. Os testes usam «nunca mais» (um sinal só, ao entrar). */
    presenceBeatMs: Long = 25_000,
    /** Efeitos de som (os testes registam o que tocou em vez de tocar). */
    val sounds: SoundPlayer = SoundPlayer.Silent,
) {
    val unlock = Unlock(access, store)
    val createRoom = CreateRoom(auth, rooms, prefs)
    val joinRoom = JoinRoom(auth, rooms, prefs)
    val leaveRoom = LeaveRoom(rooms, prefs)
    val observeLobby = ObserveLobby(auth, rooms)
    val showOnTv = ShowOnTv(rooms, tv)
    val advanceWhenDue = AdvanceWhenDue(rooms)
    val keepPresence = KeepPresence(rooms, beatMs = presenceBeatMs)
}

class OuVaiApp : Application() {
    lateinit var container: AppContainer

    override fun onCreate() {
        super.onCreate()
        val backend = FirebaseBackend(this)
        val rooms = FirebaseRoomRepository(backend)
        val prefs = DataStorePreferences(this)
        container = AppContainer(
            auth = FirebaseAuthRepository(backend),
            rooms = rooms,
            prefs = prefs,
            isConfigured = backend.isConfigured,
            joinHosts = setOf(BuildConfig.JOIN_HOST),
            tv = CastTvLink(this),
            joinUrl = "https://${BuildConfig.JOIN_HOST}/ouvai/entrar/",
            access = rooms.access,
            store = PlayBillingStore(this),
            sounds = SoundPoolPlayer(this, prefs, MainScope()),
        )
    }
}
