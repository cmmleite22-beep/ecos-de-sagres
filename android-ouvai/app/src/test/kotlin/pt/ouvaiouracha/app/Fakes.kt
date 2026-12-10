package pt.ouvaiouracha.app

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.map
import pt.ouvaiouracha.domain.model.Award
import pt.ouvaiouracha.domain.model.AwardKind
import pt.ouvaiouracha.domain.model.Bet
import pt.ouvaiouracha.domain.model.ErrorReason
import pt.ouvaiouracha.domain.model.MyRound
import pt.ouvaiouracha.domain.model.Paused
import pt.ouvaiouracha.domain.model.PlayerResult
import pt.ouvaiouracha.domain.model.Reveal
import pt.ouvaiouracha.domain.model.Round
import pt.ouvaiouracha.domain.model.RoundPhase
import pt.ouvaiouracha.domain.model.GameException
import pt.ouvaiouracha.domain.model.GameMode
import pt.ouvaiouracha.domain.model.GameSession
import pt.ouvaiouracha.domain.model.GameState
import pt.ouvaiouracha.domain.model.HostAccess
import pt.ouvaiouracha.domain.model.StorePurchase
import pt.ouvaiouracha.domain.model.Player
import pt.ouvaiouracha.domain.model.Profile
import pt.ouvaiouracha.domain.model.RoomOptions
import pt.ouvaiouracha.domain.model.Rules
import pt.ouvaiouracha.domain.model.TvConnection
import pt.ouvaiouracha.domain.model.TvDevice
import pt.ouvaiouracha.domain.model.TvReply
import pt.ouvaiouracha.domain.repo.AccessRepository
import pt.ouvaiouracha.domain.repo.AuthRepository
import pt.ouvaiouracha.domain.repo.CreatedRoom
import pt.ouvaiouracha.domain.repo.JoinedRoom
import pt.ouvaiouracha.domain.repo.PlayStore
import pt.ouvaiouracha.domain.repo.PreferencesRepository
import pt.ouvaiouracha.domain.repo.RoomRepository
import pt.ouvaiouracha.domain.repo.TvLink

/**
 * Servidor de teste em memória, só para os testes da app: aplica as mesmas regras de sala que as funções
 * reais (que têm os seus próprios testes contra o emulador do Firestore em functions-ouvai/test).
 */
class TestServer {
    data class Room(val session: GameSession, val players: List<Player>)

    val rooms = MutableStateFlow<Map<String, Room>>(emptyMap())
    var offline = false
    private var counter = 0

    private fun check() { if (offline) throw GameException(ErrorReason.NETWORK) }

    fun create(uid: String, o: RoomOptions, p: Profile): CreatedRoom {
        check()
        val id = "sala${++counter}"
        val pin = (123455 + counter).toString()
        val session = GameSession(id, pin, GameState.WAITING, uid, o.language, o.modes.toList(), o.maxPlayers, o.adultContent, 1)
        rooms.value += id to Room(session, listOf(Player(uid, p.name, p.avatar, 0, true, true, 0)))
        owners[id] = uid
        o.rounds?.let { roundsOf[id] = it }
        return CreatedRoom(id, pin)
    }

    // ---------- jogos grátis e compra «Anfitrião»: as mesmas regras de functions-ouvai/src/access.ts ----------

    val freeGames = 8
    /** Quem criou cada sala: é a esse telemóvel que o jogo conta (mesmo que o anfitrião passe a outro). */
    val owners = mutableMapOf<String, String>()
    val freeUsed = mutableMapOf<String, Int>()
    val paid = mutableSetOf<String>()
    /** Compras que a «Google Play» de teste conhece: token → pago? ; e os telemóveis que já as usam. */
    val playPurchases = mutableMapOf<String, Boolean>()
    private val purchaseUids = mutableMapOf<String, MutableSet<String>>()

    fun access(uid: String): HostAccess {
        check()
        val used = freeUsed[uid] ?: 0
        return HostAccess(uid in paid, used, freeGames, maxOf(0, freeGames - used))
    }

    fun registerPurchase(uid: String, token: String): HostAccess {
        check()
        val state = playPurchases[token] ?: throw GameException(ErrorReason.INVALID_PURCHASE)
        if (!state) return access(uid)
        val uids = purchaseUids.getOrPut(token) { mutableSetOf() }
        if (uid !in uids && uids.size >= 5) throw GameException(ErrorReason.PURCHASE_LIMIT)
        uids += uid
        paid += uid
        return access(uid)
    }

