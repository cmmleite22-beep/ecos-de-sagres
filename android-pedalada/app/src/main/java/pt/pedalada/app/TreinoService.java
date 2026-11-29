package pt.pedalada.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

/**
 * Mantém o treino a decorrer com o ecrã bloqueado ou com outra app à frente: sem este serviço o Android
 * suspende a app e a TV deixa de receber os dados da bicicleta. Só está ativo durante um treino.
 */
public class TreinoService extends Service {
    private static final String CANAL = "treino";
    private PowerManager.WakeLock acordado;

    static void ligar(Context ctx, boolean ativo) {
        try {
            Intent i = new Intent(ctx, TreinoService.class);
            if (!ativo) { ctx.stopService(i); return; }
            if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i); else ctx.startService(i);
        } catch (Throwable ignorado) { /* sem o serviço o treino continua, só não aguenta o ecrã bloqueado */ }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        try {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (Build.VERSION.SDK_INT >= 26 && nm != null) {
                NotificationChannel c = new NotificationChannel(CANAL, getString(R.string.treino_canal), NotificationManager.IMPORTANCE_LOW);
                c.setShowBadge(false);
                nm.createNotificationChannel(c);
            }
            Intent abrir = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent pi = PendingIntent.getActivity(this, 0, abrir, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CANAL) : new Notification.Builder(this);
            Notification n = b.setContentTitle(getString(R.string.treino_titulo)).setContentText(getString(R.string.treino_texto))
                    .setSmallIcon(R.drawable.ic_treino).setOngoing(true).setContentIntent(pi).build();
            if (Build.VERSION.SDK_INT >= 29) startForeground(1, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE);
            else startForeground(1, n);
            if (acordado == null) {
                PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
                if (pm != null) {
                    acordado = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "pedalada:treino");
                    acordado.setReferenceCounted(false);
                    acordado.acquire(6 * 60 * 60 * 1000L); // no máximo 6 horas
                }
            }
        } catch (Throwable erro) {
            stopSelf(); // sem autorização para o serviço: o treino continua só com a app à frente
        }
        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        try { if (acordado != null && acordado.isHeld()) acordado.release(); } catch (Throwable ignorado) { }
        acordado = null;
        super.onDestroy();
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) { stopSelf(); super.onTaskRemoved(rootIntent); }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
