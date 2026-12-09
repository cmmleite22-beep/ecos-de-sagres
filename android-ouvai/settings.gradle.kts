// Ou Vai, Ou Racha — app Android (comando de cada jogador e anfitrião que transmite para a TV).
pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "ou-vai-ou-racha"
include(":domain", ":app")
