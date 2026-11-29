package pt.pedalada.app;

import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.PurchasesUpdatedListener;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Compra da versão completa pela Google Play, vista pela página como window.LojaNative.
 * A Pedalada deixa fazer alguns treinos grátis (a conta é feita na página); depois pede a compra única
 * do produto «completa». Aqui só se pergunta à Google Play se a conta já comprou, quanto custa e se abre
 * a janela de pagamento. A app não vê nem guarda dados de pagamento.
 * Eventos para a página: Pedalada.nativo({t:'loja', ok, completa, pendente, preco, msg}).
 */
public class Loja implements PurchasesUpdatedListener {
    private static final String PRODUTO = "completa";

    private final MainActivity atividade;
    private final WebView web;
    private final Handler main = new Handler(Looper.getMainLooper());
    private BillingClient cliente;
    private boolean aLigar = false;
    private final List<Runnable> aEspera = new ArrayList<>();
    private ProductDetails produto;

    Loja(MainActivity atividade, WebView web) {
        this.atividade = atividade;
        this.web = web;
    }

    private void emitir(JSONObject ev) {
        final String js = "window.Pedalada&&Pedalada.nativo&&Pedalada.nativo(" + ev.toString() + ")";
        main.post(() -> web.evaluateJavascript(js, null));
    }
    private JSONObject ev() {
        JSONObject o = new JSONObject();
        try { o.put("t", "loja"); } catch (Exception ignorado) { }
        return o;
    }
    private void falha(String msg) {
        try { emitir(ev().put("ok", false).put("msg", msg)); } catch (Exception ignorado) { }
    }

    /** Corre «r» com a ligação à Google Play pronta; se não for possível ligar, avisa a página. */
    private void comLigacao(Runnable r) {
        try {
            if (cliente == null) {
                cliente = BillingClient.newBuilder(atividade.getApplicationContext())
                        .setListener(this)
                        .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
                        .build();
            }
            if (cliente.isReady()) { r.run(); return; }
            aEspera.add(r);
            if (aLigar) return;
            aLigar = true;
            cliente.startConnection(new BillingClientStateListener() {
                @Override public void onBillingSetupFinished(BillingResult res) {
                    main.post(() -> {
                        aLigar = false;
                        List<Runnable> lista = new ArrayList<>(aEspera);
                        aEspera.clear();
                        if (res.getResponseCode() == BillingClient.BillingResponseCode.OK) for (Runnable x : lista) x.run();
                        else falha("loja-indisponivel");
                    });
                }
                @Override public void onBillingServiceDisconnected() {
                    main.post(() -> { aLigar = false; aEspera.clear(); });
                }
            });
        } catch (Throwable t) {
            aLigar = false;
            aEspera.clear();
            falha("loja-indisponivel");
        }
    }

    /** Pergunta à Google Play se a versão completa já foi comprada e quanto custa. */
    @JavascriptInterface
    public void estado() {
        main.post(() -> comLigacao(() -> {
            consultarCompras();
            consultarPreco(null);
        }));
    }

    /** Abre a janela de pagamento da Google Play. */
    @JavascriptInterface
    public void comprar() {
        main.post(() -> comLigacao(() -> {
            if (produto != null) abrirPagamento();
            else consultarPreco(this::abrirPagamento);
        }));
    }

    private void consultarCompras() {
        cliente.queryPurchasesAsync(
                QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build(),
                (res, compras) -> main.post(() -> {
                    if (res.getResponseCode() != BillingClient.BillingResponseCode.OK) { falha("loja-indisponivel"); return; }
                    tratar(compras, true);
                }));
    }

    private void consultarPreco(Runnable depois) {
        QueryProductDetailsParams.Product p = QueryProductDetailsParams.Product.newBuilder()
                .setProductId(PRODUTO).setProductType(BillingClient.ProductType.INAPP).build();
        cliente.queryProductDetailsAsync(
                QueryProductDetailsParams.newBuilder().setProductList(Collections.singletonList(p)).build(),
                (res, resultado) -> main.post(() -> {
                    List<ProductDetails> lista = resultado == null ? null : resultado.getProductDetailsList();
                    if (res.getResponseCode() != BillingClient.BillingResponseCode.OK || lista == null || lista.isEmpty()) {
                        if (depois != null) falha("produto-indisponivel");
                        return;
                    }
                    produto = lista.get(0);
                    ProductDetails.OneTimePurchaseOfferDetails oferta = produto.getOneTimePurchaseOfferDetails();
                    try { if (oferta != null) emitir(ev().put("ok", true).put("preco", oferta.getFormattedPrice())); } catch (Exception ignorado) { }
                    if (depois != null) depois.run();
                }));
    }

    private void abrirPagamento() {
        if (produto == null) { falha("produto-indisponivel"); return; }
        BillingFlowParams.ProductDetailsParams pp = BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(produto).build();
        BillingResult res = cliente.launchBillingFlow(atividade,
                BillingFlowParams.newBuilder().setProductDetailsParamsList(Collections.singletonList(pp)).build());
        int c = res.getResponseCode();
        if (c == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) consultarCompras();
        else if (c != BillingClient.BillingResponseCode.OK) falha("compra-falhou");
    }

    @Override
    public void onPurchasesUpdated(BillingResult res, List<Purchase> compras) {
        main.post(() -> {
            int c = res.getResponseCode();
            if (c == BillingClient.BillingResponseCode.OK && compras != null) tratar(compras, false);
            else if (c == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) consultarCompras();
            else if (c == BillingClient.BillingResponseCode.USER_CANCELED) falha("cancelada");
            else falha("compra-falhou");
        });
    }

    /** «tudo» = a lista é a resposta completa da Google Play (se o produto não estiver lá, não está comprado). */
    private void tratar(List<Purchase> compras, boolean tudo) {
        boolean completa = false, pendente = false;
        if (compras != null) for (Purchase p : compras) {
            if (!p.getProducts().contains(PRODUTO)) continue;
            if (p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                completa = true;
                // a Google devolve o dinheiro ao fim de 3 dias se a compra não for confirmada
                if (!p.isAcknowledged()) {
                    cliente.acknowledgePurchase(
                            AcknowledgePurchaseParams.newBuilder().setPurchaseToken(p.getPurchaseToken()).build(), r -> { });
                }
            } else if (p.getPurchaseState() == Purchase.PurchaseState.PENDING) pendente = true;
        }
        if (!tudo && !completa && !pendente) return;
        try { emitir(ev().put("ok", true).put("completa", completa).put("pendente", pendente)); } catch (Exception ignorado) { }
    }

    void fechar() {
        try { if (cliente != null) cliente.endConnection(); } catch (Throwable ignorado) { }
        cliente = null;
    }
}
