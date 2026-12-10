package pt.ouvaiouracha.app.ui

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import pt.ouvaiouracha.app.AppContainer
import pt.ouvaiouracha.app.OuVaiApp
import pt.ouvaiouracha.app.R
import pt.ouvaiouracha.app.ui.components.AvatarPicker
import pt.ouvaiouracha.app.ui.components.Panel
import pt.ouvaiouracha.app.ui.components.SectionTitle
import pt.ouvaiouracha.app.ui.theme.Ovr
import pt.ouvaiouracha.domain.model.Avatar
import pt.ouvaiouracha.domain.model.ErrorReason
import pt.ouvaiouracha.domain.model.GameLanguage
import pt.ouvaiouracha.domain.model.GameMode
import pt.ouvaiouracha.domain.model.Round
import pt.ouvaiouracha.domain.model.Rules

/** Cria um ViewModel com acesso ao contentor da aplicação. */
@Composable
inline fun <reified VM : ViewModel> appViewModel(key: String? = null, crossinline create: (AppContainer) -> VM): VM {
    val container = (LocalContext.current.applicationContext as OuVaiApp).container
    return viewModel(key = key, factory = viewModelFactory { initializer { create(container) } })
}

@StringRes
fun ErrorReason.message(): Int = when (this) {
    ErrorReason.INVALID_NAME -> R.string.error_invalid_name
    ErrorReason.INVALID_PIN -> R.string.error_invalid_pin
    ErrorReason.PIN_NOT_FOUND -> R.string.error_pin_not_found
    ErrorReason.ROOM_FULL -> R.string.error_room_full
    ErrorReason.GAME_STARTED -> R.string.error_game_started
    ErrorReason.KICKED -> R.string.error_kicked
    ErrorReason.INVALID_PLAYER -> R.string.error_invalid_player
    ErrorReason.NAME_TAKEN -> R.string.error_name_taken
    ErrorReason.TOO_MANY_ATTEMPTS -> R.string.error_too_many_attempts
    ErrorReason.INVALID_MODES -> R.string.error_invalid_modes
    ErrorReason.INVALID_ROUNDS -> R.string.error_invalid_rounds
    ErrorReason.NOT_MEMBER -> R.string.error_not_member
    ErrorReason.NETWORK -> R.string.error_network
    ErrorReason.NOT_CONFIGURED -> R.string.error_not_configured
    ErrorReason.TOO_LATE -> R.string.error_too_late
    ErrorReason.ALREADY_ANSWERED -> R.string.error_already_answered
    ErrorReason.NOT_YOUR_TURN -> R.string.error_not_your_turn
    ErrorReason.BAD_STATE -> R.string.error_bad_state
    ErrorReason.NOT_HOST -> R.string.error_not_host
    ErrorReason.NOT_ENOUGH_PLAYERS -> R.string.error_not_enough_players
    ErrorReason.MODES_NOT_READY -> R.string.error_modes_not_ready
    ErrorReason.NEEDS_UNLOCK -> R.string.error_needs_unlock
    ErrorReason.PURCHASE_LIMIT -> R.string.error_purchase_limit
    ErrorReason.INVALID_PURCHASE -> R.string.error_invalid_purchase
    else -> R.string.error_unknown
}

/** Nome do tema de uma pergunta (os códigos são os do servidor). */
@StringRes
fun categoryLabel(code: String): Int? = when (code) {
    "geo" -> R.string.cat_geo
    "science" -> R.string.cat_science
    "history" -> R.string.cat_history
    "culture" -> R.string.cat_culture
    "sport" -> R.string.cat_sport
    "food" -> R.string.cat_food
    "tech" -> R.string.cat_tech
    "nature" -> R.string.cat_nature
    "music" -> R.string.cat_music
    "film" -> R.string.cat_film
    "curio" -> R.string.cat_curio
    "humor" -> R.string.cat_humor
    "sing" -> R.string.cat_sing
    "mime" -> R.string.cat_mime
    "dance" -> R.string.cat_dance
    "act" -> R.string.cat_act
    "accent" -> R.string.cat_accent
    "story" -> R.string.cat_story
    "improv" -> R.string.cat_improv
    "tv" -> R.string.cat_tv
    "confess" -> R.string.cat_confess
    "bluff" -> R.string.mode_bluff
    "who" -> R.string.mode_who
    else -> null
}

