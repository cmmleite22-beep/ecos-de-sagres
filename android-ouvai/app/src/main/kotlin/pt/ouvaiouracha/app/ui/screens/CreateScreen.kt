package pt.ouvaiouracha.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import pt.ouvaiouracha.app.R
import pt.ouvaiouracha.app.ui.CreateViewModel
import pt.ouvaiouracha.app.ui.ProfileEditor
import pt.ouvaiouracha.app.ui.color
import pt.ouvaiouracha.app.ui.components.ErrorBanner
import pt.ouvaiouracha.app.ui.components.NeonButton
import pt.ouvaiouracha.app.ui.components.Panel
import pt.ouvaiouracha.app.ui.components.SectionTitle
import pt.ouvaiouracha.app.ui.components.StageScreen
import pt.ouvaiouracha.app.ui.description
import pt.ouvaiouracha.app.ui.label
import pt.ouvaiouracha.app.ui.message
import pt.ouvaiouracha.app.ui.theme.Ovr
import pt.ouvaiouracha.app.ui.title
import pt.ouvaiouracha.domain.model.GameLanguage
import pt.ouvaiouracha.domain.model.GameMode
import pt.ouvaiouracha.domain.model.Rules

@Composable
fun CreateScreen(vm: CreateViewModel, onBack: () -> Unit, onCreated: (String) -> Unit) {
    val s by vm.state.collectAsStateWithLifecycle()
    LaunchedEffect(s.createdSessionId) {
        s.createdSessionId?.let { vm.consumed(); onCreated(it) }
    }
    StageScreen(
        title = stringResource(R.string.create_title),
        onBack = onBack,
        bottom = {
            s.error?.let { ErrorBanner(stringResource(it.message())) }
            NeonButton(
                stringResource(R.string.create_button), vm::submit,
                Modifier.testTag("submit"),
                color = Ovr.Orange, textColor = Ovr.Ink, enabled = s.canSubmit, loading = s.loading,
            )
        },
    ) {
        Panel {
            SectionTitle(stringResource(R.string.create_language), stringResource(R.string.create_language_hint))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                GameLanguage.entries.forEach { l ->
                    Chip(stringResource(l.label()), l == s.language, Ovr.Yellow, Modifier.weight(1f)) { vm.setLanguage(l) }
                }
            }
        }
        Panel {
            SectionTitle(stringResource(R.string.create_modes), stringResource(R.string.create_modes_hint))
            GameMode.entries.forEach { m -> ModeRow(m, m in s.modes) { vm.toggleMode(m) } }
        }
        Panel {
            SectionTitle(stringResource(R.string.create_max_players))
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                RoundButton("−", stringResource(R.string.less), s.maxPlayers > Rules.ROOM_MIN_PLAYERS) { vm.changeMax(-1) }
                Text(s.maxPlayers.toString(), style = MaterialTheme.typography.displayLarge, color = Ovr.Yellow, modifier = Modifier.testTag("max"))
                RoundButton("+", stringResource(R.string.more), s.maxPlayers < Rules.MAX_PLAYERS) { vm.changeMax(1) }
            }
        }
        Panel {
            SectionTitle(stringResource(R.string.create_rounds), stringResource(R.string.create_rounds_hint))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Rules.ROUND_CHOICES.forEach { n ->
                    Chip(n.toString(), n == s.rounds, Ovr.Yellow, Modifier.weight(1f).testTag("rounds-$n")) { vm.setRounds(n) }
                }
            }
        }
        Panel {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f).padding(end = 12.dp)) { SectionTitle(stringResource(R.string.create_adult), stringResource(R.string.create_adult_hint)) }
                Switch(
                    checked = s.adultContent, onCheckedChange = vm::setAdult,
                    colors = SwitchDefaults.colors(checkedTrackColor = Ovr.Red, checkedThumbColor = Ovr.White),
                    modifier = Modifier.testTag("adult"),
                )
            }
        }
        ProfileEditor(s.name, vm::setName, s.avatar, vm::setAvatar)
    }
}

@Composable
internal fun Chip(text: String, selected: Boolean, color: Color, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val shape = RoundedCornerShape(14.dp)
    Box(
        modifier
            .clip(shape)
            .background(if (selected) color else Ovr.SurfaceHigh)
            .border(2.dp, if (selected) Color.White.copy(alpha = 0.35f) else Ovr.Outline, shape)
            .clickable(role = Role.RadioButton, onClick = onClick)
            .semantics { this.selected = selected }
            .padding(vertical = 14.dp, horizontal = 6.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(text, style = MaterialTheme.typography.titleMedium, color = if (selected) Ovr.Ink else Ovr.White, maxLines = 1)
    }
}

@Composable
private fun ModeRow(mode: GameMode, selected: Boolean, onClick: () -> Unit) {
    val playable = mode in Rules.PLAYABLE_MODES
    val shape = RoundedCornerShape(16.dp)
    val color = mode.color()
    Row(
        Modifier
            .fillMaxWidth()
            .clip(shape)
            .background(if (selected) color.copy(alpha = 0.22f) else Ovr.SurfaceHigh)
            .border(2.dp, if (selected) color else Ovr.Outline, shape)
            .clickable(enabled = playable, role = Role.Checkbox, onClick = onClick)
            .semantics { this.selected = selected }
            .testTag("mode-${mode.code}")
            .padding(14.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Box(
            Modifier.size(28.dp).clip(CircleShape).background(if (selected) color else Color.Transparent).border(2.5.dp, if (selected) color else Ovr.Muted, CircleShape),
            contentAlignment = Alignment.Center,
        ) { if (selected) Text("✓", style = MaterialTheme.typography.titleMedium, color = Ovr.Ink) }
        Column(Modifier.weight(1f)) {
            Text(stringResource(mode.title()), style = MaterialTheme.typography.headlineSmall, color = Ovr.White)
            Text(stringResource(mode.description()), style = MaterialTheme.typography.bodyMedium, color = Ovr.Muted)
        }
        if (!playable) {
            Text(
                stringResource(R.string.mode_soon),
                Modifier.clip(RoundedCornerShape(8.dp)).background(Ovr.Outline).padding(horizontal = 8.dp, vertical = 3.dp),
                style = MaterialTheme.typography.labelMedium, color = Ovr.White,
            )
        }
    }
}

@Composable
private fun RoundButton(symbol: String, description: String, enabled: Boolean, onClick: () -> Unit) {
    Box(
        Modifier
            .size(56.dp)
            .clip(CircleShape)
            .background(if (enabled) Ovr.Purple else Ovr.SurfaceHigh)
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick)
            .semantics { contentDescription = description },
        contentAlignment = Alignment.Center,
    ) { Text(symbol, style = MaterialTheme.typography.displayMedium, color = if (enabled) Ovr.White else Ovr.Muted) }
}
