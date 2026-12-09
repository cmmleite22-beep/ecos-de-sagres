package pt.ouvaiouracha.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import pt.ouvaiouracha.app.R

/** Paleta do Ou Vai, Ou Racha. */
object Ovr {
    val Bg = Color(0xFF11101C)
    val Surface = Color(0xFF1B1930)
    val SurfaceHigh = Color(0xFF262343)
    val Outline = Color(0xFF3A3660)
    val Purple = Color(0xFF7B45FF)
    val Orange = Color(0xFFFF7138)
    val Yellow = Color(0xFFFFD447)
    val Green = Color(0xFF28C88A)
    val Red = Color(0xFFF04E62)
    val White = Color(0xFFFFFFFF)
    val Muted = Color(0xFFB9B4D6)
    val Ink = Color(0xFF11101C)
}

private val scheme = darkColorScheme(
    primary = Ovr.Purple, onPrimary = Ovr.White,
    secondary = Ovr.Orange, onSecondary = Ovr.Ink,
    tertiary = Ovr.Yellow, onTertiary = Ovr.Ink,
    background = Ovr.Bg, onBackground = Ovr.White,
    surface = Ovr.Surface, onSurface = Ovr.White,
    surfaceVariant = Ovr.SurfaceHigh, onSurfaceVariant = Ovr.Muted,
    outline = Ovr.Outline,
    error = Ovr.Red, onError = Ovr.White,
)

/** Bungee para títulos (ar de concurso de televisão), Nunito para texto. Ambas com licença OFL. */
val Display = FontFamily(Font(R.font.bungee))

@OptIn(ExperimentalTextApi::class)
private fun nunito(weight: Int) =
    Font(R.font.nunito, FontWeight(weight), variationSettings = FontVariation.Settings(FontVariation.weight(weight)))

val Body = FontFamily(nunito(500), nunito(700), nunito(900))

private val type = Typography(
    displayLarge = TextStyle(fontFamily = Display, fontSize = 44.sp, lineHeight = 48.sp),
    displayMedium = TextStyle(fontFamily = Display, fontSize = 34.sp, lineHeight = 38.sp),
    headlineMedium = TextStyle(fontFamily = Display, fontSize = 26.sp, lineHeight = 30.sp),
    headlineSmall = TextStyle(fontFamily = Display, fontSize = 20.sp, lineHeight = 24.sp),
    titleLarge = TextStyle(fontFamily = Body, fontWeight = FontWeight(900), fontSize = 20.sp, lineHeight = 26.sp),
    titleMedium = TextStyle(fontFamily = Body, fontWeight = FontWeight(900), fontSize = 17.sp, lineHeight = 22.sp),
    bodyLarge = TextStyle(fontFamily = Body, fontWeight = FontWeight(500), fontSize = 17.sp, lineHeight = 24.sp),
    bodyMedium = TextStyle(fontFamily = Body, fontWeight = FontWeight(500), fontSize = 15.sp, lineHeight = 21.sp),
    labelLarge = TextStyle(fontFamily = Display, fontSize = 18.sp, lineHeight = 22.sp),
    labelMedium = TextStyle(fontFamily = Body, fontWeight = FontWeight(700), fontSize = 13.sp, lineHeight = 16.sp),
)

@Composable
fun OuVaiTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = scheme, typography = type, content = content)
}