    fun join(uid: String, pin: String, p: Profile?): JoinedRoom {
        check()
        val room = rooms.value.values.firstOrNull { it.session.pin == pin && it.session.state != GameState.CANCELLED }
            ?: throw GameException(ErrorReason.PIN_NOT_FOUND)
        if (room.players.any { it.uid == uid }) return JoinedRoom(room.session.id, true)
        if (uid in banned) throw GameException(ErrorReason.KICKED)
        p ?: throw GameException(ErrorReason.INVALID_NAME)
        if (room.session.state != GameState.WAITING) throw GameException(ErrorReason.GAME_STARTED)
        if (room.players.size >= room.session.maxPlayers) throw GameException(ErrorReason.ROOM_FULL)
        if (room.players.any { Rules.nameKey(it.name) == Rules.nameKey(p.name) }) throw GameException(ErrorReason.NAME_TAKEN)
        val players = room.players + Player(uid, p.name, p.avatar, room.players.maxOf { it.seat } + 1, false, true, 0)
        rooms.value += room.session.id to Room(room.session.copy(playerCount = players.size), players)
        return JoinedRoom(room.session.id, false)
    }

    /** Quem o anfitrião retirou (não volta a entrar com o mesmo telemóvel). */
    val banned = mutableSetOf<String>()
    /** Sinais de vida e pedidos de limpeza recebidos, para os testes verem a presença a funcionar. */
    val beats = mutableListOf<String>()
    val sweeps = mutableListOf<String>()

    fun kick(uid: String, sessionId: String, target: String) {
        check()
        val room = rooms.value[sessionId] ?: throw GameException(ErrorReason.NOT_MEMBER)
        if (room.session.hostUid != uid) throw GameException(ErrorReason.NOT_HOST)
        if (target == uid || room.players.none { it.uid == target }) throw GameException(ErrorReason.INVALID_PLAYER)
        banned += target
        val rest = room.players.filter { it.uid != target }
        put(Room(room.session.copy(playerCount = rest.size), rest))
    }

    fun beat(uid: String, sessionId: String) {
        beats += uid
        val room = rooms.value[sessionId] ?: return
        put(Room(room.session, room.players.map { if (it.uid == uid) it.copy(lastSeen = now) else it }))
    }

    /** Como o servidor: marca ausente quem não dá sinal há mais de 70 s e passa o anfitrião; volta a pôr presente quem pede. */
    fun sweep(uid: String, sessionId: String) {
        sweeps += uid
        val room = rooms.value[sessionId] ?: throw GameException(ErrorReason.NOT_MEMBER)
        val players = room.players.map { p ->
            when {
                p.uid == uid -> if (p.away) p.copy(connected = true, away = false, lastSeen = now) else p.copy(lastSeen = now)
                p.connected && p.lastSeen > 0 && p.lastSeen < now - 70_000 -> p.copy(connected = false, away = true)
                else -> p
            }
        }
        val hostGone = players.firstOrNull { it.uid == room.session.hostUid }?.connected == false
        val host = if (hostGone) players.filter { it.connected }.minByOrNull { it.seat }?.uid ?: room.session.hostUid else room.session.hostUid
        put(Room(room.session.copy(hostUid = host), players.map { it.copy(isHost = it.uid == host) }))
    }

    fun leave(uid: String, sessionId: String) {
        check()
        val room = rooms.value[sessionId] ?: throw GameException(ErrorReason.NOT_MEMBER)
        if (room.session.state != GameState.WAITING) {
            // a meio do jogo ninguém é eliminado: fica desligado, e o anfitrião passa ao jogador ligado seguinte
            val heir = if (room.session.hostUid == uid) room.players.firstOrNull { it.uid != uid && it.connected }?.uid else null
            val host = heir ?: room.session.hostUid
            put(Room(room.session.copy(hostUid = host), room.players.map { it.copy(connected = it.connected && it.uid != uid, isHost = it.uid == host) }))
            return
        }
        val rest = room.players.filter { it.uid != uid }
        rooms.value += sessionId to if (rest.isEmpty()) {
            Room(room.session.copy(state = GameState.CANCELLED, playerCount = 0), rest)
        } else {
            val host = if (room.session.hostUid == uid) rest.first().uid else room.session.hostUid
            Room(room.session.copy(hostUid = host, playerCount = rest.size), rest.map { it.copy(isHost = it.uid == host) })
        }
    }

    /** Como no servidor: só o anfitrião recebe convites, e cada um só serve uma vez. */
    val invites = mutableMapOf<String, String>()
    fun invite(uid: String, sessionId: String): String {
        check()
        val room = rooms.value[sessionId] ?: throw GameException(ErrorReason.NOT_MEMBER)
        if (room.session.hostUid != uid) throw GameException(ErrorReason.NOT_HOST)
        return "convite${++counter}".also { invites[sessionId] = it }
    }

    // ---------- jogo: as mesmas regras do motor do servidor (functions-ouvai/src/game.ts), em memória ----------

