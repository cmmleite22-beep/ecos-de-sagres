package pt.ouvaiouracha.app.data

import android.app.Activity
import android.content.Context
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.ProductDetails
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.PurchasesUpdatedListener
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.QueryPurchasesParams
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import pt.ouvaiouracha.domain.model.StorePurchase
import pt.ouvaiouracha.domain.repo.PlayStore
import java.lang.ref.WeakReference
import kotlin.coroutines.resume

/** O ecrã que está aberto, para a janela de pagamento da Google Play aparecer por cima dele. */
object CurrentActivity {
    private var ref: WeakReference<Activity>? = null
    fun set(a: Activity?) { ref = a?.let { WeakReference(it) } }
    fun get(): Activity? = ref?.get()?.takeUnless { it.isFinishing || it.isDestroyed }
}

/**
 * Compra única «anfitriao» pela Google Play Billing. Aqui só se pergunta o preço, se abre a janela de pagamento e
 * se lê que compras a conta já tem. Quem desbloqueia é o servidor, depois de confirmar o token com a Google.
 * O reconhecimento da compra também é feito no servidor (sem ele a Google devolve o dinheiro em 3 dias).
 */
class PlayBillingStore(context: Context) : PlayStore, PurchasesUpdatedListener {
    private val appContext = context.applicationContext
    private val connectLock = Mutex()
    private val buyLock = Mutex()
    private var client: BillingClient? = null
    private var details: ProductDetails? = null
    @Volatile private var pending: CompletableDeferred<StorePurchase>? = null

    private suspend fun ready(): BillingClient? = connectLock.withLock {
        withContext(Dispatchers.Main) {
            val c = client ?: BillingClient.newBuilder(appContext)
                .setListener(this@PlayBillingStore)
                .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
                .build().also { client = it }
            if (c.isReady) return@withContext c
            val ok = suspendCancellableCoroutine { cont ->
                c.startConnection(object : BillingClientStateListener {
                    override fun onBillingSetupFinished(result: BillingResult) {
                        if (cont.isActive) cont.resume(result.responseCode == BillingClient.BillingResponseCode.OK)
                    }
                    override fun onBillingServiceDisconnected() {
                        if (cont.isActive) cont.resume(false)
                    }
                })
            }
            if (ok) c else null
        }
    }

    private suspend fun product(c: BillingClient): ProductDetails? {
        details?.let { return it }
        val params = QueryProductDetailsParams.newBuilder().setProductList(
            listOf(QueryProductDetailsParams.Product.newBuilder().setProductId(PRODUCT).setProductType(BillingClient.ProductType.INAPP).build()),
        ).build()
        return suspendCancellableCoroutine { cont ->
            c.queryProductDetailsAsync(params) { result, list ->
                val p = if (result.responseCode == BillingClient.BillingResponseCode.OK) list?.productDetailsList?.firstOrNull() else null
                details = p
                if (cont.isActive) cont.resume(p)
            }
        }
    }

    override suspend fun price(): String? {
        val c = ready() ?: return null
        return product(c)?.oneTimePurchaseOfferDetails?.formattedPrice
    }

    override suspend fun buy(): StorePurchase = buyLock.withLock {
        val c = ready() ?: return StorePurchase.Unavailable
        val p = product(c) ?: return StorePurchase.Unavailable
        val activity = CurrentActivity.get() ?: return StorePurchase.Unavailable
        val wait = CompletableDeferred<StorePurchase>().also { pending = it }
        val launched = withContext(Dispatchers.Main) {
            c.launchBillingFlow(
                activity,
                BillingFlowParams.newBuilder().setProductDetailsParamsList(
                    listOf(BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(p).build()),
                ).build(),
            )
        }
        when (launched.responseCode) {
            BillingClient.BillingResponseCode.OK -> wait.await()
            BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED -> ownedTokens().firstOrNull()?.let { StorePurchase.Bought(it) } ?: StorePurchase.Failed
            BillingClient.BillingResponseCode.USER_CANCELED -> StorePurchase.Cancelled
            BillingClient.BillingResponseCode.BILLING_UNAVAILABLE, BillingClient.BillingResponseCode.ITEM_UNAVAILABLE -> StorePurchase.Unavailable
            else -> StorePurchase.Failed
        }.also { pending = null }
    }

    override fun onPurchasesUpdated(result: BillingResult, purchases: MutableList<Purchase>?) {
        val mine = purchases.orEmpty().filter { PRODUCT in it.products }
        val outcome = when (result.responseCode) {
            BillingClient.BillingResponseCode.OK -> {
                val bought = mine.firstOrNull { it.purchaseState == Purchase.PurchaseState.PURCHASED }
                when {
                    bought != null -> StorePurchase.Bought(bought.purchaseToken)
                    mine.any { it.purchaseState == Purchase.PurchaseState.PENDING } -> StorePurchase.Pending
                    else -> StorePurchase.Failed
                }
            }
            BillingClient.BillingResponseCode.USER_CANCELED -> StorePurchase.Cancelled
            BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED -> StorePurchase.Failed // o restauro trata disto
            else -> StorePurchase.Failed
        }
        pending?.complete(outcome)
    }

    override suspend fun ownedTokens(): List<String> {
        val c = ready() ?: throw IllegalStateException("Google Play indisponível")
        return suspendCancellableCoroutine { cont ->
            c.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build()) { result, list ->
                val tokens = if (result.responseCode == BillingClient.BillingResponseCode.OK) {
                    list.filter { PRODUCT in it.products && it.purchaseState == Purchase.PurchaseState.PURCHASED }.map { it.purchaseToken }
                } else null
                if (cont.isActive) {
                    if (tokens == null) cont.resumeWith(Result.failure(IllegalStateException("Google Play: ${result.responseCode}"))) else cont.resume(tokens)
                }
            }
        }
    }

    companion object {
        /** ID do produto na Play Console (compra única, «não consumível»). Igual ao do servidor. */
        const val PRODUCT = "anfitriao"
    }
}
