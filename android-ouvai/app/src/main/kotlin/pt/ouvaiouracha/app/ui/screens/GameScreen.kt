package pt.ouvaiouracha.app.ui.screens

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.SizeTransform
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.togetherWith
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlin.math.roundToInt
import pt.ouvaiouracha.app.R
import pt.ouvaiouracha.app.ui.LobbyState
import pt.ouvaiouracha.app.ui.LobbyViewModel
import pt.ouvaiouracha.app.ui.categoryText
import pt.ouvaiouracha.app.ui.signedPoints
import pt.ouvaiouracha.app.ui.components.AvatarBadge
import pt.ouvaiouracha.app.ui.components.ErrorBanner
import pt.ouvaiouracha.app.ui.components.LottieBurst
import pt.ouvaiouracha.app.ui.components.NeonButton
import pt.ouvaiouracha.app.ui.components.Panel
import pt.ouvaiouracha.app.ui.components.StageScreen
import pt.ouvaiouracha.app.ui.message
import pt.ouvaiouracha.app.ui.theme.Ovr
import pt.ouvaiouracha.domain.model.Bet
import pt.ouvaiouracha.domain.model.AwardKind
import pt.ouvaiouracha.domain.model.Buzz
import pt.ouvaiouracha.domain.model.Feel
import pt.ouvaiouracha.domain.model.GameMode
import pt.ouvaiouracha.domain.model.MyRound
import pt.ouvaiouracha.domain.model.GameState
import pt.ouvaiouracha.domain.model.Lobby
import pt.ouvaiouracha.domain.model.Round
import pt.ouvaiouracha.domain.model.RoundPhase

private val OptionColors = listOf(Ovr.Purple, Ovr.Orange, Color(0xFF1FA7E0), Color(0xFFE0409A))
private const val LETTERS = "ABCD"

private fun signed(n: Int) = when {
    n > 0 -> "+$n"
    n < 0 -> "−${-n}"
    else -> "0"
}

/**
 * Ecrãs do jogo no telemóvel. Tudo o que aqui aparece vem do servidor: a resposta certa e os pontos só existem
 * depois de o servidor revelar a ronda, e cada toque é um pedido que o servidor pode recusar.
 */
@Composable
fun GameContent(s: LobbyState.Ready, vm: LobbyViewModel, onLeave: () -> Unit) {
    val lobby = s.lobby
    val round = lobby.session.round
    val paused = lobby.session.state == GameState.PAUSED
    val finished = lobby.session.state == GameState.FINISHED
    val frozen = if (paused) lobby.session.paused?.remainingMs else null
    // vibra uma vez por ecrã novo (a vez de jogar, como correu a ronda, o fim); rodar o ecrã não volta a vibrar
    val haptics = LocalHapticFeedback.current
    val buzzKey = "${lobby.session.state}:${round?.n}:${round?.phase}"
    var lastBuzz by rememberSaveable { mutableStateOf("") }
    LaunchedEffect(buzzKey) {
        if (lastBuzz != buzzKey) {
            lastBuzz = buzzKey
            Feel.buzzFor(lobby)?.let { haptics.performHapticFeedback(it.feedback()) }
            vm.playScreen(lobby)
        }
    }
    val title = when {
        finished -> stringResource(R.string.game_over)
        round != null && round.n > 0 -> stringResource(R.string.game_round, round.n, round.total)
        else -> stringResource(R.string.game_get_ready)
    }
    StageScreen(
        title = title,
        onBack = null,
        bottom = {
            s.error?.let { ErrorBanner(stringResource(it.message()), Modifier.testTag("game-error")) }
            if (lobby.amHost && finished) {
                NeonButton(stringResource(R.string.game_play_again), vm::playAgain, Modifier.testTag("play-again"), color = Ovr.Orange, textColor = Ovr.Ink, loading = s.busy)
            } else if (lobby.amHost && paused) {
                NeonButton(stringResource(R.string.game_resume), vm::resume, Modifier.testTag("resume"), color = Ovr.Green, textColor = Ovr.Ink, loading = s.busy)
            } else if (lobby.amHost) {
                NeonButton(stringResource(R.string.game_pause), vm::pause, Modifier.testTag("pause"), color = Ovr.SurfaceHigh, height = 48.dp)
            }
            NeonButton(stringResource(R.string.lobby_leave), onLeave, Modifier.testTag("leave"), color = Ovr.SurfaceHigh, height = 48.dp, loading = s.leaving)
        },
    ) {
        if (paused) {
            Panel(Modifier.testTag("paused")) {
                Text(stringResource(R.string.game_paused), style = MaterialTheme.typography.headlineSmall, color = Ovr.Yellow)
                if (!lobby.amHost) Text(stringResource(R.string.game_paused_text), style = MaterialTheme.typography.bodyLarge, color = Ovr.White)
            }
        }
        // cada fase entra a deslizar e a aparecer; a anterior sai a desvanecer (com o estado que tinha, para não «saltar»)
        AnimatedContent(
            targetState = s,
            contentKey = { screenKey(it.lobby) },
            transitionSpec = {
                (fadeIn(tween(260, delayMillis = 60)) + slideInVertically(tween(320)) { it / 12 } + scaleIn(tween(320), initialScale = 0.97f))
                    .togetherWith(fadeOut(tween(140)))
                    .using(SizeTransform(clip = false))
            },
            label = "fase",
        ) { st -> GamePhase(st, vm) }
    }
}

