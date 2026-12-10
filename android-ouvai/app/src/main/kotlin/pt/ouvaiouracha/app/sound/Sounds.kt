package pt.ouvaiouracha.app.sound

import android.content.Context
import android.media.AudioAttributes
import android.media.SoundPool
import androidx.annotation.RawRes
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import pt.ouvaiouracha.app.R
import pt.ouvaiouracha.domain.model.Sfx
import pt.ouvaiouracha.domain.repo.PreferencesRepository

/** Toca os efeitos de som. Os testes usam uma versão que só regista o que tocou. */
interface SoundPlayer {
    fun play(sfx: Sfx)

    object Silent : SoundPlayer {
        override fun play(sfx: Sfx) = Unit
    }
}

/** Ficheiro de cada som (gerados por android-ouvai/sons/gerar_sons.py, sintetizados, sem gravações de terceiros). */
@RawRes
fun Sfx.res(): Int = when (this) {
    Sfx.TURN -> R.raw.sfx_turn
    Sfx.TAP -> R.raw.sfx_tap
    Sfx.CORRECT -> R.raw.sfx_correct
    Sfx.WRONG -> R.raw.sfx_wrong
    Sfx.VAI -> R.raw.sfx_vai
    Sfx.RACHA -> R.raw.sfx_racha
    Sfx.WIN -> R.raw.sfx_win
}

/**
 * Sons pelo SoundPool (latência baixa, próprio para jogos). Respeitam o volume de multimédia do telemóvel
 * e o interruptor «Efeitos de som» das Definições. Volume moderado: na sala há vários telemóveis e a TV.
 */
class SoundPoolPlayer(context: Context, prefs: PreferencesRepository, scope: CoroutineScope) : SoundPlayer {
    private val pool = SoundPool.Builder()
        .setMaxStreams(3)
        .setAudioAttributes(
            AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_GAME)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build(),
        )
        .build()
    private val ids: Map<Sfx, Int> = Sfx.entries.associateWith { pool.load(context, it.res(), 1) }

    @Volatile private var on = true

    init {
        scope.launch { prefs.soundOn.collect { on = it } }
    }

    override fun play(sfx: Sfx) {
        if (!on) return
        ids[sfx]?.let { pool.play(it, VOLUME, VOLUME, 1, 0, 1f) }
    }

    private companion object {
        const val VOLUME = 0.7f
    }
}
