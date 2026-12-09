package pt.ouvaiouracha.domain.model

/** Uma televisão (ou Chromecast) encontrada na rede Wi-Fi. */
data class TvDevice(val id: String, val name: String)

/** Estado da ligação Google Cast deste telemóvel. */
sealed interface TvConnection {
    /** Cast não configurado nesta versão, ou telemóvel sem os serviços Google. */
    data object Unavailable : TvConnection
    data object Disconnected : TvConnection
    data class Connecting(val deviceName: String?) : TvConnection
    data class Connected(val deviceName: String?) : TvConnection
}

/** Resposta da TV ao pedido para mostrar uma sala. */
data class TvReply(val sessionId: String, val attached: Boolean, val reason: String? = null)

/** O que o anfitrião vê sobre a TV na sala de espera. */
enum class TvStage {
    /** Sem Cast neste telemóvel: joga-se com a sala no ecrã do anfitrião. */
    UNAVAILABLE,
    DISCONNECTED,
    CONNECTING,
    /** Ligado à TV; a passar-lhe a sala. */
    ATTACHING,
    /** A TV confirmou que está a mostrar esta sala. */
    SHOWING,
    /** A TV não respondeu ou recusou; pode tentar-se outra vez. */
    FAILED,
}

data class TvStatus(val stage: TvStage, val deviceName: String? = null)
