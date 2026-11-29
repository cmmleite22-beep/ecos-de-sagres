package pt.quemapagouofarol.app;

import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;

import androidx.annotation.Nullable;

import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.QueryPurchasesParams;
import com.google.androidbrowserhelper.trusted.TwaLauncher;

/**
 * Arranque da app do «Quem Apagou o Farol?».
 *
 * 1. Antes de abrir a página, pergunta diretamente à Google Play se esta conta já tem o produto «anfitriao» (jogo desbloqueado)
 *    (compra normal ou código promocional) e passa o token da compra à página (?compra=…). A página confirma-o
 *    no servidor, que o valida com a Google. Assim o desbloqueio não depende da Digital Goods API do Chrome,
 *    que em alguns telemóveis responde «clientAppUnavailable».
 * 2. Abre a página no Chrome quando ele existe, mesmo que o navegador predefinido seja outro (o Chromecast só funciona no Chrome).
 */
public class LauncherActivity extends com.google.androidbrowserhelper.trusted.LauncherActivity {
    private static final String PRODUTO = "anfitriao";
    private static final long ESPERA_MS = 2500; // nunca atrasar o arranque mais do que isto
    private static final String[] CHROMES = { "com.android.chrome", "com.chrome.beta", "com.chrome.dev", "com.chrome.canary" };

    private final Handler mHandler = new Handler(Looper.getMainLooper());
    private @Nullable String mTokenCompra;
    private boolean mLancado;
    private @Nullable BillingClient mBilling;

    @Override
    protected boolean shouldLaunchImmediately() {
        return false; // esperamos pela resposta da Google Play (no máximo ESPERA_MS)
    }

    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (isFinishing()) return; // o TWA já estava aberto (a classe mãe fechou esta atividade)
        mHandler.postDelayed(this::lancar, ESPERA_MS);
        try {
            mBilling = BillingClient.newBuilder(getApplicationContext())
                    .setListener((r, p) -> { })
                    .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
                    .build();
            mBilling.startConnection(new BillingClientStateListener() {
                @Override
                public void onBillingSetupFinished(BillingResult r) {
                    if (r.getResponseCode() != BillingClient.BillingResponseCode.OK || mBilling == null) { lancarNaUi(); return; }
                    mBilling.queryPurchasesAsync(
                            QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build(),
                            (res, compras) -> {
                                if (res.getResponseCode() == BillingClient.BillingResponseCode.OK && compras != null) {
                                    for (Purchase p : compras) {
                                        if (p.getProducts().contains(PRODUTO) && p.getPurchaseState() == Purchase.PurchaseState.PURCHASED) {
                                            mTokenCompra = p.getPurchaseToken();
                                            break;
                                        }
                                    }
                                }
                                lancarNaUi();
                            });
                }

                @Override
                public void onBillingServiceDisconnected() { lancarNaUi(); }
            });
        } catch (Throwable t) {
            lancarNaUi();
        }
    }

    private void lancarNaUi() { mHandler.post(this::lancar); }

    private void lancar() {
        if (mLancado || isFinishing()) return;
        mLancado = true;
        mHandler.removeCallbacksAndMessages(null);
        launchTwa();
        if (mBilling != null) { try { mBilling.endConnection(); } catch (Throwable ignored) { } mBilling = null; }
    }

    @Override
    protected Uri getLaunchingUrl() {
        Uri url = super.getLaunchingUrl();
        if (mTokenCompra == null) return url;
        return url.buildUpon().appendQueryParameter("compra", mTokenCompra).build();
    }

    @Override
    protected TwaLauncher createTwaLauncher() {
        PackageManager pm = getPackageManager();
        for (String pkg : CHROMES) {
            try {
                ApplicationInfo ai = pm.getApplicationInfo(pkg, 0);
                if (ai.enabled) return new TwaLauncher(this, pkg);
            } catch (PackageManager.NameNotFoundException ignored) { }
        }
        return super.createTwaLauncher();
    }
}
