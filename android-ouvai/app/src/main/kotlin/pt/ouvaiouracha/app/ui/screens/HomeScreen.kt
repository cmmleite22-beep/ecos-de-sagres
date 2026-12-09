package pt.ouvaiouracha.app.ui.screens

import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import pt.ouvaiouracha.app.R
import pt.ouvaiouracha.app.ui.HomeViewModel
import pt.ouvaiouracha.app.ui.components.ErrorBanner
import pt.ouvaiouracha.app.ui.components.NeonButton
import pt.ouvaiouracha.app.ui.components.StageBackground
import pt.ouvaiouracha.app.ui.theme.Ovr

@Composable
fun HomeScreen(
    vm: HomeViewModel,
    onCreate: () -> Unit,
    onJoin: () -> Unit,
    onSettings: () -> Unit,
    onRules: () -> Unit,
    onResume: (String) -> Unit,
) {
    val last by vm.lastSessionId.collectAsStateWithLifecycle()
    StageBackground {
        Column(
            Modifier.fillMaxSize().safeDrawingPadding().verticalScroll(rememberScrollState()).padding(horizontal = 24.dp, vertical = 16.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Spacer(Modifier.height(56.dp))
            Image(
                painterResource(R.drawable.ovr_logo),
                contentDescription = stringResource(R.string.app_name),
                modifier = Modifier.fillMaxWidth(),
            )
            Text(
                stringResource(R.string.slogan),
                style = MaterialTheme.typography.titleLarge,
                color = Ovr.White,
                textAlign = TextAlign.Center,
            )
            Spacer(Modifier.height(36.dp))
            if (!vm.isConfigured) ErrorBanner(stringResource(R.string.home_not_configured))
            last?.let { id ->
                NeonButton(stringResource(R.string.home_resume), { onResume(id) }, color = Ovr.Green, textColor = Ovr.Ink)
            }
            NeonButton(stringResource(R.string.home_create), onCreate, color = Ovr.Orange, textColor = Ovr.Ink, height = 68.dp)
            NeonButton(stringResource(R.string.home_join), onJoin, color = Ovr.Purple, height = 68.dp)
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                NeonButton(stringResource(R.string.home_rules), onRules, Modifier.weight(1f), color = Ovr.SurfaceHigh, height = 52.dp)
                NeonButton(stringResource(R.string.home_settings), onSettings, Modifier.weight(1f), color = Ovr.SurfaceHigh, height = 52.dp)
            }
        }
    }
}
