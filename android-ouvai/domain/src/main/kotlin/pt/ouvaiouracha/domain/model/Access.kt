package pt.ouvaiouracha.domain.model

/**
 * Jogos grátis e compra única «Anfitrião» (o servidor decide: ver functions-ouvai/src/access.ts).
 * Os convidados nunca pagam; só conta quem cria a sala.
 */
data class HostAccess(val paid: Boolean, val freeUsed: Int, val freeGames: Int, val freeLeft: Int) {
    val canStart: Boolean get() = paid || freeLeft > 0
}

/** O que a Google Play respondeu à janela de pagamento. */
sealed interface StorePurchase {
    data class Bought(val token: String) : StorePurchase
    /** Paga mais tarde (por exemplo em dinheiro numa loja): desbloqueia quando a Google confirmar. */
    data object Pending : StorePurchase
    data object Cancelled : StorePurchase
    /** Sem Google Play, sem conta, ou o produto ainda não existe na loja. */
    data object Unavailable : StorePurchase
    data object Failed : StorePurchase
}

/** Resultado de comprar ou restaurar, já confirmado pelo servidor. */
sealed interface UnlockResult {
    data class Unlocked(val access: HostAccess) : UnlockResult
    data object Pending : UnlockResult
    data object Cancelled : UnlockResult
    data object StoreUnavailable : UnlockResult
    /** Restaurar: esta conta Google não tem nenhuma compra. */
    data object NothingToRestore : UnlockResult
    data class Failed(val reason: ErrorReason) : UnlockResult
}