    /** Hora do servidor de teste; os testes fazem o tempo passar. */
    var now = 1_000_000L
    data class Question(val text: String, val options: List<String>, val correct: Int, val category: String)
    val questions = listOf(
        Question("Qual é a capital de Portugal?", listOf("Porto", "Lisboa", "Coimbra", "Faro"), 1, "geo"),
        Question("Quantos lados tem um hexágono?", listOf("Seis", "Cinco", "Sete", "Oito"), 0, "science"),
        Question("Em que ano foi o 25 de Abril?", listOf("1968", "1980", "1974", "1910"), 2, "history"),
        Question("Quantos jogadores tem uma equipa de futebol em campo?", listOf("Nove", "Dez", "Doze", "Onze"), 3, "sport"),
        Question("Qual destes é um fruto?", listOf("Tomate", "Cenoura", "Alface", "Batata"), 0, "food"),
        Question("Qual é o maior oceano?", listOf("Atlântico", "Pacífico", "Índico", "Ártico"), 1, "geo"),
        Question("Quantas cordas tem um violino?", listOf("Seis", "Cinco", "Quatro", "Três"), 2, "culture"),
        Question("Qual é o animal terrestre mais rápido?", listOf("Leão", "Cavalo", "Gazela", "Chita"), 3, "nature"),
    )
    /** Conteúdos de teste dos modos novos (os verdadeiros vivem no servidor). */
    val challenges = listOf(
        "sing" to "Canta os parabéns como se fosses um cantor de ópera.",
        "mime" to "Imita um pinguim a escorregar no gelo.",
        "dance" to "Dança como um robô durante dez segundos.",
        "act" to "Faz de apresentador do telejornal a dar uma notícia boa.",
        "accent" to "Pede um café com sotaque de outro país.",
        "story" to "Conta a tua manhã como se fosse um filme de ação.",
        "improv" to "Vende a almofada do sofá como se fosse um carro de luxo.",
        "sing" to "Canta uma canção de embalar para o comando da televisão.",
    )
    data class Statement(val text: String, val truth: Boolean, val why: String)
    val bluffs = listOf(
        Statement("Os polvos têm três corações.", true, "Dois bombeiam o sangue pelas brânquias e o terceiro pelo resto do corpo."),
        Statement("Os morcegos são cegos.", false, "Veem bem e ainda se orientam pelo eco."),
        Statement("O mel nunca se estraga.", true, "Tem tão pouca água que as bactérias não sobrevivem."),
        Statement("Os peixes-dourados só têm três segundos de memória.", false, "Lembram-se de coisas durante meses."),
        Statement("As bananas são bagas.", true, "Em botânica a banana é uma baga."),
        Statement("A Grande Muralha da China vê-se a olho nu do espaço.", false, "É estreita de mais para se distinguir sem ajuda."),
        Statement("Os flamingos nascem cinzentos.", true, "Ficam cor-de-rosa por causa do que comem."),
        Statement("Os touros ficam furiosos com a cor vermelha.", false, "Reagem ao movimento da capa, não à cor."),
    )
    val whoQuestions = listOf(
        "Quem é mais provável que se perca numa viagem?",
        "Quem é que come a última fatia sem perguntar a ninguém?",
        "Quem chegaria atrasado ao próprio casamento?",
        "Quem é que fala mais durante um filme?",
        "Quem sobreviveria mais tempo numa ilha deserta?",
        "Quem é que ri primeiro numa situação séria?",
        "Quem é que adormece primeiro numa festa?",
        "Quem é que canta mais alto no carro?",
    )

    /** Uma ronda preparada (o que o servidor guarda em segredo). */
    private class Planned(
        val mode: GameMode, val vai: Boolean, val category: String, val text: String,
        val options: List<String> = emptyList(), val correct: Int = -1, val truth: Boolean = false, val why: String = "", val turn: Int = 0,
    )
    private val plans = mutableMapOf<String, List<Planned>>()
    /** Rondas escolhidas pelo anfitrião ao criar a sala. */
    val roundsOf = mutableMapOf<String, Int>()
    /** Pontos configurados no servidor (ovr_config/scoring) para os jogos que começarem. */
    var points: pt.ouvaiouracha.domain.model.Points = pt.ouvaiouracha.domain.model.Points()
    /** Muda as rondas que o servidor abre (tema novo da consola, desafio em grupo…). */
    var roundTweak: (Round) -> Round = { it }

    /** O mesmo plano do servidor: os modos alternam; de 3 em 3 rondas há VAI ou RACHA, só em quiz ou desafio. */
    private fun plan(modes: List<GameMode>, rounds: Int?): List<Planned> {
        val chosen = GameMode.entries.filter { it in modes }
        val total = rounds ?: if (chosen.size > 1) 10 else 8
        var owed = 0
        var turn = 0
        val used = mutableMapOf<GameMode, Int>()
        return (1..total).map { n ->
            val mode = chosen[(n - 1) % chosen.size]
            if (n % 3 == 0) owed++
            val vai = owed > 0 && (mode == GameMode.QUIZ || mode == GameMode.CHALLENGES)
            if (vai) owed--
            val i = used.getOrDefault(mode, 0)
            used[mode] = i + 1
            when (mode) {
                GameMode.QUIZ -> questions[i % questions.size].let { q -> Planned(mode, vai, q.category, q.text, q.options, q.correct) }
                GameMode.CHALLENGES -> challenges[i % challenges.size].let { (type, text) -> Planned(mode, vai, type, text, turn = turn++) }
                GameMode.BLUFF -> bluffs[i % bluffs.size].let { b -> Planned(mode, false, "bluff", b.text, truth = b.truth, why = b.why, turn = turn++) }
                GameMode.WHO -> Planned(mode, false, "who", whoQuestions[i % whoQuestions.size])
            }
        }
    }

