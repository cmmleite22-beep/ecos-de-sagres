package pt.ouvaiouracha.app.ui.components

import androidx.annotation.DrawableRes
import androidx.annotation.RawRes
import androidx.compose.ui.platform.testTag
import com.airbnb.lottie.compose.LottieAnimation
import com.airbnb.lottie.compose.LottieCompositionSpec
import com.airbnb.lottie.compose.animateLottieCompositionAsState
import com.airbnb.lottie.compose.rememberLottieComposition
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import pt.ouvaiouracha.app.R
import pt.ouvaiouracha.app.ui.theme.Ovr
import pt.ouvaiouracha.domain.model.Avatar

/** Fundo de palco: escuro, com dois focos de luz néon. */
@Composable
fun StageBackground(modifier: Modifier = Modifier, content: @Composable BoxScope.() -> Unit) {
    Box(
        modifier
            .fillMaxSize()
            .background(Ovr.Bg)
            .drawBehind {
                drawRect(
                    Brush.radialGradient(
                        listOf(Ovr.Purple.copy(alpha = 0.38f), Color.Transparent),
                        center = Offset(size.width * 0.1f, size.height * 0.05f), radius = size.width * 0.9f,
                    ),
                )
                drawRect(
                    Brush.radialGradient(
                        listOf(Ovr.Orange.copy(alpha = 0.22f), Color.Transparent),
                        center = Offset(size.width * 1.0f, size.height * 0.95f), radius = size.width * 0.9f,
                    ),
                )
            },
        content = content,
    )
}

/** Estrutura comum dos ecrãs: título, botão de voltar e conteúdo com deslocamento. */
@Composable
fun StageScreen(
    title: String,
    onBack: (() -> Unit)?,
    bottom: (@Composable ColumnScope.() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    StageBackground {
        Column(Modifier.fillMaxSize().safeDrawingPadding().padding(horizontal = 20.dp)) {
            Row(Modifier.fillMaxWidth().padding(top = 12.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                if (onBack != null) {
                    val back = stringResource(R.string.back)
                    Box(
                        Modifier
                            .size(44.dp)
                            .clip(CircleShape)
                            .background(Ovr.SurfaceHigh)
                            .clickable(role = Role.Button, onClick = onBack)
                            .semantics { contentDescription = back },
                        contentAlignment = Alignment.Center,
                    ) {
                        // seta desenhada (o tipo de letra dos títulos não tem este símbolo)
                        Canvas(Modifier.size(16.dp)) {
                            val w = 3.dp.toPx()
                            drawLine(Ovr.White, Offset(size.width * 0.7f, 0f), Offset(size.width * 0.2f, size.height / 2), w, StrokeCap.Round)
                            drawLine(Ovr.White, Offset(size.width * 0.2f, size.height / 2), Offset(size.width * 0.7f, size.height), w, StrokeCap.Round)
                        }
                    }
                    Spacer(Modifier.width(12.dp))
                }
                Text(title, style = MaterialTheme.typography.headlineMedium, color = Ovr.Yellow)
            }
            Column(
                Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp),
                content = content,
            )
            if (bottom != null) Column(Modifier.padding(vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(10.dp), content = bottom)
        }
    }
}

/** Botão de jogo: bloco colorido com «espessura» por baixo, que afunda ao carregar. */
@Composable
fun NeonButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    color: Color = Ovr.Purple,
    textColor: Color = Ovr.White,
    enabled: Boolean = true,
    loading: Boolean = false,
    height: Dp = 60.dp,
) {
    val source = remember { MutableInteractionSource() }
    val pressed by source.collectIsPressedAsState()
    val active = enabled && !loading
    val lift by animateDpAsState(if (pressed || !active) 0.dp else 6.dp, label = "lift")
    val face = if (active) color else Ovr.SurfaceHigh
    val shape = RoundedCornerShape(18.dp)
    // o toque e a acessibilidade ficam no bloco inteiro; as duas faces são só desenho
    Box(
        modifier
            .fillMaxWidth()
            .height(height + 6.dp)
            .clip(shape)
            .clickable(interactionSource = source, indication = null, enabled = active, role = Role.Button, onClick = onClick),
    ) {
        Box(Modifier.fillMaxWidth().height(height).offset(y = 6.dp).clip(shape).background(face.darken()))
        Box(
            Modifier
                .fillMaxWidth()
                .height(height)
                .offset(y = 6.dp - lift)
                .clip(shape)
                .background(face)
                .border(2.dp, Color.White.copy(alpha = if (active) 0.25f else 0.06f), shape),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                if (loading) "…" else text,
                style = MaterialTheme.typography.labelLarge,
                color = if (active) textColor else Ovr.Muted,
                textAlign = TextAlign.Center,
                modifier = Modifier.padding(horizontal = 12.dp),
            )
        }
    }
}

