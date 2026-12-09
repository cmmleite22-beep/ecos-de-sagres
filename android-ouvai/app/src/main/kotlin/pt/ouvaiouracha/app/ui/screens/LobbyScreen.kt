package pt.ouvaiouracha.app.ui.screens

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import pt.ouvaiouracha.app.R
import pt.ouvaiouracha.app.ui.LobbyState
import pt.ouvaiouracha.app.ui.LobbyViewModel
import pt.ouvaiouracha.app.ui.components.AvatarBadge
import pt.ouvaiouracha.app.ui.components.ErrorBanner
import pt.ouvaiouracha.app.ui.components.NeonButton
import pt.ouvaiouracha.app.ui.components.Panel
import pt.ouvaiouracha.app.ui.components.StageBackground
import pt.ouvaiouracha.app.ui.components.StageScreen
import pt.ouvaiouracha.app.ui.message
import pt.ouvaiouracha.app.ui.theme.Ovr
import pt.ouvaiouracha.domain.model.Lobby
import pt.ouvaiouracha.domain.model.Player

@Composable
fun LobbyScreen(vm: LobbyViewModel, onExit: () -> Unit) {
    val state by vm.state.collectAsStateWithLifecycle()
    var confirmLeave by remember { mutableStateOf(false) }
    BackHandler { if (state is LobbyState.Ready) confirmLeave = true else onExit() }

    when (val s = state) {
        LobbyState.Loading -> StageBackground {
            Text(
                stringResource(R.string.lobby_loading),
                Modifier.align(Alignment.Center),
                style = MaterialTheme.typography.titleLarge, color = Ovr.White,
            )
        }

        is LobbyState.Closed -> {
            if (s.byMe) {
                LaunchedEffect(Unit) { onExit() }
            } else {
                StageBackground {
                    Column(
                        Modifier.fillMaxSize().padding(24.dp),
                        verticalArrangement = Arrangement.spacedBy(20.dp, Alignment.CenterVertically),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        Text(stringResource(R.string.lobby_closed), style = MaterialTheme.typography.headlineMedium, color = Ovr.White, textAlign = TextAlign.Center)
                        NeonButton(stringResource(R.string.ok), onExit, Modifier.testTag("closed-ok"))
                    }
                }
            }
        }

        is LobbyState.Ready -> {
            LobbyContent(s, onLeave = { confirmLeave = true })
            if (confirmLeave) {
                AlertDialog(
                    onDismissRequest = { confirmLeave = false },
                    containerColor = Ovr.Surface,
                    title = { Text(stringResource(R.string.lobby_leave_confirm_title), style = MaterialTheme.typography.titleLarge) },
                    text = {
                        Text(
                            stringResource(if (s.lobby.amHost) R.string.lobby_leave_confirm_host else R.string.lobby_leave_confirm_player),
                            style = MaterialTheme.typography.bodyLarge,
                        )
                    },
                    confirmButton = {
                        TextButton(onClick = { confirmLeave = false; vm.leave() }, modifier = Modifier.testTag("leave-confirm")) {
                            Text(stringResource(R.string.lobby_leave), color = Ovr.Red, style = MaterialTheme.typography.titleMedium)
                        }
                    },
                    dismissButton = {
                        TextButton(onClick = { confirmLeave = false }) {
                            Text(stringResource(R.string.cancel), color = Ovr.White, style = MaterialTheme.typography.titleMedium)
                        }
                    },
                )
            }
        }
    }
}

@Composable
private fun LobbyContent(s: LobbyState.Ready, onLeave: () -> Unit) {
    val lobby = s.lobby
    StageScreen(
        title = stringResource(R.string.lobby_title),
        onBack = null,
        bottom = {
            s.error?.let { ErrorBanner(stringResource(it.message())) }
            StatusLine(lobby)
            NeonButton(
                stringResource(R.string.lobby_leave), onLeave,
                Modifier.testTag("leave"),
                color = Ovr.SurfaceHigh, height = 52.dp, loading = s.leaving,
            )
        },
    ) {
        Panel {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                Column {
                    Text(stringResource(R.string.lobby_pin), style = MaterialTheme.typography.labelMedium, color = Ovr.Muted)
                    Text(
                        lobby.session.pin.chunked(3).joinToString(" "),
                        style = MaterialTheme.typography.displayLarge.copy(letterSpacing = 2.sp),
                        color = Ovr.Yellow,
                        modifier = Modifier.testTag("lobby-pin"),
                    )
                }
                Text(
                    stringResource(R.string.lobby_players, lobby.players.size, lobby.session.maxPlayers),
                    style = MaterialTheme.typography.titleMedium, color = Ovr.White,
                    modifier = Modifier.testTag("lobby-count"),
                )
            }
        }
        lobby.players.chunked(2).forEach { row ->
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                row.forEach { p -> PlayerCard(p, isMe = p.uid == lobby.myUid, modifier = Modifier.weight(1f)) }
                if (row.size == 1) Box(Modifier.weight(1f))
            }
        }
    }
}

@Composable
private fun StatusLine(lobby: Lobby) {
    val missing = lobby.missingPlayers
    val (text, color) = when {
        missing > 0 -> pluralStringResource(R.plurals.lobby_missing, missing, missing) to Ovr.Yellow
        lobby.amHost -> stringResource(R.string.lobby_ready) to Ovr.Green
        else -> stringResource(R.string.lobby_wait_host) to Ovr.Green
    }
    Text(
        text,
        Modifier.fillMaxWidth().testTag("lobby-status"),
        style = MaterialTheme.typography.titleMedium, color = color, textAlign = TextAlign.Center,
    )
}

@Composable
private fun PlayerCard(p: Player, isMe: Boolean, modifier: Modifier = Modifier) {
    Panel(modifier.testTag("player-${p.uid}"), padding = androidx.compose.foundation.layout.PaddingValues(12.dp)) {
        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) {
            AvatarBadge(p.avatar, 76.dp, dimmed = !p.connected)
            Text(p.name, style = MaterialTheme.typography.titleMedium, color = Ovr.White, maxLines = 1, overflow = TextOverflow.Ellipsis)
            // altura fixa, para os cartões ficarem todos iguais com ou sem etiquetas
            Row(Modifier.height(24.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                if (p.isHost) Tag(stringResource(R.string.lobby_host), Ovr.Orange)
                if (isMe) Tag(stringResource(R.string.lobby_you), Ovr.Purple)
                if (!p.connected) Tag(stringResource(R.string.lobby_offline), Ovr.Red)
            }
        }
    }
}

@Composable
private fun Tag(text: String, color: Color) {
    Text(
        text,
        Modifier.clip(RoundedCornerShape(8.dp)).background(color).padding(horizontal = 8.dp, vertical = 3.dp),
        style = MaterialTheme.typography.labelMedium,
        color = if (color == Ovr.Purple || color == Ovr.Red) Ovr.White else Ovr.Ink,
    )
}