    private class Action(var bet: Bet? = null, var answer: Int? = null, var ms: Long = 0, var vote: String? = null)
    private val actions = mutableMapOf<String, MutableMap<String, Action>>()
    /** Sequência de acertos no quiz (atual e melhor), como o servidor guarda para o prémio «Maior sequência». */
    private val streaks = mutableMapOf<String, MutableMap<String, Pair<Int, Int>>>()
    /** O que cada jogador pode ler de si próprio: chave «sala/jogador». */
    val mine = MutableStateFlow<Map<String, MyRound>>(emptyMap())

    private fun put(room: Room) { rooms.value += room.session.id to room }
    private fun room(uid: String, sessionId: String): Room {
        check()
        return rooms.value[sessionId]?.takeIf { r -> r.players.any { it.uid == uid } } ?: throw GameException(ErrorReason.NOT_MEMBER)
    }
    private fun host(uid: String, sessionId: String): Room =
        room(uid, sessionId).also { if (it.session.hostUid != uid) throw GameException(ErrorReason.NOT_HOST) }
    private fun planned(room: Room, n: Int): Planned = plans.getValue(room.session.id)[n - 1]

    fun start(uid: String, sessionId: String) {
        val room = host(uid, sessionId)
        if (room.session.state != GameState.WAITING) throw GameException(ErrorReason.BAD_STATE)
        if (room.players.size < Rules.minPlayersFor(room.session.modes)) throw GameException(ErrorReason.NOT_ENOUGH_PLAYERS)
        if (room.session.modes.none { it in Rules.PLAYABLE_MODES }) throw GameException(ErrorReason.MODES_NOT_READY)
        val owner = owners[sessionId] ?: uid
        if (owner !in paid) {
            val used = freeUsed[owner] ?: 0
            if (used >= freeGames) throw GameException(ErrorReason.NEEDS_UNLOCK)
            freeUsed[owner] = used + 1
        }
        val modes = room.session.modes.filter { room.players.size >= Rules.GROUP_MIN_PLAYERS || it !in Rules.GROUP_MODES }
        val rounds = plan(modes, roundsOf[sessionId])
        plans[sessionId] = rounds
        streaks.remove(sessionId)
        val round = Round(0, rounds.size, RoundPhase.COUNTDOWN, now + 5_000, now)
        put(Room(room.session.copy(state = GameState.STARTING, round = round, awards = emptyList(), points = points), room.players.map { it.copy(score = 0) }))
    }

    private fun begin(room: Room, n: Int) {
        actions[room.session.id] = mutableMapOf()
        val p = planned(room, n)
        val total = plans.getValue(room.session.id).size
        val base = Round(n, total, RoundPhase.ANSWER, now, now, vaiOrRacha = p.vai, category = p.category, mode = p.mode)
        val seats = room.players.filter { it.connected }.sortedBy { it.seat }
        val actor = if (seats.isEmpty()) "" else seats[p.turn % seats.size].uid
        var state = GameState.PLAYING
        val round = when (p.mode) {
            GameMode.QUIZ ->
                if (p.vai) base.copy(phase = RoundPhase.BET, deadline = now + 12_000)
                else base.copy(deadline = now + 20_000, question = p.text, options = p.options)
            GameMode.WHO -> { state = GameState.VOTING; base.copy(phase = RoundPhase.VOTE, deadline = now + 20_000, question = p.text) }
            GameMode.CHALLENGES ->
                if (p.vai) base.copy(phase = RoundPhase.BET, deadline = now + 12_000, actor = actor)
                else base.copy(phase = RoundPhase.SHOW, deadline = now + 45_000, actor = actor, question = p.text)
            GameMode.BLUFF -> {
                // só quem apresenta recebe a afirmação e a verdade
                if (actor.isNotEmpty()) mine.value += "${room.session.id}/$actor" to MyRound(n, null, null, null, p.text, p.truth)
                base.copy(phase = RoundPhase.TELL, deadline = now + 30_000, actor = actor)
            }
        }
        put(Room(room.session.copy(state = state, round = roundTweak(round)), room.players))
    }

    private fun open(room: Room) {
        val r = room.session.round!!
        val p = planned(room, r.n)
        val anyVai = actions[room.session.id].orEmpty().values.any { it.bet == Bet.VAI }
        val round = r.copy(phase = RoundPhase.ANSWER, startedAt = now, deadline = now + if (anyVai) 20_000 else 5_000, answered = emptyList(), question = p.text, options = p.options)
        put(Room(room.session.copy(round = round), room.players))
    }

