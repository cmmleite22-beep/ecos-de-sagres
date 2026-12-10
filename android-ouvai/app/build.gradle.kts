// Ou Vai, Ou Racha — app Android (Kotlin, Jetpack Compose, Material 3).
// O AGP 9 já traz o Kotlin integrado, por isso só se aplica o plugin do compilador do Compose.
import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
}

// Configuração externa, nunca inventada: sem estes ficheiros a app compila e avisa que falta configurar.
//  • firebase.properties: identificadores públicos da app no Firebase (ver docs/OUVAI-CONFIGURACAO.md)
//  • cast.properties: Application ID do Google Cast (fase 2)
fun props(name: String) = Properties().apply {
    val f = rootProject.file(name)
    if (f.exists()) f.inputStream().use { load(it) }
}
val firebase = props("firebase.properties")
val cast = props("cast.properties")
fun Properties.str(key: String) = "\"${getProperty(key, "").trim()}\""

android {
    namespace = "pt.ouvaiouracha.app"
    // as bibliotecas Compose atuais pedem a API 37.1 ou mais recente para compilar
    compileSdk {
        version = release(37) { minorApiLevel = 2 }
    }

    defaultConfig {
        applicationId = "pt.ouvaiouracha.app"
        minSdk = 24
        targetSdk = 36
        versionCode = (project.findProperty("versionCode") as String? ?: "1").toInt()
        versionName = project.findProperty("versionName") as String? ?: "0.1.0"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"

        buildConfigField("String", "FIREBASE_PROJECT_ID", firebase.str("projectId"))
        buildConfigField("String", "FIREBASE_APP_ID", firebase.str("appId"))
        buildConfigField("String", "FIREBASE_API_KEY", firebase.str("apiKey"))
        buildConfigField("String", "FUNCTIONS_REGION", "\"europe-west1\"")
        buildConfigField("String", "JOIN_HOST", "\"risca-e-arrisca.web.app\"")
        buildConfigField("String", "CAST_APP_ID", cast.str("appId"))
    }

    signingConfigs {
        create("release") {
            storeFile = file(System.getenv("KEYSTORE_PATH") ?: "sem-chave.keystore")
            storePassword = System.getenv("KEYSTORE_PASS") ?: "android"
            keyAlias = System.getenv("KEY_ALIAS") ?: "ouvai"
            keyPassword = System.getenv("KEY_PASS") ?: "android"
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("release")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    androidResources {
        // línguas da interface; os conteúdos do jogo vêm do servidor
        localeFilters += listOf("en", "pt", "es")
    }

    testOptions {
        unitTests {
            isIncludeAndroidResources = true // testes de interface Compose com Robolectric
            all {
                // capturas de ecrã reais dos ecrãs (ScreenshotsTest) com o motor gráfico nativo do Robolectric
                it.systemProperty("robolectric.pixelCopyRenderMode", "hardware")
                it.systemProperty("ouvai.screenshots", layout.buildDirectory.dir("outputs/ouvai-capturas").get().asFile.absolutePath)
            }
        }
    }
}

dependencies {
    implementation(project(":domain"))

    implementation(libs.core.ktx)
    implementation(libs.activity.compose)
    implementation(libs.lifecycle.viewmodel.compose)
    implementation(libs.lifecycle.runtime.compose)
    implementation(libs.navigation.compose)
    implementation(libs.datastore.preferences)

    implementation(platform(libs.compose.bom))
    implementation(libs.compose.ui)
    implementation(libs.compose.ui.graphics)
    implementation(libs.compose.ui.tooling.preview)
    implementation(libs.compose.material3)
    debugImplementation(libs.compose.ui.tooling)
    debugImplementation(libs.compose.ui.test.manifest)

    implementation(platform(libs.firebase.bom))
    implementation(libs.firebase.auth)
    implementation(libs.firebase.firestore)
    implementation(libs.firebase.functions)
    implementation(libs.firebase.appcheck.playintegrity)
    implementation(libs.coroutines.play.services)
    implementation(libs.code.scanner)
    implementation(libs.cast.framework)
    implementation(libs.mediarouter)
    implementation(libs.zxing.core)
    // compra única «Anfitrião» na Google Play (a confirmação é feita no servidor)
    implementation(libs.billing)
    implementation(libs.lottie.compose)

    testImplementation(libs.junit)
    testImplementation(libs.coroutines.test)
    testImplementation(libs.robolectric)
    testImplementation(platform(libs.compose.bom))
    testImplementation(libs.compose.ui.test.junit4)
    testImplementation(libs.androidx.junit)
}