/** Muda quando muda o ecrã do jogo (não muda com a pausa nem com respostas dos outros). */
private fun screenKey(lobby: Lobby): String {
    val round = lobby.session.round
    return when {
        lobby.session.state == GameState.FINISHED -> "fim"
        round == null || lobby.playState == GameState.STARTING || round.phase == RoundPhase.COUNTDOWN -> "contagem"
        else -> "${round.n}:${round.phase}"
    }
}

@Composable
private fun GamePhase(s: LobbyState.Ready, vm: LobbyViewModel) {
    val lobby = s.lobby
    val round = lobby.session.round
    val paused = lobby.session.state == GameState.PAUSED
    val frozen = if (paused) lobby.session.paused?.remainingMs else null
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        when {
            lobby.session.state == GameState.FINISHED -> Final(lobby)
            round == null || lobby.playState == GameState.STARTING || round.phase == RoundPhase.COUNTDOWN -> Countdown(round, vm, frozen)
            round.phase == RoundPhase.BET && round.mode == GameMode.CHALLENGES -> ChallengeBetPhase(s, round, vm, frozen, enabled = !paused)
            round.phase == RoundPhase.BET -> BetPhase(s, round, vm, frozen, enabled = !paused)
            round.phase == RoundPhase.ANSWER -> AnswerPhase(s, round, vm, frozen, enabled = !paused)
            round.phase == RoundPhase.SHOW -> ShowPhase(s, round, vm, frozen, enabled = !paused)
            round.phase == RoundPhase.TELL -> TellPhase(s, round, vm, frozen, enabled = !paused)
            round.phase == RoundPhase.VOTE -> VotePhase(s, round, vm, frozen, enabled = !paused)
            round.mode != GameMode.QUIZ -> ModeRevealPhase(lobby, round, s.myRound)
            else -> RevealPhase(lobby, round)
        }
    }
}

/** Vibrações do sistema (respeitam a opção de vibração do telemóvel e não precisam de autorização). */
private fun Buzz.feedback(): HapticFeedbackType = when (this) {
    Buzz.TURN, Buzz.STAGE -> HapticFeedbackType.LongPress
    Buzz.WON, Buzz.CELEBRATE -> HapticFeedbackType.Confirm
    Buzz.LOST -> HapticFeedbackType.Reject
}

/** O cartão do resultado entra a crescer, com um pequeno ressalto (uma vez por ronda). */
@Composable
private fun Modifier.popIn(key: Any?): Modifier {
    val k = remember(key) { Animatable(0.6f) }
    LaunchedEffect(key) { k.animateTo(1f, spring(dampingRatio = 0.45f, stiffness = 380f)) }
    return graphicsLayer {
        scaleX = k.value
        scaleY = k.value
        alpha = ((k.value - 0.6f) / 0.4f).coerceIn(0f, 1f)
    }
}

/** Pontos a subir (ou a descer) dos que o jogador tinha antes da ronda até aos que tem agora. */
@Composable
private fun animatedScore(score: Int, from: Int?, key: Any?): Int {
    val k = remember(key) { Animatable((from ?: score).toFloat()) }
    LaunchedEffect(key, score) { k.animateTo(score.toFloat(), tween(durationMillis = 700, delayMillis = 900)) }
    return k.value.roundToInt()
}

/** Segundos que faltam até ao prazo do servidor (ou o tempo parado, em pausa). */
@Composable
private fun secondsLeft(deadline: Long, vm: LobbyViewModel, frozen: Long?): Pair<Int, Long> {
    val now by produceState(vm.now(), deadline) {
        while (true) {
            value = vm.now()
            delay(250)
        }
    }
    val left = (frozen ?: (deadline - now)).coerceAtLeast(0)
    return ((left + 999) / 1000).toInt() to left
}

@Composable
private fun TimerBar(round: Round, vm: LobbyViewModel, frozen: Long?) {
    val (secs, left) = secondsLeft(round.deadline, vm, frozen)
    val total = (round.deadline - round.startedAt).coerceAtLeast(1)
    val late = frozen == null && left <= 5_000
    // a barra passa a vermelho suavemente e, nos últimos 5 segundos, cada segundo dá uma batida
    val barColor by animateColorAsState(if (late) Ovr.Red else Ovr.Yellow, tween(400), label = "tempo")
    val tick = remember { Animatable(1f) }
    LaunchedEffect(secs, late) { if (late && secs > 0) { tick.snapTo(1.3f); tick.animateTo(1f, tween(350)) } }
    Row(Modifier.fillMaxWidth().testTag("timer"), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Box(Modifier.weight(1f).height(12.dp).clip(RoundedCornerShape(6.dp)).background(Ovr.Outline)) {
            Box(Modifier.fillMaxHeight().fillMaxWidth((left.toFloat() / total).coerceIn(0f, 1f)).clip(RoundedCornerShape(6.dp)).background(barColor))
        }
        Text(secs.toString(), Modifier.width(36.dp).graphicsLayer { scaleX = tick.value; scaleY = tick.value }, style = MaterialTheme.typography.headlineSmall, color = if (late) Ovr.Red else Ovr.White, textAlign = TextAlign.End)
    }
}

