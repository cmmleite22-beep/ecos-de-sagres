package pt.ouvaiouracha.app.data

import android.content.Context
import com.google.firebase.FirebaseApp
import com.google.firebase.appcheck.FirebaseAppCheck
import com.google.firebase.appcheck.playintegrity.PlayIntegrityAppCheckProviderFactory
import com.google.firebase.FirebaseNetworkException
import com.google.firebase.FirebaseOptions
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Query
import com.google.firebase.functions.FirebaseFunctions
import com.google.firebase.functions.FirebaseFunctionsException
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.tasks.await
import pt.ouvaiouracha.app.BuildConfig
import pt.ouvaiouracha.domain.model.Avatar
import pt.ouvaiouracha.domain.model.Award
import pt.ouvaiouracha.domain.model.AwardKind
import pt.ouvaiouracha.domain.model.Bet
import pt.ouvaiouracha.domain.model.MyRound
import pt.ouvaiouracha.domain.model.Paused
import pt.ouvaiouracha.domain.model.Points
import pt.ouvaiouracha.domain.model.TeamStanding
import pt.ouvaiouracha.domain.model.PlayerResult
import pt.ouvaiouracha.domain.model.Reveal
import pt.ouvaiouracha.domain.model.Round
import pt.ouvaiouracha.domain.model.RoundPhase
import pt.ouvaiouracha.domain.model.ErrorReason
import pt.ouvaiouracha.domain.model.GameException
import pt.ouvaiouracha.domain.model.GameLanguage
import pt.ouvaiouracha.domain.model.GameMode
import pt.ouvaiouracha.domain.model.GameSession
import pt.ouvaiouracha.domain.model.GameState
import pt.ouvaiouracha.domain.model.Player
import pt.ouvaiouracha.domain.model.Profile
import pt.ouvaiouracha.domain.model.RoomOptions
import pt.ouvaiouracha.domain.model.HostAccess
import pt.ouvaiouracha.domain.repo.AccessRepository
import pt.ouvaiouracha.domain.repo.AuthRepository
import pt.ouvaiouracha.domain.repo.CreatedRoom
import pt.ouvaiouracha.domain.repo.JoinedRoom
import pt.ouvaiouracha.domain.repo.RoomRepository
import java.io.IOException

/**
 * Ligação ao Firebase. Os identificadores vêm de configuração externa (firebase.properties → BuildConfig);
 * se faltarem, [app] fica a null e todas as operações respondem «não configurado» em vez de fingir.
 */
class FirebaseBackend(context: Context) {
    val app: FirebaseApp? = run {
        val projectId = BuildConfig.FIREBASE_PROJECT_ID
        val appId = BuildConfig.FIREBASE_APP_ID
        val apiKey = BuildConfig.FIREBASE_API_KEY
        if (projectId.isBlank() || appId.isBlank() || apiKey.isBlank()) {
            null
        } else {
            FirebaseApp.getApps(context).firstOrNull { it.name == FirebaseApp.DEFAULT_APP_NAME }
                ?: FirebaseApp.initializeApp(
                    context,
                    FirebaseOptions.Builder().setProjectId(projectId).setApplicationId(appId).setApiKey(apiKey).build(),
                ).also { app ->
                    // App Check: prova ao servidor que o pedido vem desta app, instalada pela Play Store (Play Integrity).
                    // Só nas versões de loja; nas de teste não há atestado (o servidor ainda não o exige: ver docs/OUVAI-PUBLICAR.md).
                    if (!BuildConfig.DEBUG) {
                        FirebaseAppCheck.getInstance(app).installAppCheckProviderFactory(PlayIntegrityAppCheckProviderFactory.getInstance())
                    }
                }
        }
    }

    val isConfigured: Boolean get() = app != null

    private fun requireApp(): FirebaseApp = app ?: throw GameException(ErrorReason.NOT_CONFIGURED)
    val auth: FirebaseAuth get() = FirebaseAuth.getInstance(requireApp())
    val firestore: FirebaseFirestore get() = FirebaseFirestore.getInstance(requireApp())
    val functions: FirebaseFunctions get() = FirebaseFunctions.getInstance(requireApp(), BuildConfig.FUNCTIONS_REGION)
}

