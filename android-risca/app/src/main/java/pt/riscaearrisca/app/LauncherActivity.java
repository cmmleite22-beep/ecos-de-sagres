package pt.riscaearrisca.app;

import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;

import com.google.androidbrowserhelper.trusted.TwaLauncher;

/**
 * Abre o comando sempre no Chrome quando ele existe, mesmo que o navegador predefinido seja outro
 * (por exemplo o Samsung Internet). As compras na app pela Google Play (Digital Goods API) só funcionam
 * no Chrome: noutros navegadores a página recebia «clientAppUnavailable».
 */
public class LauncherActivity extends com.google.androidbrowserhelper.trusted.LauncherActivity {
    private static final String[] CHROMES = { "com.android.chrome", "com.chrome.beta", "com.chrome.dev", "com.chrome.canary" };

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