@Composable
private fun CategoryChip(round: Round) {
    val label = categoryText(round)
    if (label.isEmpty() && !round.group) return
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        if (label.isNotEmpty()) Text(
            label,
            Modifier.clip(RoundedCornerShape(50)).background(Ovr.Purple).padding(horizontal = 12.dp, vertical = 4.dp).testTag("category"),
            style = MaterialTheme.typography.labelMedium, color = Ovr.White,
        )
        if (round.group) Text(
            stringResource(R.string.game_group),
            Modifier.clip(RoundedCornerShape(50)).background(Ovr.Green).padding(horizontal = 12.dp, vertical = 4.dp).testTag("group"),
            style = MaterialTheme.typography.labelMedium, color = Ovr.Ink,
        )
    }
}

@Composable
private fun Countdown(round: Round?, vm: LobbyViewModel, frozen: Long?) {
    Panel(Modifier.testTag("countdown")) {
        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (round != null) {
                val (secs, _) = secondsLeft(round.deadline, vm, frozen)
                // cada segundo entra grande e assenta (batida da contagem)
                val beat = remember(secs) { Animatable(1.35f) }
                LaunchedEffect(secs) { beat.animateTo(1f, spring(dampingRatio = 0.5f, stiffness = 420f)) }
                Text(secs.toString(), Modifier.graphicsLayer { scaleX = beat.value; scaleY = beat.value }.testTag("countdown-number"), style = MaterialTheme.typography.displayLarge.copy(fontSize = MaterialTheme.typography.displayLarge.fontSize * 2.4f, lineHeight = MaterialTheme.typography.displayLarge.lineHeight * 2.4f), color = Ovr.Yellow)
            }
            Text(stringResource(R.string.game_watch_tv), style = MaterialTheme.typography.bodyLarge, color = Ovr.White, textAlign = TextAlign.Center)
        }
    }
}

@Composable
private fun BetPhase(s: LobbyState.Ready, round: Round, vm: LobbyViewModel, frozen: Long?, enabled: Boolean) {
    val mine = s.myRound?.bet
    val theme = categoryText(round)
    Panel {
        Text(stringResource(R.string.game_bet_title), style = MaterialTheme.typography.headlineMedium, color = Ovr.Yellow)
        Text(stringResource(R.string.game_bet_theme, theme), Modifier.testTag("bet-theme"), style = MaterialTheme.typography.titleMedium, color = Ovr.White)
        TimerBar(round, vm, frozen)
    }
    if (mine != null) {
        Panel(Modifier.testTag("bet-chosen")) {
            if (mine == Bet.VAI) LottieBurst(R.raw.anim_vai, "lottie-vai", Modifier.align(Alignment.CenterHorizontally))
            else LottieBurst(R.raw.anim_racha, "lottie-racha", Modifier.align(Alignment.CenterHorizontally))
            Text(stringResource(if (mine == Bet.VAI) R.string.game_vai else R.string.game_racha), style = MaterialTheme.typography.displayMedium, color = if (mine == Bet.VAI) Ovr.Orange else Ovr.Purple)
            Text(stringResource(if (mine == Bet.VAI) R.string.game_bet_chosen_vai else R.string.game_bet_chosen_racha), style = MaterialTheme.typography.bodyLarge, color = Ovr.White)
            Text(stringResource(R.string.game_waiting_others), style = MaterialTheme.typography.bodyMedium, color = Ovr.Muted)
        }
    } else {
        BigChoice(stringResource(R.string.game_vai), stringResource(R.string.game_bet_vai_hint, signedPoints(s.lobby.session.points.vaiWin), signedPoints(s.lobby.session.points.vaiLose)), Ovr.Orange, Ovr.Ink, enabled && !s.busy, "bet-vai") { vm.bet(Bet.VAI) }
        BigChoice(stringResource(R.string.game_racha), stringResource(R.string.game_bet_racha_hint), Ovr.Purple, Ovr.White, enabled && !s.busy, "bet-racha") { vm.bet(Bet.RACHA) }
    }
}

@Composable
private fun BigChoice(title: String, hint: String, color: Color, textColor: Color, enabled: Boolean, tag: String, onClick: () -> Unit) {
    val shape = RoundedCornerShape(22.dp)
    Column(
        Modifier
            .fillMaxWidth()
            .clip(shape)
            .background(if (enabled) color else Ovr.SurfaceHigh)
            .border(2.dp, Color.White.copy(alpha = 0.25f), shape)
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick)
            .testTag(tag)
            .padding(vertical = 18.dp, horizontal = 12.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(title, style = MaterialTheme.typography.displayMedium, color = if (enabled) textColor else Ovr.Muted)
        Text(hint, style = MaterialTheme.typography.titleMedium, color = if (enabled) textColor else Ovr.Muted, textAlign = TextAlign.Center)
    }
}

