package pt.ouvaiouracha.app.data

import android.content.Context
import android.os.Handler
import android.os.Looper
import androidx.mediarouter.media.MediaRouteSelector
import androidx.mediarouter.media.MediaRouter
import com.google.android.gms.cast.framework.CastContext
import com.google.android.gms.cast.framework.CastOptions
import com.google.android.gms.cast.framework.CastSession
import com.google.android.gms.cast.framework.OptionsProvider
import com.google.android.gms.cast.framework.SessionManagerListener
import com.google.android.gms.cast.framework.SessionProvider
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.suspendCancellableCoroutine
import org.json.JSONObject
import pt.ouvaiouracha.app.BuildConfig
import pt.ouvaiouracha.domain.model.TvConnection
import pt.ouvaiouracha.domain.model.TvDevice
import pt.ouvaiouracha.domain.model.TvReply
import pt.ouvaiouracha.domain.repo.TvLink
import kotlin.coroutines.resume

/** Diz ao Google Cast qual é a app recetora (o ecrã da TV). O ID vem de cast.properties, nunca do código. */
class CastOptionsProvider : OptionsProvider {
    override fun getCastOptions(context: Context): CastOptions =
        CastOptions.Builder()
            .setReceiverApplicationId(BuildConfig.CAST_APP_ID)
            // quando o anfitrião desliga a TV de propósito, a app da TV fecha
            .setStopReceiverApplicationWhenEndingSession(true)
            .build()

    override fun getAdditionalSessionProviders(context: Context): List<SessionProvider>? = null
}

/** Formato das mensagens do canal Cast (o mesmo que web-ouvai/src/shared/model.ts lê do lado da TV). */
object CastProtocol {
    const val NAMESPACE = "urn:x-cast:pt.ouvaiouracha.game"

    fun attach(sessionId: String, invite: String): String =
        JSONObject().put("type", "attach").put("sessionId", sessionId).put("invite", invite).toString()

    /** Resposta da TV; qualquer coisa fora do formato é ignorada. */
    fun parseReply(message: String?): TvReply? = try {
        val o = JSONObject(message ?: "")
        val sessionId = o.optString("sessionId")
        when {
            sessionId.isEmpty() -> null
            o.optString("type") == "attached" -> TvReply(sessionId, attached = true)
            o.optString("type") == "error" -> TvReply(sessionId, attached = false, reason = o.optString("reason").ifEmpty { null })
            else -> null
        }
    } catch (e: Exception) {
        null
    }
}

/**
 * Google Cast verdadeiro (Cast Application Framework). Sem ID configurado ou sem serviços Google no telemóvel,
 * fica em [TvConnection.Unavailable] e a app mostra a sala no próprio telemóvel: nunca finge uma TV.
 */
class CastTvLink(context: Context) : TvLink {
    private val appContext = context.applicationContext
    private val main = Handler(Looper.getMainLooper())
    override val connection = MutableStateFlow<TvConnection>(TvConnection.Unavailable)
    override val devices = MutableStateFlow<List<TvDevice>>(emptyList())
    override val replies = MutableSharedFlow<TvReply>(extraBufferCapacity = 16)

    private var cast: CastContext? = null
    private var router: MediaRouter? = null
    private var selector: MediaRouteSelector? = null
    private var discovering = false

    private val routes = object : MediaRouter.Callback() {
        override fun onRouteAdded(router: MediaRouter, route: MediaRouter.RouteInfo) = publishDevices()
        override fun onRouteChanged(router: MediaRouter, route: MediaRouter.RouteInfo) = publishDevices()
        override fun onRouteRemoved(router: MediaRouter, route: MediaRouter.RouteInfo) = publishDevices()
    }