@StringRes
fun GameMode.title(): Int = when (this) {
    GameMode.QUIZ -> R.string.mode_quiz
    GameMode.CHALLENGES -> R.string.mode_challenges
    GameMode.BLUFF -> R.string.mode_bluff
    GameMode.WHO -> R.string.mode_who
}

@StringRes
fun GameMode.description(): Int = when (this) {
    GameMode.QUIZ -> R.string.mode_quiz_desc
    GameMode.CHALLENGES -> R.string.mode_challenges_desc
    GameMode.BLUFF -> R.string.mode_bluff_desc
    GameMode.WHO -> R.string.mode_who_desc
}

fun GameMode.color() = when (this) {
    GameMode.QUIZ -> Ovr.Purple
    GameMode.CHALLENGES -> Ovr.Orange
    GameMode.BLUFF -> Ovr.Red
    GameMode.WHO -> Ovr.Green
}

@StringRes
fun GameLanguage.label(): Int = when (this) {
    GameLanguage.PT_PT -> R.string.lang_pt
    GameLanguage.EN -> R.string.lang_en
    GameLanguage.ES -> R.string.lang_es
}

/** Nome e avatar do jogador, usado ao criar, ao entrar e nas definições. */
@Composable
fun ProfileEditor(name: String, onName: (String) -> Unit, avatar: Avatar, onAvatar: (Avatar) -> Unit) {
    Panel {
        SectionTitle(stringResource(R.string.profile_title))
        OutlinedTextField(
            value = name,
            onValueChange = { v -> if (v.codePointCount(0, v.length) <= Rules.NAME_MAX) onName(v) },
            label = { Text(stringResource(R.string.profile_name)) },
            singleLine = true,
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words, imeAction = ImeAction.Done),
            textStyle = MaterialTheme.typography.titleLarge,
            colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = Ovr.Yellow, focusedLabelColor = Ovr.Yellow, cursorColor = Ovr.Yellow),
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth().testTag("name"),
        )
        Text(stringResource(R.string.profile_avatar), style = MaterialTheme.typography.labelMedium, color = Ovr.Muted)
        AvatarPicker(avatar, onAvatar)
    }
}

/** Campo do PIN: seis caixas grandes, só algarismos. */
@Composable
fun PinField(pin: String, onPin: (String) -> Unit, modifier: Modifier = Modifier) {
    BasicTextField(
        value = pin,
        onValueChange = { v -> onPin(v.filter { it.isDigit() }.take(Rules.PIN_LENGTH)) },
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword, imeAction = ImeAction.Done),
        singleLine = true,
        modifier = modifier.fillMaxWidth().testTag("pin"),
        decorationBox = {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally)) {
                repeat(Rules.PIN_LENGTH) { i ->
                    val shape = RoundedCornerShape(14.dp)
                    val active = i == pin.length
                    Box(
                        Modifier
                            .width(46.dp)
                            .height(60.dp)
                            .clip(shape)
                            .background(Ovr.SurfaceHigh)
                            .border(2.5.dp, if (active) Ovr.Yellow else if (i < pin.length) Ovr.Purple else Ovr.Outline, shape),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(pin.getOrNull(i)?.toString() ?: "", style = MaterialTheme.typography.displayMedium, color = Ovr.White)
                    }
                }
            }
        },
    )
}

/** Nome do tema da ronda: a tradução da app, ou o nome que o servidor mandou (temas novos da consola). */
@Composable
fun categoryText(round: Round): String = categoryLabel(round.category)?.let { stringResource(it) } ?: round.categoryName

/** «+200», «−100», «0». */
fun signedPoints(n: Int): String = when {
    n > 0 -> "+$n"
    n < 0 -> "\u2212${-n}"
    else -> "0"
}
