package pt.ouvaiouracha.app.data

import android.content.Context
import android.content.res.Configuration
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import pt.ouvaiouracha.domain.model.Avatar
import pt.ouvaiouracha.domain.model.Profile
import pt.ouvaiouracha.domain.repo.PreferencesRepository
import java.util.Locale

private val Context.dataStore: DataStore<Preferences> by preferencesDataStore(name = "ouvai")

/** Nome, avatar e última sala, guardados no telemóvel. */
class DataStorePreferences(private val context: Context) : PreferencesRepository {
    private val name = stringPreferencesKey("name")
    private val avatar = stringPreferencesKey("avatar")
    private val lastSession = stringPreferencesKey("lastSession")
    private val sound = booleanPreferencesKey("sound")

    override val profile: Flow<Profile?> = context.dataStore.data.map { p ->
        p[name]?.takeIf { it.isNotBlank() }?.let { Profile(it, Avatar.fromId(p[avatar])) }
    }

    override suspend fun saveProfile(profile: Profile) {
        context.dataStore.edit { it[name] = profile.name; it[avatar] = profile.avatar.id }
    }

    override val lastSessionId: Flow<String?> = context.dataStore.data.map { it[lastSession] }

    override suspend fun setLastSessionId(id: String?) {
        context.dataStore.edit { if (id == null) it.remove(lastSession) else it[lastSession] = id }
    }

    override val soundOn: Flow<Boolean> = context.dataStore.data.map { it[sound] ?: true }

    override suspend fun setSoundOn(on: Boolean) {
        context.dataStore.edit { it[sound] = on }
    }
}

/** Idioma da interface deste telemóvel (independente do idioma do jogo). Vazio = idioma do telemóvel. */
object AppLocale {
    private const val PREFS = "ouvai_locale"
    private const val KEY = "tag"
    val supported = listOf("pt", "en", "es")

    fun get(context: Context): String = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, "").orEmpty()

    fun set(context: Context, tag: String) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, tag).apply()
    }

    /** Contexto com o idioma escolhido; usado em Activity.attachBaseContext. */
    fun wrap(base: Context): Context {
        val tag = get(base)
        if (tag.isEmpty()) return base
        val config = Configuration(base.resources.configuration)
        config.setLocale(Locale.forLanguageTag(tag))
        return base.createConfigurationContext(config)
    }
}