/** Traduz qualquer falha do Firebase para um motivo que a interface sabe mostrar. */
internal fun Throwable.toGameException(): GameException = when (this) {
    is GameException -> this
    is FirebaseFunctionsException -> {
        val reason = (details as? Map<*, *>)?.get("reason") as? String
        when {
            reason != null -> GameException(ErrorReason.fromCode(reason), this)
            code == FirebaseFunctionsException.Code.UNAVAILABLE || code == FirebaseFunctionsException.Code.DEADLINE_EXCEEDED || cause is IOException ->
                GameException(ErrorReason.NETWORK, this)
            code == FirebaseFunctionsException.Code.UNAUTHENTICATED -> GameException(ErrorReason.UNAUTHENTICATED, this)
            else -> GameException(ErrorReason.UNKNOWN, this)
        }
    }
    is FirebaseNetworkException, is IOException -> GameException(ErrorReason.NETWORK, this)
    else -> GameException(ErrorReason.UNKNOWN, this)
}

class FirebaseAuthRepository(private val backend: FirebaseBackend) : AuthRepository {
    override suspend fun ensureSignedIn(): String {
        try {
            val auth = backend.auth
            auth.currentUser?.let { return it.uid }
            return auth.signInAnonymously().await().user?.uid ?: throw GameException(ErrorReason.UNAUTHENTICATED)
        } catch (e: Exception) {
            throw e.toGameException()
        }
    }

    override fun currentUid(): String? = if (backend.isConfigured) backend.auth.currentUser?.uid else null
}

class FirebaseRoomRepository(private val backend: FirebaseBackend) : RoomRepository {

    /** Diferença entre o relógio do servidor e o deste telemóvel (ms), acertada a cada resposta do servidor. */
    @Volatile private var clockOffset = 0L

    private suspend fun call(name: String, data: Map<String, Any?>): Map<*, *> = try {
        val sent = System.currentTimeMillis()
        val result = backend.functions.getHttpsCallable(name).call(data).await().data as? Map<*, *> ?: emptyMap<String, Any>()
        (result["serverNow"] as? Number)?.let { clockOffset = it.toLong() - (sent + System.currentTimeMillis()) / 2 }
        result
    } catch (e: Exception) {
        throw e.toGameException()
    }

    override fun serverNow(): Long = System.currentTimeMillis() + clockOffset

    override suspend fun syncClock() {
        call("ovrPing", emptyMap())
    }

    override suspend fun advance(sessionId: String, round: Int, phase: RoundPhase): Boolean =
        call("ovrAdvance", mapOf("sessionId" to sessionId, "n" to round, "phase" to phase.code))["advanced"] == true

    override suspend fun submitBet(sessionId: String, round: Int, bet: Bet) {
        call("ovrSubmitBet", mapOf("sessionId" to sessionId, "n" to round, "bet" to bet.code))
    }

    override suspend fun submitAnswer(sessionId: String, round: Int, answer: Int) {
        call("ovrSubmitAnswer", mapOf("sessionId" to sessionId, "n" to round, "answer" to answer))
    }

    override suspend fun submitVote(sessionId: String, round: Int, vote: String) {
        call("ovrSubmitVote", mapOf("sessionId" to sessionId, "n" to round, "vote" to vote))
    }

    override suspend fun finishTurn(sessionId: String, round: Int) {
        call("ovrFinishTurn", mapOf("sessionId" to sessionId, "n" to round))
    }

    override suspend fun pauseGame(sessionId: String) { call("ovrPauseGame", mapOf("sessionId" to sessionId)) }
    override suspend fun resumeGame(sessionId: String) { call("ovrResumeGame", mapOf("sessionId" to sessionId)) }
    override suspend fun playAgain(sessionId: String) { call("ovrPlayAgain", mapOf("sessionId" to sessionId)) }

    override suspend fun beat(sessionId: String) {
        val uid = backend.auth.currentUser?.uid ?: return
        try {
            backend.firestore.collection(SESSIONS).document(sessionId).collection("players").document(uid)
                .update("lastSeen", FieldValue.serverTimestamp()).await()
        } catch (e: Exception) {
            throw e.toGameException()
        }
    }

    override suspend fun sweep(sessionId: String) { call("ovrSweep", mapOf("sessionId" to sessionId)) }

    override suspend fun kickPlayer(sessionId: String, uid: String) { call("ovrKickPlayer", mapOf("sessionId" to sessionId, "uid" to uid)) }

    override fun observeMine(sessionId: String, uid: String): Flow<MyRound?> = callbackFlow {
        val reg = backend.firestore.collection(SESSIONS).document(sessionId).collection("private").document(uid)
            .addSnapshotListener { snap, error ->
                val d = if (error == null) snap?.data else null
                trySend(d?.let {
                    MyRound(
                        n = (it["n"] as? Number)?.toInt() ?: 0,
                        bet = Bet.fromCode(it["bet"] as? String),
                        answer = (it["answer"] as? Number)?.toInt(),
                        vote = it["vote"] as? String,
                        text = it["text"] as? String ?: "",
                        truth = it["truth"] as? Boolean,
                    )
                })
            }
        awaitClose { reg.remove() }
    }