@Composable
private fun AnswerPhase(s: LobbyState.Ready, round: Round, vm: LobbyViewModel, frozen: Long?, enabled: Boolean) {
    val mine = s.myRound
    if (round.vaiOrRacha && mine?.bet != Bet.VAI) {
        Panel(Modifier.testTag("sitting-out")) {
            Text(stringResource(R.string.game_racha), style = MaterialTheme.typography.displayMedium, color = Ovr.Purple)
            Text(stringResource(R.string.game_sitting_out), style = MaterialTheme.typography.bodyLarge, color = Ovr.White)
            TimerBar(round, vm, frozen)
        }
        return
    }
    val answered = mine?.answer
    Panel {
        CategoryChip(round)
        Text(round.question, Modifier.testTag("question"), style = MaterialTheme.typography.titleLarge, color = Ovr.White)
        TimerBar(round, vm, frozen)
    }
    round.options.forEachIndexed { i, text ->
        OptionButton(i, text, picked = answered == i, enabled = enabled && answered == null && !s.busy) { vm.answer(i) }
    }
    if (answered != null) {
        Text(
            stringResource(R.string.game_answer_sent) + " " + stringResource(R.string.game_waiting_others),
            Modifier.fillMaxWidth().testTag("answer-sent"), style = MaterialTheme.typography.bodyLarge, color = Ovr.Muted, textAlign = TextAlign.Center,
        )
    }
}

@Composable
private fun OptionButton(index: Int, text: String, picked: Boolean, enabled: Boolean, onClick: () -> Unit) {
    val shape = RoundedCornerShape(18.dp)
    val color = OptionColors[index % OptionColors.size]
    // a opção escolhida dá um pequeno salto; as outras apagam-se devagar
    val bump = remember { Animatable(1f) }
    LaunchedEffect(picked) { if (picked) { bump.snapTo(0.94f); bump.animateTo(1f, spring(dampingRatio = 0.4f, stiffness = 500f)) } }
    val fade by animateFloatAsState(if (enabled || picked) 1f else 0.35f, tween(300), label = "opcao")
    Row(
        Modifier
            .fillMaxWidth()
            .graphicsLayer { scaleX = bump.value; scaleY = bump.value }
            .heightIn(min = 60.dp)
            .clip(shape)
            .background(color.copy(alpha = fade))
            .border(if (picked) 4.dp else 2.dp, if (picked) Ovr.Yellow else Color.White.copy(alpha = 0.2f), shape)
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick)
            .semantics { selected = picked }
            .testTag("option-$index")
            .padding(horizontal = 14.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Box(Modifier.size(36.dp).clip(RoundedCornerShape(10.dp)).background(Color.Black.copy(alpha = 0.28f)), contentAlignment = Alignment.Center) {
            Text(LETTERS[index % LETTERS.length].toString(), style = MaterialTheme.typography.headlineSmall, color = Ovr.White)
        }
        Text(text, style = MaterialTheme.typography.titleLarge, color = Ovr.White)
    }
}

@Composable
private fun RevealPhase(lobby: Lobby, round: Round) {
    val reveal = round.reveal
    val res = reveal?.players?.get(lobby.myUid)
    val (title, color) = when {
        res == null || res.bet == Bet.RACHA -> R.string.game_result_safe to Ovr.SurfaceHigh
        res.correct -> R.string.game_result_correct to Ovr.Green
        res.answer == null -> R.string.game_result_no_answer to Ovr.Red
        else -> R.string.game_result_wrong to Ovr.Red
    }
    val onColor = if (color == Ovr.Green) Ovr.Ink else Ovr.White
    val shape = RoundedCornerShape(22.dp)
    Column(
        Modifier.fillMaxWidth().popIn(round.n).clip(shape).background(color).padding(18.dp).testTag("result"),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        ResultBurst(res?.delta)
        Text(stringResource(title), Modifier.testTag("result-title"), style = MaterialTheme.typography.headlineSmall, color = onColor, textAlign = TextAlign.Center)
        if (res != null) Text(signed(res.delta), Modifier.testTag("result-delta"), style = MaterialTheme.typography.displayLarge, color = onColor)
        if (res != null && res.bonus > 0) Text(stringResource(R.string.game_fastest_bonus), Modifier.testTag("result-bonus"), style = MaterialTheme.typography.titleMedium, color = onColor)
    }
    val right = reveal?.correct?.let { round.options.getOrNull(it) }
    if (right != null) {
        Text(stringResource(R.string.game_right_answer, right), Modifier.fillMaxWidth().testTag("right-answer"), style = MaterialTheme.typography.titleMedium, color = Ovr.White, textAlign = TextAlign.Center)
    }
    Ranking(lobby, round)
}

/** Animação do resultado: visto a verde quando ganhei pontos, cruz a vermelho quando perdi (sem animação a zero). */
@Composable
private fun ResultBurst(delta: Int?) {
    when {
        delta == null || delta == 0 -> Unit
        delta > 0 -> LottieBurst(R.raw.anim_correct, "lottie-correct", size = 96.dp)
        else -> LottieBurst(R.raw.anim_wrong, "lottie-wrong", size = 96.dp)
    }
}

@Composable
private fun Final(lobby: Lobby) {
    val mine = lobby.ranking.firstOrNull { it.player.uid == lobby.myUid }
    if (mine?.place == 1) Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) { LottieBurst(R.raw.anim_win, "lottie-win", size = 180.dp) }
    if (mine != null) PlaceBox(mine.place, shared = lobby.ranking.count { it.place == mine.place } > 1)
    Podium(lobby)
    Awards(lobby)
    if (!lobby.amHost) {
        Text(stringResource(R.string.game_over_wait), Modifier.fillMaxWidth(), style = MaterialTheme.typography.bodyLarge, color = Ovr.Muted, textAlign = TextAlign.Center)
    }
    Ranking(lobby, null)
}

private val Silver = Color(0xFFCFD3E6)
private fun placeColor(place: Int) = when (place) { 1 -> Ovr.Yellow; 2 -> Silver; 3 -> Ovr.Orange; else -> Ovr.Outline }