    /** Desafio VAI ou RACHA: com VAI atua-se; com RACHA (ou sem escolha) passa-se logo aos resultados. */
    private fun afterChallengeBet(room: Room) {
        val r = room.session.round!!
        if (actions[room.session.id].orEmpty()[r.actor]?.bet == Bet.VAI) {
            val round = r.copy(phase = RoundPhase.SHOW, startedAt = now, deadline = now + 45_000, answered = emptyList(), question = planned(room, r.n).text)
            put(Room(room.session.copy(round = round), room.players))
        } else {
            reveal(room)
        }
    }

    private fun openVote(room: Room) {
        val r = room.session.round!!
        val round = r.copy(phase = RoundPhase.VOTE, startedAt = now, deadline = now + 15_000, answered = emptyList(), question = planned(room, r.n).text)
        put(Room(room.session.copy(state = GameState.VOTING, round = round), room.players))
    }

    private fun reveal(room: Room) {
        val r = room.session.round!!
        val p = planned(room, r.n)
        val acts = actions[room.session.id].orEmpty()
        val blank = PlayerResult(null, null, false, 0, 0)
        val results = room.players.associate { it.uid to blank }.toMutableMap()
        val voters = room.players.filter { it.uid != r.actor }
        val yes = voters.count { acts[it.uid]?.vote == "yes" }
        val no = voters.count { acts[it.uid]?.vote == "no" }
        val shown: Reveal
        when (p.mode) {
            GameMode.QUIZ -> {
                var fastest: String? = null
                var best = Long.MAX_VALUE
                for (pl in room.players) {
                    val a = acts[pl.uid]
                    val right = a?.answer == p.correct
                    val bet = if (r.vaiOrRacha) (if (a?.bet == Bet.VAI) Bet.VAI else Bet.RACHA) else null
                    val delta = when {
                        !r.vaiOrRacha -> if (right) 100 else 0
                        bet == Bet.RACHA -> 0
                        right -> 200
                        else -> -100
                    }
                    val counts = right && delta > 0
                    if (counts && a!!.ms < best) { best = a.ms; fastest = pl.uid }
                    results[pl.uid] = PlayerResult(bet, if (bet == Bet.RACHA) null else a?.answer, counts, delta, 0)
                }
                fastest?.let { f -> results[f] = results.getValue(f).let { it.copy(delta = it.delta + 25, bonus = 25) } }
                shown = Reveal(p.correct, fastest, results)
                val st = streaks.getOrPut(room.session.id) { mutableMapOf() }
                for (pl in room.players) {
                    val res = results.getValue(pl.uid)
                    val (cur, best) = st[pl.uid] ?: (0 to 0)
                    val next = if (res.correct) cur + 1 else if (res.answer != null) 0 else cur
                    st[pl.uid] = next to maxOf(best, next)
                }
            }
            GameMode.CHALLENGES -> {
                for (v in voters) acts[v.uid]?.vote?.let { results[v.uid] = blank.copy(vote = it) }
                val bet = if (r.vaiOrRacha) (if (acts[r.actor]?.bet == Bet.VAI) Bet.VAI else Bet.RACHA) else null
                val skipped = bet == Bet.RACHA
                val approved = !skipped && yes >= no
                val delta = if (skipped) 0 else if (r.vaiOrRacha) (if (approved) 200 else -100) else if (approved) 100 else 0
                if (r.actor in results) results[r.actor] = PlayerResult(bet, null, approved, delta, 0)
                shown = Reveal(-1, null, results, yes = yes, no = no, approved = approved, skipped = skipped)
            }
            GameMode.BLUFF -> {
                val right = if (p.truth) "yes" else "no"
                for (v in voters) acts[v.uid]?.vote?.let { results[v.uid] = PlayerResult(null, null, it == right, if (it == right) 50 else 0, 0, it) }
                val fooled = if (p.truth) no else yes
                val won = yes + no > 0 && fooled * 2 >= yes + no
                if (r.actor in results) results[r.actor] = PlayerResult(null, null, won, if (won) 100 else 0, 0)
                shown = Reveal(-1, null, results, yes = yes, no = no, truth = p.truth, why = p.why, fooled = fooled)
            }
            GameMode.WHO -> {
                val counts = mutableMapOf<String, Int>()
                for (pl in room.players) acts[pl.uid]?.vote?.let { counts[it] = counts.getOrDefault(it, 0) + 1 }
                val max = counts.values.maxOrNull() ?: 0
                val top = room.players.map { it.uid }.filter { max > 0 && counts[it] == max }
                for (pl in room.players) if (acts[pl.uid]?.vote?.let { it in top } == true) results[pl.uid] = PlayerResult(null, null, true, 50, 0)
                shown = Reveal(-1, null, results, counts = counts, top = top)
            }
        }
        val skippedChallenge = p.mode == GameMode.CHALLENGES && shown.skipped
        val round = r.copy(phase = RoundPhase.REVEAL, startedAt = now, deadline = now + 10_000, reveal = shown, question = if (skippedChallenge) "" else p.text)
        put(Room(room.session.copy(state = GameState.RESULTS, round = round), room.players.map { it.copy(score = it.score + results.getValue(it.uid).delta) }))
    }

