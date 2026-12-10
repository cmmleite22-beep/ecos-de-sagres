package pt.ouvaiouracha.app.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.ui.Alignment
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import pt.ouvaiouracha.app.BuildConfig
import pt.ouvaiouracha.app.R
import pt.ouvaiouracha.app.ui.FreeGamesLine
import pt.ouvaiouracha.app.ui.ProfileEditor
import pt.ouvaiouracha.app.ui.SettingsViewModel
import pt.ouvaiouracha.app.ui.color
import pt.ouvaiouracha.app.ui.components.ErrorBanner
import pt.ouvaiouracha.app.ui.components.NeonButton
import pt.ouvaiouracha.app.ui.components.Panel
import pt.ouvaiouracha.app.ui.components.SectionTitle
import pt.ouvaiouracha.app.ui.components.StageScreen
import pt.ouvaiouracha.app.ui.description
import pt.ouvaiouracha.app.ui.message
import pt.ouvaiouracha.app.ui.theme.Ovr
import pt.ouvaiouracha.app.ui.text
import pt.ouvaiouracha.app.ui.title
import pt.ouvaiouracha.domain.model.GameMode

/** Idiomas da interface: "" segue o telemóvel. */
private val uiLanguages = listOf("" to R.string.lang_system, "pt" to R.string.lang_pt, "en" to R.string.lang_en, "es" to R.string.lang_es)

@Composable
fun SettingsScreen(vm: SettingsViewModel, currentLocale: String, onLocale: (String) -> Unit, onBack: () -> Unit) {
    val s by vm.state.collectAsStateWithLifecycle()
    StageScreen(
        title = stringResource(R.string.settings_title),
        onBack = onBack,
        bottom = {
            s.error?.let { ErrorBanner(stringResource(it.message())) }
            NeonButton(
                stringResource(if (s.saved) R.string.settings_saved else R.string.settings_save), vm::save,
                Modifier.testTag("save"),
                color = if (s.saved) Ovr.Green else Ovr.Purple, textColor = if (s.saved) Ovr.Ink else Ovr.White,
            )
        },
    ) {
        Panel {
            SectionTitle(stringResource(R.string.settings_language), stringResource(R.string.settings_language_hint))
            uiLanguages.chunked(2).forEach { row ->
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    row.forEach { (tag, label) ->
                        Chip(stringResource(label), tag == currentLocale, Ovr.Yellow, Modifier.weight(1f).testTag("locale-$tag")) { onLocale(tag) }
                    }
                }
            }
        }
        ProfileEditor(s.name, vm::setName, s.avatar, vm::setAvatar)
        Panel {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f).padding(end = 12.dp)) { SectionTitle(stringResource(R.string.settings_sound), stringResource(R.string.settings_sound_hint)) }
                Switch(
                    checked = s.soundOn, onCheckedChange = vm::setSound,
                    colors = SwitchDefaults.colors(checkedTrackColor = Ovr.Green, checkedThumbColor = Ovr.White),
                    modifier = Modifier.testTag("sound"),
                )
            }
        }
        s.access?.let { a ->
            Panel {
                SectionTitle(stringResource(R.string.settings_access))
                if (a.paid) {
                    Text(
                        stringResource(if (s.restored) R.string.settings_restored else R.string.settings_access_paid),
                        Modifier.testTag("access-paid"), style = MaterialTheme.typography.bodyLarge, color = Ovr.Green,
                    )
                } else {
                    FreeGamesLine(a)
                    s.restoreMessage?.let { Text(stringResource(it.text()), Modifier.testTag("restore-message"), style = MaterialTheme.typography.bodyMedium, color = Ovr.Orange) }
                    NeonButton(
                        stringResource(R.string.unlock_restore), vm::restore, Modifier.testTag("restore"),
                        color = Ovr.Purple, textColor = Ovr.White, loading = s.restoring,
                    )
                }
            }
        }
        Text(stringResource(R.string.settings_version, BuildConfig.VERSION_NAME), style = MaterialTheme.typography.labelMedium, color = Ovr.Muted)
    }
}

@Composable
fun RulesScreen(onBack: () -> Unit) {
    StageScreen(title = stringResource(R.string.rules_title), onBack = onBack) {
        Text(stringResource(R.string.rules_intro), style = MaterialTheme.typography.titleLarge, color = Ovr.White)
        Panel {
            SectionTitle(stringResource(R.string.rules_how_title))
            Text(stringResource(R.string.rules_how), style = MaterialTheme.typography.bodyLarge, color = Ovr.White)
        }
        Panel {
            Text(stringResource(R.string.rules_vai_title), style = MaterialTheme.typography.headlineMedium, color = Ovr.Yellow)
            Text(stringResource(R.string.rules_vai), style = MaterialTheme.typography.bodyLarge, color = Ovr.White)
        }
        Panel {
            SectionTitle(stringResource(R.string.rules_points_title))
            // os mesmos valores que o servidor usa (functions-ouvai/src/config.ts)
            PointsRow(R.string.rules_points_correct, "+100", Ovr.Green)
            PointsRow(R.string.rules_points_wrong, "0", Ovr.Muted)
            PointsRow(R.string.rules_points_vai_correct, "+200", Ovr.Green)
            PointsRow(R.string.rules_points_vai_wrong, "−100", Ovr.Red)
            PointsRow(R.string.rules_points_challenge, "+100", Ovr.Green)
            PointsRow(R.string.rules_points_vote, "+50", Ovr.Green)
            PointsRow(R.string.rules_points_speed, "+25", Ovr.Yellow)
        }
        Panel {
            SectionTitle(stringResource(R.string.rules_modes_title))
            GameMode.entries.forEach { m ->
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(stringResource(m.title()), style = MaterialTheme.typography.headlineSmall, color = m.color())
                    Text(stringResource(m.description()), style = MaterialTheme.typography.bodyMedium, color = Ovr.White)
                }
            }
        }
    }
}

@Composable
private fun PointsRow(label: Int, value: String, color: Color) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(stringResource(label), style = MaterialTheme.typography.bodyLarge, color = Ovr.White)
        Text(value, style = MaterialTheme.typography.headlineSmall, color = color)
    }
}