/** O meu lugar no fim do jogo, em destaque. */
@Composable
private fun PlaceBox(place: Int, shared: Boolean) {
    val text = when {
        place == 1 && !shared -> stringResource(R.string.game_final_won)
        place == 1 -> stringResource(R.string.game_final_tied)
        else -> stringResource(R.string.game_final_place, place)
    }
    val shape = RoundedCornerShape(20.dp)
    Row(
        Modifier.fillMaxWidth().popIn("final").clip(shape).background(Ovr.Surface)
            .border(3.dp, if (place == 1) Ovr.Yellow else Ovr.Outline, shape).padding(14.dp).testTag("place"),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Box(Modifier.size(54.dp).clip(RoundedCornerShape(27.dp)).background(placeColor(place)), contentAlignment = Alignment.Center) {
            Text(place.toString(), style = MaterialTheme.typography.headlineMedium, color = if (place <= 3) Ovr.Ink else Ovr.White)
        }
        Text(text, Modifier.weight(1f).testTag("place-text"), style = MaterialTheme.typography.titleLarge, color = if (place == 1) Ovr.Yellow else Ovr.White)
    }
}

/**
 * Pódio dos três primeiros, como na TV: o 2.º à esquerda, o 1.º ao centro e mais alto, o 3.º à direita.
 * Os degraus sobem um de cada vez, primeiro o 3.º lugar e só no fim o vencedor. Com empates, o número é o lugar verdadeiro.
 */
@Composable
private fun Podium(lobby: Lobby) {
    val top = lobby.ranking.take(3)
    Row(Modifier.fillMaxWidth().testTag("podium"), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Bottom) {
        listOf(1, 0, 2).forEach { i ->
            val r = top.getOrNull(i)
            if (r == null) Box(Modifier.weight(1f)) else PodiumStep(r.player, r.place, i, Modifier.weight(1f))
        }
    }
}

@Composable
private fun PodiumStep(p: pt.ouvaiouracha.domain.model.Player, place: Int, index: Int, modifier: Modifier) {
    val heights = listOf(120, 86, 60)
    val delays = listOf(1500, 800, 200)
    val grow = remember { Animatable(0f) }
    LaunchedEffect(Unit) { grow.animateTo(1f, tween(durationMillis = 500, delayMillis = delays[index])) }
    Column(
        modifier.graphicsLayer { alpha = grow.value }.testTag("podium-${index + 1}"),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        AvatarBadge(p.avatar, if (index == 0) 64.dp else 48.dp)
        Text(p.name, Modifier.testTag("podium-name-${index + 1}"), style = MaterialTheme.typography.titleMedium, color = if (index == 0) Ovr.Yellow else Ovr.White, maxLines = 1, overflow = TextOverflow.Ellipsis)
        Text(stringResource(R.string.game_points, p.score), style = MaterialTheme.typography.labelLarge, color = Ovr.Muted)
        Box(
            Modifier.fillMaxWidth().height((heights[index] * grow.value).dp)
                .clip(RoundedCornerShape(topStart = 14.dp, topEnd = 14.dp)).background(placeColor(place)),
            contentAlignment = Alignment.TopCenter,
        ) {
            Text(place.toString(), Modifier.padding(top = 6.dp), style = MaterialTheme.typography.headlineMedium, color = Ovr.Ink)
        }
    }
}

