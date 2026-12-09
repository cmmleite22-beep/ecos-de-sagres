package pt.ouvaiouracha.app.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import pt.ouvaiouracha.app.R
import pt.ouvaiouracha.app.ui.components.NeonButton
import pt.ouvaiouracha.app.ui.theme.Ovr
import pt.ouvaiouracha.domain.model.HostAccess

fun UnlockMessage.text(): Int = when (this) {
    UnlockMessage.PENDING -> R.string.unlock_pending
    UnlockMessage.CANCELLED -> R.string.unlock_cancelled
    UnlockMessage.UNAVAILABLE -> R.string.unlock_unavailable
    UnlockMessage.NOTHING_TO_RESTORE -> R.string.unlock_nothing_to_restore
    UnlockMessage.LIMIT -> R.string.unlock_limit
    UnlockMessage.FAILED -> R.string.unlock_failed
}

/** «Restam N jogos grátis» por cima do botão Começar (só o anfitrião vê, e só enquanto não comprou). */
@Composable
fun FreeGamesLine(access: HostAccess) {
    val text = if (access.freeLeft > 0) pluralStringResource(R.plurals.unlock_free_left, access.freeLeft, access.freeLeft)
    else stringResource(R.string.unlock_free_none)
    Text(
        text,
        Modifier.fillMaxWidth().testTag("free-games"),
        style = MaterialTheme.typography.labelLarge,
        color = if (access.freeLeft > 0) Ovr.Muted else Ovr.Yellow,
        textAlign = TextAlign.Center,
    )
}

/**
 * Acabaram os jogos grátis: compra única «Anfitrião» na Google Play, ou restaurar uma compra feita noutro telemóvel.
 * Os convidados nunca veem isto.
 */
@Composable
fun UnlockDialog(u: UnlockUi, onBuy: () -> Unit, onRestore: () -> Unit, onDismiss: () -> Unit) {
    AlertDialog(
        onDismissRequest = { if (!u.working) onDismiss() },
        containerColor = Ovr.Surface,
        modifier = Modifier.testTag("unlock-dialog"),
        title = { Text(stringResource(R.string.unlock_title), style = MaterialTheme.typography.headlineSmall, color = Ovr.Yellow) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(stringResource(R.string.unlock_text), style = MaterialTheme.typography.bodyLarge, color = Ovr.White)
                Text(stringResource(R.string.unlock_guests_free), style = MaterialTheme.typography.bodyMedium, color = Ovr.Muted)
                u.message?.let { Text(stringResource(it.text()), Modifier.testTag("unlock-message"), style = MaterialTheme.typography.bodyMedium, color = Ovr.Orange) }
                NeonButton(
                    if (u.price != null) stringResource(R.string.unlock_buy_price, u.price) else stringResource(R.string.unlock_buy),
                    onBuy, Modifier.testTag("unlock-buy"),
                    color = Ovr.Orange, textColor = Ovr.Ink, loading = u.working,
                )
            }
        },
        confirmButton = {
            TextButton(onRestore, Modifier.testTag("unlock-restore"), enabled = !u.working) {
                Text(stringResource(R.string.unlock_restore), color = Ovr.White)
            }
        },
        dismissButton = {
            TextButton(onDismiss, Modifier.testTag("unlock-later"), enabled = !u.working) {
                Text(stringResource(R.string.unlock_later), color = Ovr.Muted)
            }
        },
    )
}