    private val running = setOf(GameState.STARTING, GameState.PLAYING, GameState.VOTING, GameState.RESULTS)

    fun advance(uid: String, sessionId: String, n: Int, phase: RoundPhase): Boolean {
        val room = room(uid, sessionId)
        val r = room.session.round
        if (r == null || room.session.state !in running) return false
        if (r.n != n || r.phase != phase) return false
        if (now < r.deadline) throw GameException(ErrorReason.TOO_EARLY)
        when (r.phase) {
            RoundPhase.COUNTDOWN -> begin(room, 1)
            RoundPhase.BET -> if (r.mode == GameMode.CHALLENGES) afterChallengeBet(room) else open(room)
            RoundPhase.ANSWER, RoundPhase.VOTE -> reveal(room)
            RoundPhase.SHOW, RoundPhase.TELL -> openVote(room)
            RoundPhase.REVEAL -> if (r.n >= r.total) {
                val best = streaks[room.session.id].orEmpty()
                val top = best.values.maxOfOrNull { it.second } ?: 0
                val awards = if (top >= 2) listOf(Award(AwardKind.STREAK, room.players.map { it.uid }.filter { best[it]?.second == top }, top)) else emptyList()
                put(Room(room.session.copy(state = GameState.FINISHED, round = Round(r.n, r.total, RoundPhase.OVER, now, now), awards = awards), room.players))
            } else {
                begin(room, r.n + 1)
            }
            RoundPhase.OVER -> Unit
        }
        return true
    }

    /** O tempo da fase acaba e outro telemóvel da sala pede para avançar (como aconteceria num jogo verdadeiro). */
    fun timeUp(sessionId: String) {
        val room = rooms.value.getValue(sessionId)
        val r = room.session.round!!
        now = maxOf(now, r.deadline)
        advance(room.session.hostUid, sessionId, r.n, r.phase)
    }

    private fun openRound(uid: String, sessionId: String, n: Int, vararg phases: RoundPhase): Room {
        val room = room(uid, sessionId)
        val r = room.session.round
        val playing = room.session.state == GameState.PLAYING || room.session.state == GameState.VOTING
        if (!playing || r == null || r.phase !in phases || r.n != n) throw GameException(ErrorReason.BAD_STATE)
        if (now > r.deadline) throw GameException(ErrorReason.TOO_LATE)
        return room
    }

    fun bet(uid: String, sessionId: String, n: Int, bet: Bet) {
        val room = openRound(uid, sessionId, n, RoundPhase.BET)
        val r = room.session.round!!
        val acts = actions.getOrPut(sessionId) { mutableMapOf() }
        if (acts[uid]?.bet != null) throw GameException(ErrorReason.ALREADY_ANSWERED)
        if (r.mode == GameMode.CHALLENGES && r.actor != uid) throw GameException(ErrorReason.NOT_YOUR_TURN)
        acts.getOrPut(uid) { Action() }.bet = bet
        mine.value += "$sessionId/$uid" to MyRound(n, bet, null)
        if (r.mode == GameMode.CHALLENGES) { afterChallengeBet(room); return }
        val updated = Room(room.session.copy(round = r.copy(answered = r.answered + uid)), room.players)
        put(updated)
        if (room.players.filter { it.connected }.all { acts[it.uid]?.bet != null }) open(updated)
    }

    fun answer(uid: String, sessionId: String, n: Int, answer: Int) {
        if (answer !in 0..3) throw GameException(ErrorReason.INVALID_ANSWER)
        val room = openRound(uid, sessionId, n, RoundPhase.ANSWER)
        val r = room.session.round!!
        val acts = actions.getOrPut(sessionId) { mutableMapOf() }
        val a = acts.getOrPut(uid) { Action() }
        if (a.answer != null) throw GameException(ErrorReason.ALREADY_ANSWERED)
        if (r.vaiOrRacha && a.bet != Bet.VAI) throw GameException(ErrorReason.NOT_YOUR_TURN)
        a.answer = answer
        a.ms = now - r.startedAt
        mine.value += "$sessionId/$uid" to MyRound(n, a.bet, answer)
        val updated = Room(room.session.copy(round = r.copy(answered = r.answered + uid)), room.players)
        put(updated)
        val expected = room.players.filter { it.connected && (!r.vaiOrRacha || acts[it.uid]?.bet == Bet.VAI) }
        if (expected.all { acts[it.uid]?.answer != null }) reveal(updated)
    }

