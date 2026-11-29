package pt.pedalada.app;

import android.annotation.SuppressLint;
import android.os.Bundle;
import android.view.WindowManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.activity.OnBackPressedCallback;
import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.webkit.WebViewAssetLoader;

/**
 * Ecrã único da app: um WebView com a página da Pedalada (que vem dentro da app, em assets/)
 * e a ponte BikeBridge, que a página vê como window.BikeNative (Bluetooth da bicicleta e Chromecast).
 */
public class MainActivity extends AppCompatActivity {
    private WebView web;
    private BikeBridge ponte;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle estado) {
        super.onCreate(estado);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        web.setBackgroundColor(0xFF0F1720);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        // a página vem dos assets da app, servida em https://appassets.androidplatform.net/assets/
        // (assim os módulos JavaScript do mundo 3D carregam como num site normal)
        final WebViewAssetLoader carregador = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest pedido) {
                return carregador.shouldInterceptRequest(pedido.getUrl());
            }
        });
        web.setWebChromeClient(new WebChromeClient());
        WebView.setWebContentsDebuggingEnabled(true);
        ponte = new BikeBridge(this, web);
        web.addJavascriptInterface(ponte, "BikeNative");
        web.loadUrl("https://appassets.androidplatform.net/assets/index.html");

        // botão «voltar»: primeiro pergunta à página (pausa a volta, fecha janelas); só depois sai
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                web.evaluateJavascript("(window.Pedalada&&Pedalada.voltar)?Pedalada.voltar():false", valor -> {
                    if (!"true".equals(valor)) {
                        setEnabled(false);
                        getOnBackPressedDispatcher().onBackPressed();
                        setEnabled(true);
                    }
                });
            }
        });
    }

    @Override
    public void onRequestPermissionsResult(int codigo, @NonNull String[] permissoes, @NonNull int[] resultados) {
        super.onRequestPermissionsResult(codigo, permissoes, resultados);
        boolean ok = resultados.length > 0;
        for (int r : resultados) ok &= r == android.content.pm.PackageManager.PERMISSION_GRANTED;
        ponte.aposPermissao(ok);
    }

    @Override
    protected void onDestroy() {
        if (ponte != null) ponte.fechar();
        if (web != null) web.destroy();
        super.onDestroy();
    }
}