    override suspend fun createRoom(options: RoomOptions, profile: Profile): CreatedRoom {
        val r = call(
            "ovrCreateRoom",
            mapOf(
                "lang" to options.language.code,
                "modes" to options.modes.map { it.code },
                "maxPlayers" to options.maxPlayers,
                "adultContent" to options.adultContent,
                "name" to profile.name,
                "avatar" to profile.avatar.id,
            ) + (options.rounds?.let { mapOf("rounds" to it) } ?: emptyMap()),
        )
        return CreatedRoom(r["sessionId"] as String, r["pin"] as String)
    }

    override suspend fun joinRoom(pin: String, profile: Profile?): JoinedRoom {
        val r = call("ovrJoinRoom", mapOf("pin" to pin, "name" to profile?.name, "avatar" to profile?.avatar?.id))
        return JoinedRoom(r["sessionId"] as String, r["rejoined"] == true)
    }

    override suspend fun leaveRoom(sessionId: String) {
        call("ovrLeaveRoom", mapOf("sessionId" to sessionId))
    }

    override suspend fun startGame(sessionId: String) {
        call("ovrStartGame", mapOf("sessionId" to sessionId))
    }

    /** Jogos grátis e compra «Anfitrião» (as mesmas funções, por isso o mesmo tratamento de erros e de relógio). */
    val access: AccessRepository = object : AccessRepository {
        override suspend fun status() = call("ovrHostStatus", emptyMap()).toAccess()
        override suspend fun registerPurchase(token: String) = call("ovrRegisterPurchase", mapOf("purchaseToken" to token)).toAccess()
    }

    private fun Map<*, *>.toAccess() = HostAccess(
        paid = this["paid"] == true,
        freeUsed = (this["freeUsed"] as? Number)?.toInt() ?: 0,
        freeGames = (this["freeGames"] as? Number)?.toInt() ?: 0,
        freeLeft = (this["freeLeft"] as? Number)?.toInt() ?: 0,
    )

    override suspend fun createTvInvite(sessionId: String): String =
        call("ovrCreateTvInvite", mapOf("sessionId" to sessionId))["invite"] as? String ?: throw GameException(ErrorReason.UNKNOWN)

    override fun observeSession(sessionId: String): Flow<GameSession?> = callbackFlow {
        val reg = backend.firestore.collection(SESSIONS).document(sessionId).addSnapshotListener { snap, error ->
            // sem permissão = já não somos da sala (saímos ou a sala foi apagada)
            if (error != null) trySend(null) else trySend(snap?.takeIf { it.exists() }?.toSession())
        }
        awaitClose { reg.remove() }
    }

    override fun observePlayers(sessionId: String): Flow<List<Player>> = callbackFlow {
        val reg = backend.firestore.collection(SESSIONS).document(sessionId).collection("players")
            .orderBy("seat", Query.Direction.ASCENDING)
            .addSnapshotListener { snap, error ->
                if (error != null) trySend(emptyList()) else trySend(snap?.documents.orEmpty().map { it.toPlayer() })
            }
        awaitClose { reg.remove() }
    }

    private fun DocumentSnapshot.toSession() = GameSession(
        id = id,
        pin = getString("pin").orEmpty(),
        state = GameState.fromCode(getString("state")),
        hostUid = getString("hostUid").orEmpty(),
        language = GameLanguage.fromCode(getString("lang")) ?: GameLanguage.PT_PT,
        modes = (get("modes") as? List<*>).orEmpty().mapNotNull { GameMode.fromCode(it as? String) },
        maxPlayers = (getLong("maxPlayers") ?: 10L).toInt(),
        adultContent = getBoolean("adultContent") == true,
        playerCount = (getLong("playerCount") ?: 0L).toInt(),
        round = parseRound(get("round") as? Map<*, *>),
        paused = (get("paused") as? Map<*, *>)?.let { Paused(GameState.fromCode(it["state"] as? String), (it["remaining"] as? Number)?.toLong() ?: 0L) },
        awards = (get("awards") as? List<*>).orEmpty().mapNotNull { a ->
            val m = a as? Map<*, *> ?: return@mapNotNull null
            val kind = AwardKind.fromCode(m["kind"] as? String) ?: return@mapNotNull null
            Award(kind, (m["uids"] as? List<*>).orEmpty().filterIsInstance<String>(), (m["value"] as? Number)?.toInt() ?: 0)
        },
        points = parsePoints(get("points") as? Map<*, *>),
        teams = parseTeams(get("teams") as? List<*>),
    )

