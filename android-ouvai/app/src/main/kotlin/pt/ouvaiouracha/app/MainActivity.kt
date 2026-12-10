package pt.ouvaiouracha.app

import android.content.Context
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.platform.LocalConfiguration
import androidx.navigation.NavHostController
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import pt.ouvaiouracha.app.data.AppLocale
import pt.ouvaiouracha.app.data.CurrentActivity
import pt.ouvaiouracha.app.ui.CreateViewModel
import pt.ouvaiouracha.app.ui.HomeViewModel
import pt.ouvaiouracha.app.ui.JoinViewModel
import pt.ouvaiouracha.app.ui.LobbyViewModel
import pt.ouvaiouracha.app.ui.SettingsViewModel
import pt.ouvaiouracha.app.ui.appViewModel
import pt.ouvaiouracha.app.ui.screens.CreateScreen
import pt.ouvaiouracha.app.ui.screens.HomeScreen
import pt.ouvaiouracha.app.ui.screens.JoinScreen
import pt.ouvaiouracha.app.ui.screens.LobbyScreen
import pt.ouvaiouracha.app.ui.screens.RulesScreen
import pt.ouvaiouracha.app.ui.screens.SettingsScreen
import pt.ouvaiouracha.app.ui.theme.OuVaiTheme
import pt.ouvaiouracha.domain.model.GameLanguage
import pt.ouvaiouracha.domain.model.Rules

class MainActivity : ComponentActivity() {
    override fun attachBaseContext(newBase: Context) {
        super.attachBaseContext(AppLocale.wrap(newBase))
    }

    /** PIN vindo do código QR da TV, quando o telemóvel abre a app pela ligação. */
    private val linkPin = mutableStateOf<String?>(null)

    private fun readLink(intent: Intent?) {
        val text = intent?.takeIf { it.action == Intent.ACTION_VIEW }?.dataString ?: return
        val hosts = (application as OuVaiApp).container.joinHosts
        Rules.pinFromQr(text, hosts)?.let { linkPin.value = it }
    }

    override fun onResume() {
        super.onResume()
        CurrentActivity.set(this) // a janela de pagamento da Google Play abre por cima deste ecrã
    }

    override fun onPause() {
        if (CurrentActivity.get() === this) CurrentActivity.set(null)
        super.onPause()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        readLink(intent)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        if (savedInstanceState == null) readLink(intent)
        setContent {
            OuVaiTheme {
                OuVaiNavHost(
                    linkPin = linkPin.value,
                    onLinkPinUsed = { linkPin.value = null },
                    currentLocale = AppLocale.get(this),
                    onLocale = { tag ->
                        AppLocale.set(this, tag)
                        recreate() // volta a abrir o ecrã já no idioma escolhido
                    },
                )
            }
        }
    }
}

object Routes {
    const val HOME = "home"
    const val CREATE = "create"
    const val JOIN = "join?pin={pin}"
    const val LOBBY = "lobby/{sessionId}"
    const val SETTINGS = "settings"
    const val RULES = "rules"
    fun join(pin: String = "") = "join?pin=$pin"
    fun lobby(sessionId: String) = "lobby/$sessionId"
}

/** Idioma do jogo proposto ao anfitrião: o da interface, se for um dos três; senão inglês. */
@Composable
private fun defaultGameLanguage(): GameLanguage = when (LocalConfiguration.current.locales[0].language) {
    "pt" -> GameLanguage.PT_PT
    "es" -> GameLanguage.ES
    else -> GameLanguage.EN
}

private const val NAV_MS = 280

@Composable
fun OuVaiNavHost(
    currentLocale: String,
    onLocale: (String) -> Unit,
    nav: NavHostController = rememberNavController(),
    linkPin: String? = null,
    onLinkPinUsed: () -> Unit = {},
) {
    fun toLobby(sessionId: String) = nav.navigate(Routes.lobby(sessionId)) { popUpTo(Routes.HOME) }

    // código QR lido fora da app: abre «Entrar num jogo» com o PIN já preenchido
    LaunchedEffect(linkPin) {
        if (linkPin != null) {
            nav.navigate(Routes.join(linkPin)) { popUpTo(Routes.HOME) }
            onLinkPinUsed()
        }
    }

    // ecrãs novos entram da direita e o anterior recua um pouco; voltar atrás faz o caminho inverso
    NavHost(
        nav, startDestination = Routes.HOME,
        enterTransition = { slideInHorizontally(tween(NAV_MS)) { it / 3 } + fadeIn(tween(NAV_MS)) },
        exitTransition = { slideOutHorizontally(tween(NAV_MS)) { -it / 6 } + fadeOut(tween(NAV_MS / 2)) },
        popEnterTransition = { slideInHorizontally(tween(NAV_MS)) { -it / 6 } + fadeIn(tween(NAV_MS)) },
        popExitTransition = { slideOutHorizontally(tween(NAV_MS)) { it / 3 } + fadeOut(tween(NAV_MS / 2)) },
    ) {
        composable(Routes.HOME) {
            HomeScreen(
                vm = appViewModel { HomeViewModel(it) },
                onCreate = { nav.navigate(Routes.CREATE) },
                onJoin = { nav.navigate(Routes.join()) },
                onSettings = { nav.navigate(Routes.SETTINGS) },
                onRules = { nav.navigate(Routes.RULES) },
                onResume = ::toLobby,
            )
        }
        composable(Routes.CREATE) {
            val lang = defaultGameLanguage()
            CreateScreen(appViewModel { CreateViewModel(it, lang) }, onBack = { nav.popBackStack() }, onCreated = ::toLobby)
        }
        composable(Routes.JOIN, arguments = listOf(navArgument("pin") { type = NavType.StringType; defaultValue = "" })) { entry ->
            val pin = entry.arguments?.getString("pin").orEmpty()
            JoinScreen(appViewModel { JoinViewModel(it, pin) }, onBack = { nav.popBackStack() }, onJoined = ::toLobby)
        }
        composable(Routes.LOBBY, arguments = listOf(navArgument("sessionId") { type = NavType.StringType })) { entry ->
            val sessionId = entry.arguments?.getString("sessionId").orEmpty()
            LobbyScreen(appViewModel(key = sessionId) { LobbyViewModel(it, sessionId) }, onExit = { nav.popBackStack(Routes.HOME, inclusive = false) })
        }
        composable(Routes.SETTINGS) {
            SettingsScreen(appViewModel { SettingsViewModel(it) }, currentLocale, onLocale, onBack = { nav.popBackStack() })
        }
        composable(Routes.RULES) { RulesScreen(onBack = { nav.popBackStack() }) }
    }
}