    private val sessions = object : SessionManagerListener<CastSession> {
        override fun onSessionStarting(session: CastSession) { connection.value = TvConnection.Connecting(nameOf(session)) }
        override fun onSessionStarted(session: CastSession, sessionId: String) = onConnected(session)
        override fun onSessionStartFailed(session: CastSession, error: Int) { connection.value = TvConnection.Disconnected }
        override fun onSessionEnding(session: CastSession) = Unit
        override fun onSessionEnded(session: CastSession, error: Int) { connection.value = TvConnection.Disconnected }
        override fun onSessionResuming(session: CastSession, sessionId: String) { connection.value = TvConnection.Connecting(nameOf(session)) }
        override fun onSessionResumed(session: CastSession, wasSuspended: Boolean) = onConnected(session)
        override fun onSessionResumeFailed(session: CastSession, error: Int) { connection.value = TvConnection.Disconnected }
        // Wi-Fi perdido por momentos: o Cast tenta retomar sozinho e avisa em onSessionResumed
        override fun onSessionSuspended(session: CastSession, reason: Int) { connection.value = TvConnection.Connecting(nameOf(session)) }
    }

    init {
        if (BuildConfig.CAST_APP_ID.isNotBlank()) {
            try {
                val c = CastContext.getSharedInstance(appContext)
                cast = c
                c.sessionManager.addSessionManagerListener(sessions, CastSession::class.java)
                val current = c.sessionManager.currentCastSession
                if (current != null && current.isConnected) onConnected(current) else connection.value = TvConnection.Disconnected
            } catch (e: Throwable) {
                cast = null // sem Google Play Services: a app funciona, só sem TV
            }
        }
    }

    private fun nameOf(session: CastSession): String? = session.castDevice?.friendlyName

    private fun onConnected(session: CastSession) {
        try {
            session.setMessageReceivedCallbacks(CastProtocol.NAMESPACE) { _, _, message ->
                CastProtocol.parseReply(message)?.let { replies.tryEmit(it) }
            }
        } catch (e: Exception) {
            // sem canal não há como passar a sala: tratar como desligado
            connection.value = TvConnection.Disconnected
            return
        }
        connection.value = TvConnection.Connected(nameOf(session))
    }

    private fun publishDevices() {
        val r = router ?: return
        val s = selector ?: return
        devices.value = r.routes
            .filter { !it.isDefault && it.isEnabled && it.matchesSelector(s) }
            .map { TvDevice(it.id, it.name) }
    }

    override fun startDiscovery() {
        main.post {
            val c = cast ?: return@post
            if (discovering) return@post
            try {
                val s = c.mergedSelector ?: return@post
                val r = MediaRouter.getInstance(appContext)
                selector = s
                router = r
                r.addCallback(s, routes, MediaRouter.CALLBACK_FLAG_REQUEST_DISCOVERY or MediaRouter.CALLBACK_FLAG_PERFORM_ACTIVE_SCAN)
                discovering = true
                publishDevices()
            } catch (e: Exception) {
                devices.value = emptyList()
            }
        }
    }

    override fun stopDiscovery() {
        main.post {
            if (!discovering) return@post
            discovering = false
            try { router?.removeCallback(routes) } catch (e: Exception) { /* já removido */ }
        }
    }

    override fun connect(deviceId: String) {
        main.post {
            try {
                val route = router?.routes?.firstOrNull { it.id == deviceId } ?: return@post
                connection.value = TvConnection.Connecting(route.name)
                router?.selectRoute(route) // o Cast Framework abre a sessão ao selecionar a rota
            } catch (e: Exception) {
                connection.value = TvConnection.Disconnected
            }
        }
    }

    override fun disconnect() {
        main.post {
            try { cast?.sessionManager?.endCurrentSession(true) } catch (e: Exception) { /* já terminada */ }
        }
    }

    override suspend fun sendAttach(sessionId: String, invite: String): Boolean = suspendCancellableCoroutine { cont ->
        main.post {
            try {
                val session = cast?.sessionManager?.currentCastSession
                if (session == null || !session.isConnected) {
                    cont.resume(false)
                } else {
                    session.sendMessage(CastProtocol.NAMESPACE, CastProtocol.attach(sessionId, invite))
                        .setResultCallback { status -> if (cont.isActive) cont.resume(status.isSuccess) }
                }
            } catch (e: Exception) {
                if (cont.isActive) cont.resume(false)
            }
        }
    }
}