    private fun DocumentSnapshot.toPlayer() = Player(
        uid = id,
        name = getString("name").orEmpty(),
        avatar = Avatar.fromId(getString("avatar")),
        seat = (getLong("seat") ?: 0L).toInt(),
        isHost = getBoolean("isHost") == true,
        connected = getBoolean("connected") != false,
        score = (getLong("score") ?: 0L).toInt(),
        lastSeen = getTimestamp("lastSeen")?.toDate()?.time ?: 0L,
        away = getBoolean("away") == true,
    )

    private companion object {
        const val SESSIONS = "ovr_sessions"
    }
}

/** Lê a ronda que o servidor escreve no documento da sala. Tudo o que vier mal formado é ignorado. */
internal fun parseRound(m: Map<*, *>?): Round? {
    m ?: return null
    val phase = RoundPhase.fromCode(m["phase"] as? String) ?: return null
    fun int(key: String, from: Map<*, *> = m) = (from[key] as? Number)?.toInt() ?: 0
    fun strings(key: String) = (m[key] as? List<*>).orEmpty().filterIsInstance<String>()
    val reveal = (m["reveal"] as? Map<*, *>)?.let { r ->
        val players = (r["players"] as? Map<*, *>).orEmpty().mapNotNull { (uid, v) ->
            val p = v as? Map<*, *> ?: return@mapNotNull null
            (uid as? String ?: return@mapNotNull null) to PlayerResult(
                bet = Bet.fromCode(p["bet"] as? String),
                answer = (p["answer"] as? Number)?.toInt(),
                correct = p["correct"] == true,
                delta = int("delta", p),
                bonus = int("bonus", p),
                vote = (p["vote"] as? String)?.takeIf { it == "yes" || it == "no" },
            )
        }.toMap()
        val counts = (r["counts"] as? Map<*, *>).orEmpty().mapNotNull { (uid, n) ->
            (uid as? String ?: return@mapNotNull null) to ((n as? Number)?.toInt() ?: 0)
        }.toMap()
        Reveal(
            correct = (r["correct"] as? Number)?.toInt() ?: -1,
            fastest = r["fastest"] as? String,
            players = players,
            yes = int("yes", r),
            no = int("no", r),
            approved = r["approved"] == true,
            skipped = r["skipped"] == true,
            truth = r["truth"] as? Boolean,
            why = r["why"] as? String ?: "",
            fooled = int("fooled", r),
            counts = counts,
            top = (r["top"] as? List<*>).orEmpty().filterIsInstance<String>(),
        )
    }
    return Round(
        n = int("n"),
        total = int("total"),
        phase = phase,
        deadline = (m["deadline"] as? Number)?.toLong() ?: 0L,
        startedAt = (m["startedAt"] as? Number)?.toLong() ?: 0L,
        answered = strings("answered"),
        vaiOrRacha = m["kind"] == "vai",
        category = m["cat"] as? String ?: "",
        question = m["q"] as? String ?: "",
        options = strings("options"),
        reveal = reveal,
        mode = GameMode.fromCode(m["mode"] as? String) ?: GameMode.QUIZ,
        actor = m["actor"] as? String ?: "",
        categoryName = (m["catName"] as? String).orEmpty().take(40),
        group = m["group"] == true,
    )
}

/** Pontos do jogo (os habituais quando o servidor não os manda). */
internal fun parsePoints(m: Map<*, *>?): Points {
    val d = Points()
    fun n(key: String, def: Int) = (m?.get(key) as? Number)?.toInt() ?: def
    return Points(n("quiz", d.quiz), n("vaiWin", d.vaiWin), n("vaiLose", d.vaiLose), n("challenge", d.challenge), n("vote", d.vote), n("speed", d.speed))
}

internal fun parseTeams(list: List<*>?): List<TeamStanding> = list.orEmpty().mapNotNull { t ->
    val m = t as? Map<*, *> ?: return@mapNotNull null
    val team = m["team"] as? String ?: return@mapNotNull null
    TeamStanding(team, (m["members"] as? List<*>).orEmpty().filterIsInstance<String>(), (m["total"] as? Number)?.toInt() ?: 0,
        (m["average"] as? Number)?.toInt() ?: 0, (m["place"] as? Number)?.toInt() ?: 0)
}
