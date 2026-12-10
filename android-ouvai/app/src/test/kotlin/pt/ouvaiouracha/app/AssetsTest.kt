package pt.ouvaiouracha.app

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.airbnb.lottie.LottieCompositionFactory
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import pt.ouvaiouracha.app.sound.res
import pt.ouvaiouracha.domain.model.Sfx

/** As animações Lottie e os sons que vão dentro da app abrem sem erros (com o leitor verdadeiro do Lottie). */
@RunWith(AndroidJUnit4::class)
class AssetsTest {
    private val context = ApplicationProvider.getApplicationContext<Context>()

    @Test fun animacoesLottie_abremComOLeitorDaApp() {
        for (res in listOf(R.raw.anim_correct, R.raw.anim_wrong, R.raw.anim_vai, R.raw.anim_racha, R.raw.anim_win)) {
            val name = context.resources.getResourceEntryName(res)
            val result = LottieCompositionFactory.fromRawResSync(context, res)
            assertNull("$name: ${result.exception}", result.exception)
            assertNotNull(name, result.value)
            val c = result.value!!
            assertTrue("$name dura entre 0,5 e 3 s", c.duration in 500f..3000f)
            assertEquals("$name: 60 fotogramas por segundo", 60f, c.frameRate, 0.01f)
            assertTrue("$name tem camadas", c.layers.isNotEmpty())
        }
    }

    @Test fun sons_saoWavCurtos() {
        for (sfx in Sfx.entries) {
            val bytes = context.resources.openRawResource(sfx.res()).use { it.readBytes() }
            assertEquals("$sfx é WAV", "RIFF", String(bytes, 0, 4))
            assertEquals("$sfx é WAV", "WAVE", String(bytes, 8, 4))
            val seconds = (bytes.size - 44) / (22_050.0 * 2)
            assertTrue("$sfx dura menos de 1,5 s ($seconds)", seconds < 1.5)
        }
    }
}
