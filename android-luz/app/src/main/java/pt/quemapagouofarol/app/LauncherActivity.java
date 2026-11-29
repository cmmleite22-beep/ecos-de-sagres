package pt.quemapagouofarol.app;

import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;

import com.google.androidbrowserhelper.trusted.TwaLauncher;

/**
 * Arranque da app: abre o comando do jogo no Chrome quando ele existe, mesmo que o navegador predefinido
 * seja outro, porque o botão do Chromecast só funciona no Chrome.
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