private fun Color.darken(f: Float = 0.62f) = Color(red * f, green * f, blue * f, alpha)

/** Cartão de secção. */
@Composable
fun Panel(modifier: Modifier = Modifier, padding: PaddingValues = PaddingValues(16.dp), content: @Composable ColumnScope.() -> Unit) {
    val shape = RoundedCornerShape(22.dp)
    Column(
        modifier.fillMaxWidth().clip(shape).background(Ovr.Surface.copy(alpha = 0.92f)).border(1.5.dp, Ovr.Outline, shape).padding(padding),
        verticalArrangement = Arrangement.spacedBy(10.dp),
        content = content,
    )
}

@Composable
fun SectionTitle(text: String, hint: String? = null) {
    Column {
        Text(text, style = MaterialTheme.typography.titleLarge, color = Ovr.White)
        if (hint != null) Text(hint, style = MaterialTheme.typography.bodyMedium, color = Ovr.Muted)
    }
}

@Composable
fun ErrorBanner(text: String, modifier: Modifier = Modifier) {
    val shape = RoundedCornerShape(14.dp)
    Text(
        text,
        modifier.fillMaxWidth().clip(shape).background(Ovr.Red.copy(alpha = 0.18f)).border(1.5.dp, Ovr.Red, shape).padding(12.dp),
        style = MaterialTheme.typography.bodyMedium,
        color = Ovr.White,
    )
}

@DrawableRes
fun Avatar.drawable(): Int = when (this) {
    Avatar.RAIO -> R.drawable.ovr_avatar_raio
    Avatar.COMETA -> R.drawable.ovr_avatar_cometa
    Avatar.POLVO -> R.drawable.ovr_avatar_polvo
    Avatar.CACTO -> R.drawable.ovr_avatar_cacto
    Avatar.ROBO -> R.drawable.ovr_avatar_robo
    Avatar.GATA -> R.drawable.ovr_avatar_gata
    Avatar.COROA -> R.drawable.ovr_avatar_coroa
    Avatar.FANTASMA -> R.drawable.ovr_avatar_fantasma
    Avatar.DINO -> R.drawable.ovr_avatar_dino
    Avatar.ASTRO -> R.drawable.ovr_avatar_astro
    Avatar.PIZZA -> R.drawable.ovr_avatar_pizza
    Avatar.DISCO -> R.drawable.ovr_avatar_disco
}

/** Cor do aro de cada avatar, para se distinguirem ao longe. */
fun Avatar.ring(): Color = when (ordinal % 5) {
    0 -> Ovr.Purple
    1 -> Ovr.Orange
    2 -> Ovr.Green
    3 -> Ovr.Red
    else -> Ovr.Yellow
}

@Composable
fun AvatarBadge(avatar: Avatar, size: Dp, modifier: Modifier = Modifier, selected: Boolean = false, dimmed: Boolean = false) {
    val ring = if (selected) Ovr.Yellow else avatar.ring()
    Box(
        modifier
            .size(size)
            .clip(CircleShape)
            .background(Ovr.SurfaceHigh)
            .border(if (selected) 4.dp else 2.5.dp, ring.copy(alpha = if (dimmed) 0.35f else 1f), CircleShape),
        contentAlignment = Alignment.Center,
    ) {
        Image(
            painterResource(avatar.drawable()),
            contentDescription = null,
            modifier = Modifier.size(size * 0.74f),
            alpha = if (dimmed) 0.4f else 1f,
        )
    }
}

/** Grelha de 12 avatares (4 por linha). */
@Composable
fun AvatarPicker(selected: Avatar, onSelect: (Avatar) -> Unit, modifier: Modifier = Modifier) {
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Avatar.entries.chunked(4).forEach { row ->
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                row.forEach { a ->
                    val desc = stringResource(R.string.avatar_desc, a.id)
                    AvatarBadge(
                        a, 68.dp,
                        Modifier
                            .clip(CircleShape)
                            .clickable(role = Role.RadioButton) { onSelect(a) }
                            .semantics { contentDescription = desc; this.selected = a == selected },
                        selected = a == selected,
                    )
                }
            }
        }
    }
}

/**
 * Animação Lottie que toca uma vez (acerto, erro, VAI, RACHA, vitória). As animações são nossas, desenhadas em
 * código por android-ouvai/animacoes/gerar_lottie.py, e ficam em res/raw.
 */
@Composable
fun LottieBurst(@RawRes res: Int, tag: String, modifier: Modifier = Modifier, size: Dp = 112.dp) {
    val composition by rememberLottieComposition(LottieCompositionSpec.RawRes(res))
    val progress by animateLottieCompositionAsState(composition, iterations = 1)
    LottieAnimation(composition, { progress }, modifier.size(size).testTag(tag))
}
