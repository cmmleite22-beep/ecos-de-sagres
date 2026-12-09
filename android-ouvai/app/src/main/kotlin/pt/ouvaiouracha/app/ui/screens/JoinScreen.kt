package pt.ouvaiouracha.app.ui.screens

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.codescanner.GmsBarcodeScannerOptions
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning
import pt.ouvaiouracha.app.R
import pt.ouvaiouracha.app.ui.JoinViewModel
import pt.ouvaiouracha.app.ui.PinField
import pt.ouvaiouracha.app.ui.ProfileEditor
import pt.ouvaiouracha.app.ui.components.ErrorBanner
import pt.ouvaiouracha.app.ui.components.NeonButton
import pt.ouvaiouracha.app.ui.components.Panel
import pt.ouvaiouracha.app.ui.components.SectionTitle
import pt.ouvaiouracha.app.ui.components.StageScreen
import pt.ouvaiouracha.app.ui.message
import pt.ouvaiouracha.app.ui.theme.Ovr

@Composable
fun JoinScreen(vm: JoinViewModel, onBack: () -> Unit, onJoined: (String) -> Unit) {
    val s by vm.state.collectAsStateWithLifecycle()
    val context = LocalContext.current
    var scanError by remember { mutableStateOf<Int?>(null) }
    LaunchedEffect(s.joinedSessionId) {
        s.joinedSessionId?.let { vm.consumed(); onJoined(it) }
    }
    StageScreen(
        title = stringResource(R.string.join_title),
        onBack = onBack,
        bottom = {
            (s.error?.message() ?: scanError)?.let { ErrorBanner(stringResource(it)) }
            NeonButton(
                stringResource(R.string.join_button), vm::submit,
                Modifier.testTag("submit"),
                color = Ovr.Purple, enabled = s.canSubmit, loading = s.loading,
            )
        },
    ) {
        Panel {
            SectionTitle(stringResource(R.string.join_pin), stringResource(R.string.join_pin_hint))
            PinField(s.pin, { scanError = null; vm.setPin(it) })
            NeonButton(
                stringResource(R.string.join_scan),
                onClick = {
                    scanError = null
                    // leitor de códigos do Google Play Services: não precisa de permissão de câmara
                    val options = GmsBarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_QR_CODE).build()
                    GmsBarcodeScanning.getClient(context, options).startScan()
                        .addOnSuccessListener { code ->
                            if (!vm.onQrScanned(code.rawValue.orEmpty())) scanError = R.string.join_scan_failed
                        }
                        .addOnFailureListener { scanError = R.string.join_scan_unavailable }
                },
                color = Ovr.SurfaceHigh,
                height = 52.dp,
            )
        }
        ProfileEditor(s.name, vm::setName, s.avatar, vm::setAvatar)
    }
}
