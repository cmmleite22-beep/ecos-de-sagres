package pt.ouvaiouracha.app.ui.screens

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.animation.core.tween
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.size
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.runtime.DisposableEffect
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter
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
import pt.ouvaiouracha.app.ui.UnlockDialog
import pt.ouvaiouracha.app.ui.FreeGamesLine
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
import pt.ouvaiouracha.domain.model.TvDevice
import pt.ouvaiouracha.domain.model.TvStage
import pt.ouvaiouracha.domain.model.TvStatus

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
                        Text(stringResource(R.string.lobby_closed_why), style = MaterialTheme.typography.bodyLarge, color = Ovr.Muted, textAlign = TextAlign.Center)
                        NeonButton(stringResource(R.string.ok), onExit, Modifier.testTag("closed-ok"))
                    }
                }
            }
        }

        is LobbyState.Ready -> {
            // sala de espera → jogo (e de volta, em «Jogar outra vez») com uma transição suave
            AnimatedContent(
                targetState = s, contentKey = { it.lobby.inGame },
                transitionSpec = { fadeIn(tween(350)) togetherWith fadeOut(tween(200)) }, label = "sala",
            ) { st ->
                if (st.lobby.inGame) GameContent(st, vm, onLeave = { confirmLeave = true }) else LobbyContent(st, vm, onLeave = { confirmLeave = true })
            }
            val unlock by vm.unlock.collectAsStateWithLifecycle()
            unlock?.let { UnlockDialog(it, onBuy = vm::buyUnlock, onRestore = vm::restoreUnlock, onDismiss = vm::dismissUnlock) }
            if (confirmLeave) {
                AlertDialog(
                    onDismissRequest = { confirmLeave = false },
                    containerColor = Ovr.Surface,
                    title = { Text(stringResource(R.string.lobby_leave_confirm_title), style = MaterialTheme.typography.titleLarge) },
                    text = {
                        Text(
                            stringResource(
                                when {
                                    s.lobby.inGame -> R.string.game_leave_confirm
                                    s.lobby.amHost -> R.string.lobby_leave_confirm_host
                                    else -> R.string.lobby_leave_confirm_player
                                },
                            ),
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
private fun LobbyContent(s: LobbyState.Ready, vm: LobbyViewModel, onLeave: () -> Unit) {
    val lobby = s.lobby
    val tv by vm.tv.collectAsStateWithLifecycle()
    var kickTarget by remember { mutableStateOf<Player?>(null) }
    kickTarget?.let { target ->
        AlertDialog(
            onDismissRequest = { kickTarget = null },
            containerColor = Ovr.Surface,
            title = { Text(stringResource(R.string.lobby_kick_title, target.name), style = MaterialTheme.typography.titleLarge) },
            text = { Text(stringResource(R.string.lobby_kick_text), style = MaterialTheme.typography.bodyLarge) },
            confirmButton = {
                androidx.compose.material3.TextButton({ vm.kick(target.uid); kickTarget = null }, Modifier.testTag("kick-confirm")) {
                    Text(stringResource(R.string.lobby_kick_confirm), color = Ovr.Red)
                }
            },
            dismissButton = {
                androidx.compose.material3.TextButton({ kickTarget = null }, Modifier.testTag("kick-cancel")) { Text(stringResource(R.string.cancel), color = Ovr.White) }
            },
        )
    }
    StageScreen(
        title = stringResource(R.string.lobby_title),
        onBack = null,
        bottom = {
            s.error?.let { ErrorBanner(stringResource(it.message())) }
            StatusLine(lobby)
            if (lobby.amHost) {
                val access by vm.access.collectAsStateWithLifecycle()
                access?.takeIf { !it.paid }?.let { FreeGamesLine(it) }
                NeonButton(
                    stringResource(R.string.lobby_start), vm::start,
                    Modifier.testTag("start"),
                    color = Ovr.Orange, textColor = Ovr.Ink, enabled = lobby.canStart, loading = s.busy,
                )
            }
            NeonButton(
                stringResource(R.string.lobby_leave), onLeave,
                Modifier.testTag("leave"),
                color = Ovr.SurfaceHigh, height = 52.dp, loading = s.leaving,
            )
        },
    ) {
        Panel {
            // o número de jogadores fica na linha do título, para o PIN ter sempre a largura toda
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                Text(stringResource(R.string.lobby_pin), style = MaterialTheme.typography.labelMedium, color = Ovr.Muted)
                Text(
                    stringResource(R.string.lobby_players, lobby.players.size, lobby.session.maxPlayers),
                    style = MaterialTheme.typography.titleMedium, color = Ovr.White,
                    modifier = Modifier.testTag("lobby-count"),
                )
            }
            Text(
                lobby.session.pin.chunked(3).joinToString(" "),
                style = MaterialTheme.typography.displayLarge.copy(letterSpacing = 2.sp),
                color = Ovr.Yellow,
                maxLines = 1,
                modifier = Modifier.testTag("lobby-pin"),
            )
        }
        if (lobby.amHost) {
            TvPanel(tv, vm)
            // modo de contingência: sem TV a mostrar a sala, o telemóvel do anfitrião faz de palco
            if (tv.stage != TvStage.SHOWING) StagePanel(vm.joinUrl + "?pin=" + lobby.session.pin)
        }
        lobby.players.chunked(2).forEach { row ->
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                row.forEach { p ->
                    PlayerCard(
                        p, isMe = p.uid == lobby.myUid, modifier = Modifier.weight(1f),
                        onKick = if (lobby.amHost && p.uid != lobby.myUid) ({ kickTarget = p }) else null,
                    )
                }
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
        lobby.groupModesLeftOut -> stringResource(R.string.lobby_few_modes) to Ovr.Yellow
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
private fun PlayerCard(p: Player, isMe: Boolean, modifier: Modifier = Modifier, onKick: (() -> Unit)? = null) {
    Panel(modifier.testTag("player-${p.uid}"), padding = androidx.compose.foundation.layout.PaddingValues(12.dp)) {
        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) {
            AvatarBadge(p.avatar, 76.dp, dimmed = !p.connected)
            Text(p.name, style = MaterialTheme.typography.titleMedium, color = Ovr.White, maxLines = 1, overflow = TextOverflow.Ellipsis)
            // altura fixa, para os cartões ficarem todos iguais com ou sem etiquetas
            Row(Modifier.height(24.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                if (p.isHost) Tag(stringResource(R.string.lobby_host), Ovr.Orange)
                if (isMe) Tag(stringResource(R.string.lobby_you), Ovr.Purple)
                if (!p.connected) Tag(stringResource(if (p.away) R.string.lobby_away else R.string.lobby_offline), Ovr.Red)
            }
            // só o anfitrião vê: retirar alguém que entrou por engano
            if (onKick != null) {
                androidx.compose.material3.TextButton(onKick, Modifier.height(36.dp).testTag("kick-${p.uid}")) {
                    Text(stringResource(R.string.lobby_kick), style = MaterialTheme.typography.labelLarge, color = Ovr.Red)
                }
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

/** Estado da TV e botões do anfitrião: ligar, tentar outra vez, desligar. */
@Composable
private fun TvPanel(tv: TvStatus, vm: LobbyViewModel) {
    var picking by remember { mutableStateOf(false) }
    val device = tv.deviceName
    val (text, color) = when (tv.stage) {
        TvStage.UNAVAILABLE -> stringResource(R.string.tv_unavailable) to Ovr.Muted
        TvStage.DISCONNECTED -> stringResource(R.string.tv_disconnected) to Ovr.Muted
        TvStage.CONNECTING ->
            (if (device != null) stringResource(R.string.tv_connecting, device) else stringResource(R.string.tv_connecting_unknown)) to Ovr.Yellow
        TvStage.ATTACHING ->
            (if (device != null) stringResource(R.string.tv_attaching, device) else stringResource(R.string.tv_connecting_unknown)) to Ovr.Yellow
        TvStage.SHOWING ->
            (if (device != null) stringResource(R.string.tv_showing, device) else stringResource(R.string.tv_showing_unknown)) to Ovr.Green
        TvStage.FAILED -> stringResource(R.string.tv_failed) to Ovr.Red
    }
    Panel(Modifier.testTag("tv-panel")) {
        Text(stringResource(R.string.tv_title), style = MaterialTheme.typography.labelMedium, color = Ovr.Muted)
        Text(text, Modifier.testTag("tv-status"), style = MaterialTheme.typography.titleMedium, color = color)
        when (tv.stage) {
            TvStage.DISCONNECTED ->
                NeonButton(stringResource(R.string.tv_connect), { picking = true }, Modifier.testTag("tv-connect"), color = Ovr.Orange, textColor = Ovr.Ink, height = 52.dp)
            TvStage.FAILED -> {
                NeonButton(stringResource(R.string.tv_retry), vm::retryTv, Modifier.testTag("tv-retry"), color = Ovr.Orange, textColor = Ovr.Ink, height = 52.dp)
                TextButton(onClick = vm::disconnectTv, modifier = Modifier.testTag("tv-disconnect")) {
                    Text(stringResource(R.string.tv_disconnect), color = Ovr.White, style = MaterialTheme.typography.titleMedium)
                }
            }
            TvStage.CONNECTING, TvStage.ATTACHING, TvStage.SHOWING ->
                TextButton(onClick = vm::disconnectTv, modifier = Modifier.testTag("tv-disconnect")) {
                    Text(stringResource(R.string.tv_disconnect), color = Ovr.White, style = MaterialTheme.typography.titleMedium)
                }
            TvStage.UNAVAILABLE -> Unit
        }
    }
    // a lista fecha sozinha assim que a ligação começa
    LaunchedEffect(tv.stage) { if (tv.stage != TvStage.DISCONNECTED) picking = false }
    if (picking && tv.stage == TvStage.DISCONNECTED) TvPicker(vm, onClose = { picking = false })
}

/** Lista das televisões encontradas na rede. A procura só corre enquanto a lista está aberta. */
@Composable
private fun TvPicker(vm: LobbyViewModel, onClose: () -> Unit) {
    val devices by vm.tvDevices.collectAsStateWithLifecycle()
    DisposableEffect(Unit) {
        vm.searchTvs()
        onDispose { vm.stopSearchingTvs() }
    }
    AlertDialog(
        onDismissRequest = onClose,
        containerColor = Ovr.Surface,
        title = { Text(stringResource(R.string.tv_pick_title), style = MaterialTheme.typography.titleLarge) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                devices.forEach { d -> TvRow(d) { vm.connectTv(d.id); onClose() } }
                if (devices.isEmpty()) Text(stringResource(R.string.tv_searching), Modifier.testTag("tv-searching"), style = MaterialTheme.typography.bodyLarge, color = Ovr.White)
                Text(stringResource(R.string.tv_none_hint), style = MaterialTheme.typography.bodyMedium, color = Ovr.Muted)
            }
        },
        confirmButton = {},
        dismissButton = {
            TextButton(onClick = onClose) { Text(stringResource(R.string.cancel), color = Ovr.White, style = MaterialTheme.typography.titleMedium) }
        },
    )
}

@Composable
private fun TvRow(device: TvDevice, onClick: () -> Unit) {
    val shape = RoundedCornerShape(14.dp)
    Text(
        device.name,
        Modifier
            .fillMaxWidth()
            .clip(shape)
            .background(Ovr.SurfaceHigh)
            .clickable(onClick = onClick)
            .padding(horizontal = 16.dp, vertical = 14.dp)
            .testTag("tv-device-${device.id}"),
        style = MaterialTheme.typography.titleMedium, color = Ovr.White, maxLines = 1, overflow = TextOverflow.Ellipsis,
    )
}

/** Sem TV, o telemóvel do anfitrião mostra o código para os outros entrarem. */
@Composable
private fun StagePanel(link: String) {
    Panel(Modifier.testTag("stage-panel")) {
        Text(stringResource(R.string.stage_title), style = MaterialTheme.typography.titleMedium, color = Ovr.White)
        Row(horizontalArrangement = Arrangement.spacedBy(14.dp), verticalAlignment = Alignment.CenterVertically) {
            QrCode(link, stringResource(R.string.stage_qr), Modifier.size(132.dp).testTag("stage-qr"))
            Text(stringResource(R.string.stage_hint), Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium, color = Ovr.Muted)
        }
    }
}

/** Código QR desenhado na app (ZXing só calcula os módulos; nada sai do telemóvel). */
@Composable
private fun QrCode(text: String, description: String, modifier: Modifier = Modifier) {
    val matrix = remember(text) { QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, 0, 0, mapOf(EncodeHintType.MARGIN to 2)) }
    Canvas(
        modifier.aspectRatio(1f).clip(RoundedCornerShape(10.dp)).background(Color.White).semantics { contentDescription = description },
    ) {
        val cell = size.width / matrix.width
        for (y in 0 until matrix.height) {
            for (x in 0 until matrix.width) {
                if (matrix[x, y]) drawRect(Ovr.Ink, Offset(x * cell, y * cell), Size(cell + 0.5f, cell + 0.5f))
            }
        }
    }
}