    /** Voto secreto: «yes» ou «no» no desafio e no bluff (quem atua não vota); outro jogador no «Quem É Que…?». */
    fun vote(uid: String, sessionId: String, n: Int, vote: String) {
        val room = openRound(uid, sessionId, n, RoundPhase.VOTE)
        val r = room.session.round!!
        if (r.mode == GameMode.WHO) {
            if (vote == uid || room.players.none { it.uid == vote }) throw GameException(ErrorReason.INVALID_ANSWER)
        } else {
            if (vote != "yes" && vote != "no") throw GameException(ErrorReason.INVALID_ANSWER)
            if (r.actor == uid) throw GameException(ErrorReason.NOT_YOUR_TURN)
        }
        val acts = actions.getOrPut(sessionId) { mutableMapOf() }
        val a = acts.getOrPut(uid) { Action() }
        if (a.vote != null) throw GameException(ErrorReason.ALREADY_ANSWERED)
        a.vote = vote
        mine.value += "$sessionId/$uid" to MyRound(n, a.bet, null, vote)
        val updated = Room(room.session.copy(round = r.copy(answered = r.answered + uid)), room.players)
        put(updated)
        val expected = room.players.filter { it.connected && (r.mode == GameMode.WHO || it.uid != r.actor) }
        if (expected.all { acts[it.uid]?.vote != null }) reveal(updated)
    }

    /** «Feito!»: quem atua (ou o anfitrião) abre a votação antes do tempo. */
    fun finishTurn(uid: String, sessionId: String, n: Int) {
        val room = openRound(uid, sessionId, n, RoundPhase.SHOW, RoundPhase.TELL)
        if (room.session.round!!.actor != uid && room.session.hostUid != uid) throw GameException(ErrorReason.NOT_YOUR_TURN)
        openVote(room)
    }

    fun pause(uid: String, sessionId: String) {
        val room = host(uid, sessionId)
        val r = room.session.round
        if (r == null || room.session.state !in running) throw GameException(ErrorReason.BAD_STATE)
        pausedElapsed[sessionId] = now - r.startedAt
        put(Room(room.session.copy(state = GameState.PAUSED, paused = Paused(room.session.state, (r.deadline - now).coerceAtLeast(0))), room.players))
    }
    private val pausedElapsed = mutableMapOf<String, Long>()

    fun resume(uid: String, sessionId: String) {
        val room = host(uid, sessionId)
        val p = room.session.paused
        if (room.session.state != GameState.PAUSED || p == null) throw GameException(ErrorReason.BAD_STATE)
        val r = room.session.round!!
        put(Room(room.session.copy(state = p.state, paused = null, round = r.copy(deadline = now + p.remainingMs, startedAt = now - pausedElapsed.getValue(sessionId))), room.players))
    }

    fun playAgain(uid: String, sessionId: String) {
        val room = host(uid, sessionId)
        if (room.session.state != GameState.FINISHED) throw GameException(ErrorReason.BAD_STATE)
        val stay = room.players.filter { it.connected }.map { it.copy(score = 0) }
        put(Room(room.session.copy(state = GameState.WAITING, round = null, playerCount = stay.size, awards = emptyList()), stay))
    }

    fun cancel(sessionId: String) {
        val room = rooms.value.getValue(sessionId)
        rooms.value += sessionId to Room(room.session.copy(state = GameState.CANCELLED), emptyList())
    }
}

class TestAuth(private val uid: String) : AuthRepository {
    override suspend fun ensureSignedIn() = uid
    override fun currentUid() = uid
}

class TestRooms(private val server: TestServer, private val uid: String) : RoomRepository {
    override suspend fun createRoom(options: RoomOptions, profile: Profile) = server.create(uid, options, profile)
    override suspend fun joinRoom(pin: String, profile: Profile?) = server.join(uid, pin, profile)
    override suspend fun leaveRoom(sessionId: String) = server.leave(uid, sessionId)
    override suspend fun startGame(sessionId: String) = server.start(uid, sessionId)
    override suspend fun createTvInvite(sessionId: String) = server.invite(uid, sessionId)
    override suspend fun advance(sessionId: String, round: Int, phase: RoundPhase) = server.advance(uid, sessionId, round, phase)
    override suspend fun submitBet(sessionId: String, round: Int, bet: Bet) = server.bet(uid, sessionId, round, bet)
    override suspend fun submitAnswer(sessionId: String, round: Int, answer: Int) = server.answer(uid, sessionId, round, answer)
    override suspend fun submitVote(sessionId: String, round: Int, vote: String) = server.vote(uid, sessionId, round, vote)
    override suspend fun finishTurn(sessionId: String, round: Int) = server.finishTurn(uid, sessionId, round)
    override suspend fun pauseGame(sessionId: String) = server.pause(uid, sessionId)
    override suspend fun resumeGame(sessionId: String) = server.resume(uid, sessionId)
    override suspend fun playAgain(sessionId: String) = server.playAgain(uid, sessionId)
    override suspend fun beat(sessionId: String) = server.beat(uid, sessionId)
    override suspend fun sweep(sessionId: String) = server.sweep(uid, sessionId)
    override suspend fun kickPlayer(sessionId: String, uid: String) = server.kick(this.uid, sessionId, uid)
    override fun observeMine(sessionId: String, uid: String): Flow<MyRound?> = server.mine.map { it["$sessionId/$uid"] }
    override fun serverNow(): Long = server.now
    override suspend fun syncClock() = Unit
    /** Como nas regras do Firestore: quem não é da sala não a vê. */
    override fun observeSession(sessionId: String): Flow<GameSession?> =
        server.rooms.map { r -> r[sessionId]?.takeIf { room -> room.players.any { it.uid == uid } }?.session }
    override fun observePlayers(sessionId: String): Flow<List<Player>> = server.rooms.map { it[sessionId]?.players.orEmpty() }
}