/** Prémios do fim do jogo, calculados pelo servidor; os meus ficam com contorno amarelo. */
@Composable
private fun Awards(lobby: Lobby) {
    val shown = lobby.session.awards.mapNotNull { a ->
        val winners = a.uids.mapNotNull { u -> lobby.players.firstOrNull { it.uid == u } }
        if (winners.isEmpty()) null else a to winners
    }
    if (shown.isEmpty()) return
    Panel(Modifier.testTag("awards")) {
        Text(stringResource(R.string.awards_title), style = MaterialTheme.typography.titleLarge, color = Ovr.Yellow)
        shown.forEachIndexed { i, (a, winners) ->
            val mine = lobby.myUid in a.uids
            val (icon, title, detail) = when (a.kind) {
                AwardKind.STREAK -> Triple("🔥", R.string.award_streak, R.string.award_streak_d)
                AwardKind.DAREDEVIL -> Triple("⚡", R.string.award_daredevil, R.string.award_daredevil_d)
                AwardKind.PERFORMER -> Triple("🎭", R.string.award_performer, R.string.award_performer_d)
                AwardKind.BLUFFER -> Triple("🃏", R.string.award_bluffer, R.string.award_bluffer_d)
                AwardKind.DETECTIVE -> Triple("🔍", R.string.award_detective, R.string.award_detective_d)
            }
            val names = winners.take(3).joinToString(", ") { it.name } + if (winners.size > 3) " +${winners.size - 3}" else ""
            val shape = RoundedCornerShape(16.dp)
            Row(
                Modifier.fillMaxWidth().popIn("award-$i").clip(shape).background(Ovr.Surface)
                    .border(2.dp, if (mine) Ovr.Yellow else Ovr.Outline, shape).padding(10.dp).testTag("award-${a.kind.code}"),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text(icon, style = MaterialTheme.typography.headlineSmall)
                AvatarBadge(winners.first().avatar, 36.dp)
                Column(Modifier.weight(1f)) {
                    Text(stringResource(title), style = MaterialTheme.typography.labelLarge, color = Ovr.Yellow)
                    Text(names, Modifier.testTag("award-${a.kind.code}-who"), style = MaterialTheme.typography.titleMedium, color = Ovr.White, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(stringResource(detail, a.value), style = MaterialTheme.typography.bodyMedium, color = Ovr.Muted)
                }
            }
        }
    }
}

/** Classificação, com o que cada um ganhou ou perdeu na ronda acabada de revelar. */
@Composable
private fun Ranking(lobby: Lobby, round: Round?) {
    val me = lobby.me
    val place = lobby.myPlace
    Panel(Modifier.testTag("ranking")) {
        Text(stringResource(R.string.game_ranking), style = MaterialTheme.typography.titleLarge, color = Ovr.Yellow)
        if (me != null && place != null) {
            Text(stringResource(R.string.game_score_line, me.score, place, lobby.players.size), Modifier.testTag("score-line"), style = MaterialTheme.typography.titleMedium, color = Ovr.White)
        }
        val moves = Feel.movement(lobby.players, round)
        lobby.ranking.forEach { (p, pos) ->
            val res = round?.reveal?.players?.get(p.uid)
            val move = moves[p.uid]
            Row(
                Modifier.fillMaxWidth().testTag("rank-${p.uid}"),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text(pos.toString(), Modifier.width(26.dp), style = MaterialTheme.typography.headlineSmall, color = Ovr.Yellow, textAlign = TextAlign.Center)
                if (move != null) {
                    // quem subiu ou desceu de lugar com esta ronda
                    Text(
                        if (move.up) "▲" else if (move.down) "▼" else "", Modifier.width(16.dp).testTag("move-${p.uid}"),
                        style = MaterialTheme.typography.labelLarge, color = if (move.up) Ovr.Green else Ovr.Red, textAlign = TextAlign.Center,
                    )
                }
                AvatarBadge(p.avatar, 36.dp, dimmed = !p.connected)
                Text(p.name, Modifier.weight(1f), style = MaterialTheme.typography.titleMedium, color = if (p.uid == lobby.myUid) Ovr.Yellow else Ovr.White, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (res != null) {
                    Text(signed(res.delta), style = MaterialTheme.typography.titleMedium, color = if (res.delta > 0) Ovr.Green else if (res.delta < 0) Ovr.Red else Ovr.Muted)
                }
                Text(stringResource(R.string.game_points, animatedScore(p.score, move?.prevScore, round?.n)), Modifier.testTag("points-${p.uid}"), style = MaterialTheme.typography.titleMedium, color = Ovr.White)
            }
        }
    }
}

// ---------- fase 4: «Faz-te à Vida!», «Papo ou Verdade?» e «Quem É Que…?» ----------

private fun actorName(lobby: Lobby, round: Round): String = lobby.players.firstOrNull { it.uid == round.actor }?.name ?: "…"

/** Botão grande de uma só linha (votar, escolher). */
@Composable
private fun ChoiceButton(title: String, color: Color, textColor: Color, enabled: Boolean, tag: String, onClick: () -> Unit) {
    val shape = RoundedCornerShape(22.dp)
    Box(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 72.dp)
            .clip(shape)
            .background(if (enabled) color else Ovr.SurfaceHigh)
            .border(2.dp, Color.White.copy(alpha = 0.25f), shape)
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick)
            .testTag(tag)
            .padding(vertical = 14.dp, horizontal = 12.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(title, style = MaterialTheme.typography.headlineMedium, color = if (enabled) textColor else Ovr.Muted, textAlign = TextAlign.Center)
    }
}

/** Desafio VAI ou RACHA: só quem vai atuar escolhe, sabendo apenas o tipo de desafio. */
@Composable
private fun ChallengeBetPhase(s: LobbyState.Ready, round: Round, vm: LobbyViewModel, frozen: Long?, enabled: Boolean) {
    val lobby = s.lobby
    if (round.actor != lobby.myUid) {
        Panel(Modifier.testTag("wait-bet")) {
            Text(stringResource(R.string.game_bet_title), style = MaterialTheme.typography.headlineMedium, color = Ovr.Yellow)
            Text(stringResource(R.string.game_ch_wait_bet, actorName(lobby, round)), style = MaterialTheme.typography.bodyLarge, color = Ovr.White)
            TimerBar(round, vm, frozen)
        }
        return
    }
    val type = categoryText(round)
    Panel {
        Text(stringResource(R.string.game_your_turn), style = MaterialTheme.typography.headlineMedium, color = Ovr.Yellow)
        Text(stringResource(R.string.game_ch_bet, type), Modifier.testTag("bet-theme"), style = MaterialTheme.typography.titleMedium, color = Ovr.White)
        TimerBar(round, vm, frozen)
    }
    BigChoice(stringResource(R.string.game_vai), stringResource(R.string.game_ch_bet_vai_hint, signedPoints(s.lobby.session.points.vaiWin), signedPoints(s.lobby.session.points.vaiLose)), Ovr.Orange, Ovr.Ink, enabled && !s.busy, "bet-vai") { vm.bet(Bet.VAI) }
    BigChoice(stringResource(R.string.game_racha), stringResource(R.string.game_ch_bet_racha_hint), Ovr.Purple, Ovr.White, enabled && !s.busy, "bet-racha") { vm.bet(Bet.RACHA) }
}

/** Desafio: quem atua vê o desafio e o botão «Feito!»; os outros assistem (o anfitrião pode abrir a votação). */
@Composable
private fun ShowPhase(s: LobbyState.Ready, round: Round, vm: LobbyViewModel, frozen: Long?, enabled: Boolean) {
    val lobby = s.lobby
    if (round.actor == lobby.myUid) {
        Panel {
            CategoryChip(round)
            Text(stringResource(R.string.game_your_turn), style = MaterialTheme.typography.headlineMedium, color = Ovr.Yellow)
            Text(round.question, Modifier.testTag("challenge"), style = MaterialTheme.typography.titleLarge, color = Ovr.White)
            if (round.group) Text(stringResource(R.string.game_group_lead), Modifier.testTag("group-note"), style = MaterialTheme.typography.bodyLarge, color = Ovr.Green)
            TimerBar(round, vm, frozen)
        }
        NeonButton(stringResource(R.string.game_done), vm::finishTurn, Modifier.testTag("done"), color = Ovr.Orange, textColor = Ovr.Ink, enabled = enabled, loading = s.busy)
        return
    }
    Panel(Modifier.testTag("watch")) {
        CategoryChip(round)
        Text(stringResource(R.string.game_ch_watch, actorName(lobby, round)), style = MaterialTheme.typography.titleLarge, color = Ovr.White)
        if (round.group) Text(stringResource(R.string.game_group_join, actorName(lobby, round)), Modifier.testTag("group-note"), style = MaterialTheme.typography.bodyLarge, color = Ovr.Green)
        TimerBar(round, vm, frozen)
    }
    if (lobby.amHost) {
        NeonButton(stringResource(R.string.game_end_turn), vm::finishTurn, Modifier.testTag("done"), color = Ovr.Orange, textColor = Ovr.Ink, enabled = enabled, loading = s.busy)
    }
}

/** Bluff: só quem apresenta recebe a afirmação e fica a saber se é verdade. */
@Composable
private fun TellPhase(s: LobbyState.Ready, round: Round, vm: LobbyViewModel, frozen: Long?, enabled: Boolean) {
    val lobby = s.lobby
    if (round.actor == lobby.myUid) {
        val mine = s.myRound
        Panel {
            Text(stringResource(R.string.game_bl_your_turn), style = MaterialTheme.typography.headlineSmall, color = Ovr.Yellow)
            Text(mine?.text.orEmpty().ifEmpty { "…" }, Modifier.testTag("statement"), style = MaterialTheme.typography.titleLarge, color = Ovr.White)
            val truth = mine?.truth
            if (truth != null) {
                Text(
                    stringResource(if (truth) R.string.game_bl_true else R.string.game_bl_false),
                    Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(if (truth) Ovr.Green else Ovr.Red).padding(12.dp).testTag("truth"),
                    style = MaterialTheme.typography.titleMedium, color = if (truth) Ovr.Ink else Ovr.White, textAlign = TextAlign.Center,
                )
            }
            TimerBar(round, vm, frozen)
        }
        NeonButton(stringResource(R.string.game_bl_told), vm::finishTurn, Modifier.testTag("done"), color = Ovr.Orange, textColor = Ovr.Ink, enabled = enabled, loading = s.busy)
        return
    }
    Panel(Modifier.testTag("listen")) {
        CategoryChip(round)
        Text(stringResource(R.string.game_bl_listen, actorName(lobby, round)), style = MaterialTheme.typography.titleLarge, color = Ovr.White)
        TimerBar(round, vm, frozen)
    }
    if (lobby.amHost) {
        NeonButton(stringResource(R.string.game_end_turn), vm::finishTurn, Modifier.testTag("done"), color = Ovr.Orange, textColor = Ovr.Ink, enabled = enabled, loading = s.busy)
    }
}

/** Votação secreta: sim ou não (desafio e bluff), ou noutro jogador («Quem É Que…?»). */
@Composable
private fun VotePhase(s: LobbyState.Ready, round: Round, vm: LobbyViewModel, frozen: Long?, enabled: Boolean) {
    val lobby = s.lobby
    val who = round.mode == GameMode.WHO
    if (!who && round.actor == lobby.myUid) {
        Panel(Modifier.testTag("judged")) {
            Text(stringResource(R.string.game_being_judged), style = MaterialTheme.typography.headlineSmall, color = Ovr.Yellow)
            TimerBar(round, vm, frozen)
        }
        return
    }
    if (s.myRound?.vote != null) {
        Panel(Modifier.testTag("voted")) {
            Text(stringResource(R.string.game_vote_sent), style = MaterialTheme.typography.headlineSmall, color = Ovr.Yellow)
            Text(stringResource(R.string.game_waiting_others), style = MaterialTheme.typography.bodyLarge, color = Ovr.Muted)
            TimerBar(round, vm, frozen)
        }
        return
    }
    val can = enabled && !s.busy
    if (who) {
        Panel {
            CategoryChip(round)
            Text(round.question, Modifier.testTag("question"), style = MaterialTheme.typography.titleLarge, color = Ovr.White)
            TimerBar(round, vm, frozen)
            Text(stringResource(R.string.game_who_pick), style = MaterialTheme.typography.bodyLarge, color = Ovr.Muted)
        }
        lobby.players.filter { it.uid != lobby.myUid }.forEach { p ->
            val shape = RoundedCornerShape(18.dp)
            Row(
                Modifier
                    .fillMaxWidth()
                    .heightIn(min = 56.dp)
                    .clip(shape)
                    .background(Ovr.SurfaceHigh)
                    .border(2.dp, Ovr.Outline, shape)
                    .clickable(enabled = can, role = Role.Button) { vm.vote(p.uid) }
                    .testTag("pick-${p.uid}")
                    .padding(horizontal = 14.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                AvatarBadge(p.avatar, 40.dp, dimmed = !p.connected)
                Text(p.name, Modifier.weight(1f), style = MaterialTheme.typography.titleLarge, color = if (can) Ovr.White else Ovr.Muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
        return
    }
    val challenge = round.mode == GameMode.CHALLENGES
    Panel {
        CategoryChip(round)
        Text(
            if (challenge) stringResource(R.string.game_ch_vote_question, actorName(lobby, round)) else round.question,
            Modifier.testTag("question"), style = MaterialTheme.typography.titleLarge, color = Ovr.White,
        )
        if (!challenge) Text(stringResource(R.string.game_bl_vote_question), style = MaterialTheme.typography.bodyLarge, color = Ovr.Muted)
        TimerBar(round, vm, frozen)
    }
    ChoiceButton(stringResource(if (challenge) R.string.game_ch_vote_yes else R.string.game_bl_vote_yes), Ovr.Green, Ovr.Ink, can, "vote-yes") { vm.vote("yes") }
    ChoiceButton(stringResource(if (challenge) R.string.game_ch_vote_no else R.string.game_bl_vote_no), Ovr.Red, Ovr.White, can, "vote-no") { vm.vote("no") }
}

/** Revelação dos modos novos: o que me aconteceu, o que a ronda mostrou e a classificação. */
@Composable
private fun ModeRevealPhase(lobby: Lobby, round: Round, mine: MyRound?) {
    val reveal = round.reveal
    val res = reveal?.players?.get(lobby.myUid)
    val iAct = round.actor == lobby.myUid
    val name = actorName(lobby, round)
    val voted = res?.vote != null
    val won = res?.correct == true
    val title: String
    val color: Color
    when (round.mode) {
        GameMode.CHALLENGES -> when {
            iAct && reveal?.skipped == true -> { title = stringResource(R.string.game_res_ch_skipped); color = Ovr.SurfaceHigh }
            iAct && reveal?.approved == true -> { title = stringResource(R.string.game_res_ch_done); color = Ovr.Green }
            iAct -> { title = stringResource(R.string.game_res_ch_failed); color = Ovr.Red }
            reveal?.skipped == true -> { title = stringResource(R.string.game_res_ch_other_skipped, name); color = Ovr.SurfaceHigh }
            voted -> { title = stringResource(R.string.game_res_watched); color = Ovr.SurfaceHigh }
            else -> { title = stringResource(R.string.game_res_no_vote); color = Ovr.SurfaceHigh }
        }
        GameMode.BLUFF -> when {
            iAct && won -> { title = stringResource(R.string.game_res_fooled); color = Ovr.Green }
            iAct -> { title = stringResource(R.string.game_res_not_fooled); color = Ovr.Red }
            voted && won -> { title = stringResource(R.string.game_res_guess_right); color = Ovr.Green }
            voted -> { title = stringResource(R.string.game_res_guess_wrong); color = Ovr.Red }
            else -> { title = stringResource(R.string.game_res_no_vote); color = Ovr.SurfaceHigh }
        }
        else -> when {
            won -> { title = stringResource(R.string.game_res_who_won); color = Ovr.Green }
            mine?.vote != null -> { title = stringResource(R.string.game_res_who_lost); color = Ovr.SurfaceHigh }
            else -> { title = stringResource(R.string.game_res_no_vote); color = Ovr.SurfaceHigh }
        }
    }
    val onColor = if (color == Ovr.Green) Ovr.Ink else Ovr.White
    Column(
        Modifier.popIn(round.n).fillMaxWidth().clip(RoundedCornerShape(22.dp)).background(color).padding(18.dp).testTag("result"),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        ResultBurst(res?.delta)
        Text(title, Modifier.testTag("result-title"), style = MaterialTheme.typography.headlineSmall, color = onColor, textAlign = TextAlign.Center)
        if (res != null) Text(signed(res.delta), Modifier.testTag("result-delta"), style = MaterialTheme.typography.displayLarge, color = onColor)
    }
    val detail: String? = when {
        reveal == null -> null
        round.mode == GameMode.CHALLENGES -> if (reveal.skipped) null else stringResource(R.string.game_votes_yes_no, reveal.yes, reveal.no)
        round.mode == GameMode.BLUFF -> stringResource(if (reveal.truth == true) R.string.game_it_is_true else R.string.game_it_is_false) + " " + reveal.why
        else -> {
            val top = lobby.players.filter { it.uid in reveal.top }
            when (top.size) {
                0 -> stringResource(R.string.game_who_none)
                1 -> stringResource(R.string.game_who_top, top[0].name)
                else -> stringResource(R.string.game_who_tie)
            }
        }
    }
    if (detail != null) {
        Text(detail, Modifier.fillMaxWidth().testTag("detail"), style = MaterialTheme.typography.titleMedium, color = Ovr.White, textAlign = TextAlign.Center)
    }
    Ranking(lobby, round)
}
