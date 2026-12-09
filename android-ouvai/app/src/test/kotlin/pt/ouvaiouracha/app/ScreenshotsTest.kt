package pt.ouvaiouracha.app

import android.graphics.Bitmap
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import pt.ouvaiouracha.app.ui.theme.OuVaiTheme
import pt.ouvaiouracha.domain.model.Avatar
import pt.ouvaiouracha.domain.model.GameLanguage
import pt.ouvaiouracha.domain.model.GameMode
import pt.ouvaiouracha.domain.model.Profile
import pt.ouvaiouracha.domain.model.RoomOptions
import java.io.File

/** Guarda capturas de ecrã reais dos ecrãs da app (desenhadas pelo Android, sem telemóvel), para rever o aspeto. */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "pt-rPT-w411dp-h891dp-xhdpi")
class ScreenshotsTest {
    @get:Rule val compose = createComposeRule()
    private val server = TestServer()
    private val prefs = TestPrefs()
    private val dir = File(System.getProperty("ouvai.screenshots") ?: "build/outputs/ouvai-capturas").apply { mkdirs() }

    @Before fun setUp() {
        ApplicationProvider.getApplicationContext<OuVaiApp>().container = testPhone(server, "eu", prefs)
    }

    private fun launch() = compose.setContent { OuVaiTheme { OuVaiNavHost(currentLocale = "", onLocale = {}) } }

    private fun shot(name: String) {
        compose.waitForIdle()
        File(dir, "$name.png").outputStream().use {
            compose.onRoot().captureToImage().asAndroidBitmap().compress(Bitmap.CompressFormat.PNG, 100, it)
        }
    }

    @Test fun inicio() { launch(); shot("1-inicio") }

    @Test fun criar() {
        launch()
        compose.onNodeWithText("Criar jogo").performClick()
        shot("2-criar-jogo")
        compose.onNodeWithTag("name").performScrollTo().performTextInput("Carla")
        shot("3-criar-jogador")
    }

    @Test fun entrar() {
        launch()
        compose.onNodeWithText("Entrar num jogo").performClick()
        compose.onNodeWithTag("pin").performTextInput("4827")
        shot("4-entrar")
    }

    @Test fun salaDeEspera() {
        val room = server.create("anfitria", RoomOptions(GameLanguage.PT_PT, setOf(GameMode.QUIZ), 8, false), Profile("Rita", Avatar.GATA))
        listOf("Zé" to Avatar.DINO, "Mariana" to Avatar.POLVO, "Tó" to Avatar.PIZZA, "Inês" to Avatar.ASTRO)
            .forEachIndexed { i, (n, a) -> server.join("p$i", room.pin, Profile(n, a)) }
        launch()
        compose.onNodeWithText("Entrar num jogo").performClick()
        compose.onNodeWithTag("pin").performTextInput(room.pin)
        compose.onNodeWithTag("name").performScrollTo().performTextInput("Carla")
        compose.onNodeWithTag("submit").performClick()
        compose.waitUntil(5_000) { compose.onAllNodesWithTag("lobby-pin").fetchSemanticsNodes().isNotEmpty() }
        shot("5-sala-de-espera")
    }

    @Test fun salaDoAnfitriao() {
        val tv = TestTv(server)
        ApplicationProvider.getApplicationContext<OuVaiApp>().container = testPhone(server, "eu", prefs, tv = tv)
        launch()
        compose.onNodeWithText("Criar jogo").performClick()
        compose.onNodeWithTag("name").performScrollTo().performTextInput("Carla")
        compose.onNodeWithTag("submit").performClick()
        compose.waitUntil(5_000) { compose.onAllNodesWithTag("tv-connect").fetchSemanticsNodes().isNotEmpty() }
        val pin = server.rooms.value.values.single().session.pin
        listOf("Zé" to Avatar.DINO, "Mariana" to Avatar.POLVO).forEachIndexed { i, (n, a) -> server.join("p$i", pin, Profile(n, a)) }
        shot("8-sala-anfitriao-sem-tv")
        compose.onNodeWithTag("tv-connect").performClick()
        shot("9-escolher-tv")
        compose.onNodeWithTag("tv-device-tv-sala").performClick()
        compose.waitUntil(5_000) { tv.showing != null }
        shot("10-sala-na-tv")
    }

    @Test fun regras() {
        launch()
        compose.onNodeWithText("Regras").performClick()
        shot("6-regras")
    }

    @Test fun definicoes() {
        launch()
        compose.onNodeWithText("Definições").performClick()
        shot("7-definicoes")
    }
}