class TestAccess(private val server: TestServer, private val uid: String) : AccessRepository {
    override suspend fun status() = server.access(uid)
    override suspend fun registerPurchase(token: String) = server.registerPurchase(uid, token)
}

/**
 * Google Play de teste: o teste escolhe o que a janela de pagamento responde. Uma compra feita aqui fica
 * conhecida do servidor de teste, como uma compra verdadeira fica conhecida da Google.
 */
class TestStore(private val server: TestServer) : PlayStore {
    var priceText: String? = "3,99 €"
    /** Resposta da próxima compra; null = compra feita com sucesso. */
    var next: StorePurchase? = null
    /** Compras desta conta Google (para «Restaurar compra»). */
    val owned = mutableListOf<String>()
    var bought = 0
    override suspend fun price() = priceText
    override suspend fun buy(): StorePurchase {
        next?.let { return it }
        val token = "token-${++bought}-${owned.size}"
        server.playPurchases[token] = true
        owned += token
        return StorePurchase.Bought(token)
    }
    override suspend fun ownedTokens(): List<String> = owned.toList()
}

class TestPrefs : PreferencesRepository {
    override val profile = MutableStateFlow<Profile?>(null)
    override val lastSessionId = MutableStateFlow<String?>(null)
    override val soundOn = MutableStateFlow(true)
    override suspend fun saveProfile(profile: Profile) { this.profile.value = profile }
    override suspend fun setLastSessionId(id: String?) { lastSessionId.value = id }
    override suspend fun setSoundOn(on: Boolean) { soundOn.value = on }
}

/** Regista os sons que a app pediu, em vez de os tocar. */
class TestSounds : pt.ouvaiouracha.app.sound.SoundPlayer {
    val played = mutableListOf<pt.ouvaiouracha.domain.model.Sfx>()
    override fun play(sfx: pt.ouvaiouracha.domain.model.Sfx) { played += sfx }
}

/**
 * Televisão de teste, só para os testes da app: comporta-se como o recetor verdadeiro (troca o convite no
 * servidor de teste e responde pelo canal). A app real usa o Google Cast (CastTvLink).
 */
class TestTv(private val server: TestServer, available: Boolean = true) : TvLink {
    override val connection = MutableStateFlow<TvConnection>(if (available) TvConnection.Disconnected else TvConnection.Unavailable)
    override val devices = MutableStateFlow<List<TvDevice>>(emptyList())
    override val replies = MutableSharedFlow<TvReply>(extraBufferCapacity = 8)
    var found = listOf(TvDevice("tv-sala", "TV da Sala"), TvDevice("tv-quarto", "Quarto"))
    var answers = true
    var discovering = false
    /** Sala que a TV está a mostrar. */
    var showing: String? = null

    override fun startDiscovery() { discovering = true; devices.value = found }
    override fun stopDiscovery() { discovering = false }
    override fun connect(deviceId: String) {
        connection.value = TvConnection.Connected(found.first { it.id == deviceId }.name)
    }
    override fun disconnect() { showing = null; connection.value = TvConnection.Disconnected }
    /** A ligação cai (Wi-Fi) e volta sozinha. */
    fun dropAndResume() {
        val c = connection.value
        connection.value = TvConnection.Connecting((c as? TvConnection.Connected)?.deviceName)
        showing = null
        connection.value = c
    }
    override suspend fun sendAttach(sessionId: String, invite: String): Boolean {
        if (!answers) return true
        val ok = server.invites.remove(sessionId) == invite
        if (ok) showing = sessionId
        replies.emit(TvReply(sessionId, ok, if (ok) null else "invite-invalid"))
        return true
    }
}

/** Um telemóvel de teste ligado ao servidor de teste. */
fun testPhone(
    server: TestServer, uid: String, prefs: TestPrefs = TestPrefs(), configured: Boolean = true, tv: TvLink = TestTv(server),
    store: PlayStore = TestStore(server), sounds: TestSounds = TestSounds(),
) = AppContainer(
    TestAuth(uid), TestRooms(server, uid), prefs, configured, setOf("risca-e-arrisca.web.app"), tv,
    "https://risca-e-arrisca.web.app/ouvai/entrar/",
    access = TestAccess(server, uid),
    store = store,
    // um sinal ao entrar e depois só quando a sala muda: um sinal periódico nunca deixava os testes ficarem parados
    presenceBeatMs = Long.MAX_VALUE,
    sounds = sounds,
)
