package pt.ouvaiouracha.app.ui.screens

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
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import pt.ouvaiouracha.app.R
import pt.ouvaiouracha.app.ui.LobbyState
import pt.ouvaiouracha.app.ui.LobbyViewModel
import pt.ouvaiouracha.app.ui.categoryLabel
import pt.ouvaiouracha.app.ui.components.AvatarBadge
import pt.ouvaiouracha.app.ui.components.ErrorBanner
import pt.ouvaiouracha.app.ui.components.NeonButton
import pt.ouvaiouracha.app.ui.components.Panel
import pt.ouvaiouracha.app.ui.components.StageScreen
import pt.ouvaiouracha.app.ui.message
import pt.ouvaiouracha.app.ui.theme.Ovr
import pt.ouvaiouracha.domain.model.Bet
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
        when {
            finished -> Final(lobby)
            round == null || lobby.playState == GameState.STARTING || round.phase == RoundPhase.COUNTDOWN -> Countdown(round, vm, frozen)
            round.phase == RoundPhase.BET -> BetPhase(s, round, vm, frozen, enabled = !paused)
            round.phase == RoundPhase.ANSWER -> AnswerPhase(s, round, vm, frozen, enabled = !paused)
            else -> RevealPhase(lobby, round)
        }
    }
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
    Row(Modifier.fillMaxWidth().testTag("timer"), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Box(Modifier.weight(1f).height(12.dp).clip(RoundedCornerShape(6.dp)).background(Ovr.Outline)) {
            Box(Modifier.fillMaxHeight().fillMaxWidth((left.toFloat() / total).coerceIn(0f, 1f)).clip(RoundedCornerShape(6.dp)).background(if (late) Ovr.Red else Ovr.Yellow))
        }
        Text(secs.toString(), Modifier.width(36.dp), style = MaterialTheme.typography.headlineSmall, color = if (late) Ovr.Red else Ovr.White, textAlign = TextAlign.End)
    }
}

@Composable
private fun CategoryChip(round: Round) {
    val label = categoryLabel(round.category) ?: return
    Text(
        stringResource(label),
        Modifier.clip(RoundedCornerShape(50)).background(Ovr.Purple).padding(horizontal = 12.dp, vertical = 4.dp).testTag("category"),
        style = MaterialTheme.typography.labelMedium, color = Ovr.White,
    )
}

@Composable
private fun Countdown(round: Round?, vm: LobbyViewModel, frozen: Long?) {
    Panel(Modifier.testTag("countdown")) {
        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (round != null) {
                val (secs, _) = secondsLeft(round.deadline, vm, frozen)
                Text(secs.toString(), style = MaterialTheme.typography.displayLarge.copy(fontSize = MaterialTheme.typography.displayLarge.fontSize * 2.4f, lineHeight = MaterialTheme.typography.displayLarge.lineHeight * 2.4f), color = Ovr.Yellow)
            }
            Text(stringResource(R.string.game_watch_tv), style = MaterialTheme.typography.bodyLarge, color = Ovr.White, textAlign = TextAlign.Center)
        }
    }
}

@Composable
private fun BetPhase(s: LobbyState.Ready, round: Round, vm: LobbyViewModel, frozen: Long?, enabled: Boolean) {
    val mine = s.myRound?.bet
    val theme = categoryLabel(round.category)?.let { stringResource(it) }.orEmpty()
    Panel {
        Text(stringResource(R.string.game_bet_title), style = MaterialTheme.typography.headlineMedium, color = Ovr.Yellow)
        Text(stringResource(R.string.game_bet_theme, theme), Modifier.testTag("bet-theme"), style = MaterialTheme.typography.titleMedium, color = Ovr.White)
        TimerBar(round, vm, frozen)
    }
    if (mine != null) {
        Panel(Modifier.testTag("bet-chosen")) {
            Text(stringResource(if (mine == Bet.VAI) R.string.game_vai else R.string.game_racha), style = MaterialTheme.typography.displayMedium, color = if (mine == Bet.VAI) Ovr.Orange else Ovr.Purple)
            Text(stringResource(if (mine == Bet.VAI) R.string.game_bet_chosen_vai else R.string.game_bet_chosen_racha), style = MaterialTheme.typography.bodyLarge, color = Ovr.White)
            Text(stringResource(R.string.game_waiting_others), style = MaterialTheme.typography.bodyMedium, color = Ovr.Muted)
        }
    } else {
        BigChoice(stringResource(R.string.game_vai), stringResource(R.string.game_bet_vai_hint), Ovr.Orange, Ovr.Ink, enabled && !s.busy, "bet-vai") { vm.bet(Bet.VAI) }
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
    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 60.dp)
            .clip(shape)
            .background(if (enabled || picked) color else color.copy(alpha = 0.35f))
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
        Modifier.fillMaxWidth().clip(shape).background(color).padding(18.dp).testTag("result"),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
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

@Composable
private fun Final(lobby: Lobby) {
    if (!lobby.amHost) {
        Text(stringResource(R.string.game_over_wait), Modifier.fillMaxWidth(), style = MaterialTheme.typography.bodyLarge, color = Ovr.Muted, textAlign = TextAlign.Center)
    }
    Ranking(lobby, null)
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
        lobby.ranking.forEach { (p, pos) ->
            val res = round?.reveal?.players?.get(p.uid)
            Row(
                Modifier.fillMaxWidth().testTag("rank-${p.uid}"),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Text(pos.toString(), Modifier.width(26.dp), style = MaterialTheme.typography.headlineSmall, color = Ovr.Yellow, textAlign = TextAlign.Center)
                AvatarBadge(p.avatar, 36.dp, dimmed = !p.connected)
                Text(p.name, Modifier.weight(1f), style = MaterialTheme.typography.titleMedium, color = if (p.uid == lobby.myUid) Ovr.Yellow else Ovr.White, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (res != null) {
                    Text(signed(res.delta), style = MaterialTheme.typography.titleMedium, color = if (res.delta > 0) Ovr.Green else if (res.delta < 0) Ovr.Red else Ovr.Muted)
                }
                Text(stringResource(R.string.game_points, p.score), style = MaterialTheme.typography.titleMedium, color = Ovr.White)
            }
        }
    }
}
