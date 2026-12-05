package pt.pedalada.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothGatt;
import android.bluetooth.BluetoothGattCallback;
import android.bluetooth.BluetoothGattCharacteristic;
import android.bluetooth.BluetoothGattDescriptor;
import android.bluetooth.BluetoothGattService;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothProfile;
import android.bluetooth.le.BluetoothLeScanner;
import android.bluetooth.le.ScanCallback;
import android.bluetooth.le.ScanResult;
import android.bluetooth.le.ScanSettings;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelUuid;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

import androidx.mediarouter.media.MediaRouteSelector;
import androidx.mediarouter.media.MediaRouter;

import com.google.android.gms.cast.framework.CastContext;
import com.google.android.gms.cast.framework.CastSession;
import com.google.android.gms.cast.framework.SessionManager;
import com.google.android.gms.cast.framework.SessionManagerListener;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayDeque;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Ponte entre a página e o telemóvel, vista pela página como window.BikeNative.
 * Bluetooth: procura bicicletas, liga-se por GATT, subscreve os dados FTMS e escreve no ponto de
 * controlo. O protocolo FTMS em si (ler pacotes, montar comandos) está em JavaScript (ftms.js).
 * Chromecast: abre a lista de TVs e envia o estado da volta para o receptor (public/pedalada/tv/).
 * Eventos para a página: Pedalada.nativo({t:'encontrado'|'estado'|'leitura'|'pronto'|'dados'|'erro'|'tv', ...}).
 */
@SuppressLint("MissingPermission")
public class BikeBridge {
    private static final UUID CCCD = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb");
    // bicicletas Domyos sem FTMS: «porta série» Bluetooth com protocolo próprio (lido em domyos.js)
    private static final String DOMYOS_SERVICO = "49535343-fe7d-4ae5-8fa9-9fafd205e455";
    private static final String DOMYOS_AVISOS = "49535343-1e4d-4bd9-ba61-23c647249616";
    private static final String NS = "urn:x-cast:pt.pedalada.app";

    private final MainActivity atividade;
    private final WebView web;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ArrayDeque<Runnable> fila = new ArrayDeque<>();
    private final Map<String, Long> vistos = new HashMap<>();
    private BluetoothAdapter adaptador;
    private BluetoothLeScanner scanner;
    private BluetoothGatt gatt;
    private boolean ocupado = false;
    private boolean aProcurar = false;
    private boolean ligado = false;
    private Runnable depoisPermissao;
    private Runnable tempoOp;

    private CastContext cast;
    private final SessionManagerListener<CastSession> ouvinteCast = new SessionManagerListener<CastSession>() {
        @Override public void onSessionStarted(CastSession s, String id) { tv("ligada", s); }
        @Override public void onSessionResumed(CastSession s, boolean suspensa) { tv("ligada", s); }
        @Override public void onSessionEnded(CastSession s, int erro) { tv("desligada", null); }
        @Override public void onSessionStartFailed(CastSession s, int erro) { tv("falhou", null); }
        @Override public void onSessionResumeFailed(CastSession s, int erro) { tv("desligada", null); }
        @Override public void onSessionSuspended(CastSession s, int motivo) { tv("desligada", null); }
        @Override public void onSessionStarting(CastSession s) { tv("a-ligar", null); }
        @Override public void onSessionEnding(CastSession s) {}
        @Override public void onSessionResuming(CastSession s, String id) {}
    };

    BikeBridge(MainActivity atividade, WebView web) {
        this.atividade = atividade;
        this.web = web;
        BluetoothManager bm = (BluetoothManager) atividade.getSystemService(Context.BLUETOOTH_SERVICE);
        if (bm != null) adaptador = bm.getAdapter();
        String id = atividade.getString(R.string.cast_app_id);
        if (id.length() == 8 && !id.equals("CHANGE_ME")) {
            try {
                cast = CastContext.getSharedInstance(atividade);
                cast.getSessionManager().addSessionManagerListener(ouvinteCast, CastSession.class);
            } catch (Exception e) {
                cast = null; // sem Google Play Services: a app funciona, só sem Chromecast
            }
        }
    }

    // ---------------- eventos para a página ----------------
    private void emitir(JSONObject ev) {
        final String js = "window.Pedalada&&Pedalada.nativo&&Pedalada.nativo(" + ev.toString() + ")";
        main.post(() -> web.evaluateJavascript(js, null));
    }
    private JSONObject ev(String t) {
        JSONObject o = new JSONObject();
        try { o.put("t", t); } catch (Exception ignorado) { }
        return o;
    }
    private void erro(String msg) {
        try { emitir(ev("erro").put("msg", msg)); } catch (Exception ignorado) { }
    }
    private void estado(String s, String msg) {
        try { emitir(ev("estado").put("s", s).put("msg", msg == null ? "" : msg)); } catch (Exception ignorado) { }
    }
    private static String hex(byte[] b) {
        if (b == null) return "";
        StringBuilder sb = new StringBuilder();
        for (byte x : b) sb.append(String.format("%02x", x & 0xff));
        return sb.toString();
    }
    private static byte[] deHex(String h) {
        h = h.replaceAll("[^0-9a-fA-F]", "");
        byte[] out = new byte[h.length() / 2];
        for (int i = 0; i < out.length; i++) out[i] = (byte) Integer.parseInt(h.substring(i * 2, i * 2 + 2), 16);
        return out;
    }
    private static UUID uuid(String curto) {
        if (curto.length() > 4) return UUID.fromString(curto);
        return UUID.fromString("0000" + curto + "-0000-1000-8000-00805f9b34fb");
    }
    private static String curto(UUID u) {
        String s = u.toString();
        return s.endsWith("-0000-1000-8000-00805f9b34fb") ? s.substring(4, 8) : s;
    }

    // ---------------- permissões ----------------
    private String[] permissoesPrecisas() {
        if (Build.VERSION.SDK_INT >= 31) return new String[]{Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT};
        return new String[]{Manifest.permission.ACCESS_FINE_LOCATION};
    }
    private boolean temPermissoes() {
        for (String p : permissoesPrecisas())
            if (atividade.checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) return false;
        return true;
    }
    private void comPermissoes(Runnable r) {
        if (temPermissoes()) { r.run(); return; }
        depoisPermissao = r;
        atividade.requestPermissions(permissoesPrecisas(), 1);
    }
    void aposPermissao(boolean ok) {
        Runnable r = depoisPermissao;
        depoisPermissao = null;
        if (ok && r != null) r.run();
        else if (!ok) erro("Sem autorização para usar o Bluetooth. Dá a autorização «Dispositivos próximos» à Pedalada nas definições do Android.");
    }

    // ---------------- procurar ----------------
    @JavascriptInterface
    public void procurar() {
        main.post(() -> comPermissoes(this::comecarProcura));
    }

    private void comecarProcura() {
        if (adaptador == null) { erro("Este telemóvel não tem Bluetooth."); return; }
        if (!adaptador.isEnabled()) {
            erro("Liga o Bluetooth do telemóvel e tenta outra vez.");
            try { atividade.startActivity(new Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE)); } catch (Exception ignorado) { }
            return;
        }
        scanner = adaptador.getBluetoothLeScanner();
        if (scanner == null) { erro("Não foi possível procurar aparelhos Bluetooth."); return; }
        vistos.clear();
        pararProcuraInterna();
        ScanSettings def = new ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build();
        scanner.startScan(null, def, procura);
        aProcurar = true;
        main.postDelayed(this::pararProcuraInterna, 60000);
    }

    private final ScanCallback procura = new ScanCallback() {
        @Override
        public void onScanResult(int tipo, ScanResult r) {
            BluetoothDevice d = r.getDevice();
            String end = d.getAddress();
            long agora = System.currentTimeMillis();
            Long antes = vistos.get(end);
            if (antes != null && agora - antes < 1500) return;
            vistos.put(end, agora);
            String nome = null;
            boolean ftms = false, sensor = false;
            if (r.getScanRecord() != null) {
                nome = r.getScanRecord().getDeviceName();
                List<ParcelUuid> us = r.getScanRecord().getServiceUuids();
                if (us != null) for (ParcelUuid u : us) {
                    String cu = curto(u.getUuid());
                    if (cu.equals("1826")) ftms = true;
                    if (cu.equals("1818") || cu.equals("1816")) sensor = true; // potência ou cadência (sensores padrão)
                }
            }
            if (nome == null) { try { nome = d.getName(); } catch (Exception ignorado) { } }
            try {
                emitir(ev("encontrado").put("endereco", end).put("nome", nome == null ? "" : nome)
                        .put("rssi", r.getRssi()).put("ftms", ftms).put("sensor", sensor));
            } catch (Exception ignorado) { }
        }

        @Override
        public void onScanFailed(int codigo) {
            aProcurar = false;
            erro("A procura de Bluetooth falhou (código " + codigo + "). Desliga e volta a ligar o Bluetooth.");
        }
    };

    @JavascriptInterface
    public void pararProcura() { main.post(this::pararProcuraInterna); }

    private void pararProcuraInterna() {
        if (aProcurar && scanner != null) {
            try { scanner.stopScan(procura); } catch (Exception ignorado) { }
        }
        aProcurar = false;
    }

    // ---------------- ligar (GATT) ----------------
    @JavascriptInterface
    public void ligar(final String endereco) {
        main.post(() -> comPermissoes(() -> {
            pararProcuraInterna();
            fecharGatt();
            try {
                BluetoothDevice d = adaptador.getRemoteDevice(endereco);
                estado("a-ligar", null);
                ligado = false;
                gatt = d.connectGatt(atividade, false, callback, BluetoothDevice.TRANSPORT_LE);
            } catch (Exception e) {
                erro("Não foi possível ligar: " + e.getMessage());
            }
        }));
    }

    @JavascriptInterface
    public void desligar() {
        main.post(() -> {
            if (gatt != null) {
                try { gatt.disconnect(); } catch (Exception ignorado) { }
                main.postDelayed(this::fecharGatt, 600);
            }
        });
    }

    @JavascriptInterface
    public void escrever(final String car, final String hexValor) {
        main.post(() -> enfileirar(() -> {
            BluetoothGattCharacteristic c = caracteristica(car.length() > 4 ? DOMYOS_SERVICO : "1826", car);
            if (c == null || gatt == null) { proximo(); return; }
            boolean comResposta = (c.getProperties() & BluetoothGattCharacteristic.PROPERTY_WRITE) != 0;
            c.setWriteType(comResposta ? BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT : BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE);
            c.setValue(deHex(hexValor));
            if (!gatt.writeCharacteristic(c)) proximo();
        }));
    }

    private BluetoothGattCharacteristic caracteristica(String servico, String car) {
        if (gatt == null) return null;
        BluetoothGattService s = gatt.getService(uuid(servico));
        return s == null ? null : s.getCharacteristic(uuid(car));
    }

    private void fecharGatt() {
        fila.clear();
        ocupado = false;
        if (gatt != null) {
            try { gatt.close(); } catch (Exception ignorado) { }
            gatt = null;
        }
    }

    // uma operação GATT de cada vez (o Android ignora a segunda se a primeira ainda não acabou)
    private void enfileirar(Runnable op) {
        fila.add(op);
        if (!ocupado) proximo();
    }
    private void proximo() {
        if (tempoOp != null) main.removeCallbacks(tempoOp);
        Runnable op = fila.poll();
        if (op == null) { ocupado = false; return; }
        ocupado = true;
        tempoOp = this::proximo; // se a bicicleta não responder em 3 s, segue para a próxima
        main.postDelayed(tempoOp, 3000);
        try { op.run(); } catch (Exception e) { main.post(this::proximo); }
    }

    private void ler(final String servico, final String car) {
        enfileirar(() -> {
            BluetoothGattCharacteristic c = caracteristica(servico, car);
            if (c == null || !gatt.readCharacteristic(c)) proximo();
        });
    }
    private void subscrever(final String servico, final String car) {
        enfileirar(() -> {
            BluetoothGattCharacteristic c = caracteristica(servico, car);
            if (c == null) { proximo(); return; }
            gatt.setCharacteristicNotification(c, true);
            BluetoothGattDescriptor d = c.getDescriptor(CCCD);
            if (d == null) { proximo(); return; }
            boolean indicar = (c.getProperties() & BluetoothGattCharacteristic.PROPERTY_INDICATE) != 0
                    && (c.getProperties() & BluetoothGattCharacteristic.PROPERTY_NOTIFY) == 0;
            d.setValue(indicar ? BluetoothGattDescriptor.ENABLE_INDICATION_VALUE : BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE);
            if (!gatt.writeDescriptor(d)) proximo();
        });
    }

    private final BluetoothGattCallback callback = new BluetoothGattCallback() {
        @Override
        public void onConnectionStateChange(BluetoothGatt g, int status, int novo) {
            main.post(() -> {
                if (g != gatt) return;
                if (novo == BluetoothProfile.STATE_CONNECTED) {
                    ligado = true;
                    estado("ligado", null);
                    main.postDelayed(() -> { if (gatt != null) gatt.discoverServices(); }, 400);
                } else if (novo == BluetoothProfile.STATE_DISCONNECTED) {
                    String msg = ligado ? "A bicicleta desligou-se." : "Não foi possível ligar à bicicleta (código " + status + "). Confirma que o Zwift ou outra app não está ligada a ela.";
                    if (!ligado) erro(msg);
                    estado("desligado", msg);
                    ligado = false;
                    fecharGatt();
                }
            });
        }

        @Override
        public void onServicesDiscovered(BluetoothGatt g, int status) {
            main.post(() -> {
                if (g != gatt) return;
                JSONArray servicos = new JSONArray();
                for (BluetoothGattService s : g.getServices()) servicos.put(curto(s.getUuid()));
                String nome = "";
                try { nome = g.getDevice().getName(); } catch (Exception ignorado) { }
                final String nomeF = nome == null ? "" : nome;
                final boolean ftms = g.getService(uuid("1826")) != null;
                final boolean domyos = !ftms && g.getService(uuid(DOMYOS_SERVICO)) != null;
                if (domyos) subscrever(DOMYOS_SERVICO, DOMYOS_AVISOS);
                // serviços padrão do Bluetooth: potência (Cycling Power), velocidade e cadência (CSC) e pulsação
                final boolean potencia = !ftms && !domyos && g.getService(uuid("1818")) != null;
                final boolean cadencia = !ftms && !domyos && g.getService(uuid("1816")) != null;
                final boolean pulso = g.getService(uuid("180d")) != null;
                if (potencia) subscrever("1818", "2a63");
                if (cadencia) subscrever("1816", "2a5b");
                if (pulso) subscrever("180d", "2a37");
                if (ftms) {
                    ler("1826", "2acc");
                    ler("1826", "2ad6");
                    ler("1826", "2ad5");
                    subscrever("1826", "2ad9");
                    subscrever("1826", "2ad2");
                    subscrever("1826", "2acd");
                    subscrever("1826", "2ada");
                }
                enfileirar(() -> {
                    try { emitir(ev("pronto").put("nome", nomeF).put("ftms", ftms).put("domyos", domyos).put("potencia", potencia).put("cadencia", cadencia).put("pulso", pulso).put("servicos", servicos)); } catch (Exception ignorado) { }
                    proximo();
                });
            });
        }

        @Override
        @SuppressWarnings("deprecation")
        public void onCharacteristicRead(BluetoothGatt g, BluetoothGattCharacteristic c, int status) {
            final String car = curto(c.getUuid());
            final byte[] v = c.getValue();
            main.post(() -> {
                if (status == BluetoothGatt.GATT_SUCCESS) {
                    try { emitir(ev("leitura").put("c", car).put("hex", hex(v))); } catch (Exception ignorado) { }
                }
                proximo();
            });
        }

        @Override
        public void onCharacteristicWrite(BluetoothGatt g, BluetoothGattCharacteristic c, int status) {
            main.post(BikeBridge.this::proximo);
        }

        @Override
        public void onDescriptorWrite(BluetoothGatt g, BluetoothGattDescriptor d, int status) {
            main.post(BikeBridge.this::proximo);
        }

        @Override
        @SuppressWarnings("deprecation")
        public void onCharacteristicChanged(BluetoothGatt g, BluetoothGattCharacteristic c) {
            final String car = curto(c.getUuid());
            final byte[] v = c.getValue();
            try { emitir(ev("dados").put("c", car).put("hex", hex(v))); } catch (Exception ignorado) { }
        }
    };

    // ---------------- Chromecast ----------------
    // um treino em curso mantém a app viva com o ecrã bloqueado (ver TreinoService)
    @JavascriptInterface
    public void treino(final boolean ativo) {
        main.post(() -> TreinoService.ligar(atividade.getApplicationContext(), ativo));
    }

    @JavascriptInterface
    public boolean castDisponivel() { return cast != null; }

    // Lista de TVs feita pela própria página (sem as janelas do Android, que fechavam a app):
    // o MediaRouter procura os Chromecasts e a página mostra-os; ao escolher um, o Cast liga-se.
    private MediaRouter router;
    private MediaRouteSelector seletor;
    private final MediaRouter.Callback ouvinteRotas = new MediaRouter.Callback() {
        @Override public void onRouteAdded(MediaRouter r, MediaRouter.RouteInfo rota) { enviarListaTvs(); }
        @Override public void onRouteChanged(MediaRouter r, MediaRouter.RouteInfo rota) { enviarListaTvs(); }
        @Override public void onRouteRemoved(MediaRouter r, MediaRouter.RouteInfo rota) { enviarListaTvs(); }
    };

    private MediaRouteSelector seletorGeral; // qualquer Chromecast (só para diagnóstico)

    private void enviarListaTvs() {
        if (router == null || seletor == null) return;
        JSONArray lista = new JSONArray();
        JSONArray outras = new JSONArray(); // Chromecasts vistos que (ainda) não aceitam a app Pedalada
        for (MediaRouter.RouteInfo rota : router.getRoutes()) {
            if (rota.isDefault() || !rota.isEnabled()) continue;
            try {
                if (rota.matchesSelector(seletor)) lista.put(new JSONObject().put("id", rota.getId()).put("nome", String.valueOf(rota.getName())));
                else if (seletorGeral != null && rota.matchesSelector(seletorGeral)) outras.put(String.valueOf(rota.getName()));
            } catch (Exception ignorado) { }
        }
        try { emitir(ev("tvs").put("lista", lista).put("outras", outras)); } catch (Exception ignorado) { }
    }

    @JavascriptInterface
    public void procurarTvs() {
        main.post(() -> {
            try {
                if (cast == null) { tvErro("O Chromecast não está disponível neste telemóvel (faltam os Serviços do Google Play)."); return; }
                CastSession s = cast.getSessionManager().getCurrentCastSession();
                if (s != null && s.isConnected()) { tv("ligada", s); return; }
                seletor = cast.getMergedSelector();
                if (seletor == null) { tvErro("O Chromecast ainda não está pronto. Tenta daqui a pouco."); return; }
                router = MediaRouter.getInstance(atividade);
                int modo = MediaRouter.CALLBACK_FLAG_REQUEST_DISCOVERY | MediaRouter.CALLBACK_FLAG_PERFORM_ACTIVE_SCAN;
                router.addCallback(seletor, ouvinteRotas, modo);
                try {
                    seletorGeral = new MediaRouteSelector.Builder()
                            .addControlCategory(com.google.android.gms.cast.CastMediaControlIntent.categoryForCast(
                                    com.google.android.gms.cast.CastMediaControlIntent.DEFAULT_MEDIA_RECEIVER_APPLICATION_ID))
                            .build();
                    router.addCallback(seletorGeral, ouvinteRotas, modo);
                } catch (Throwable ignorado) { seletorGeral = null; }
                enviarListaTvs();
            } catch (Throwable t) {
                tvErro("Não foi possível procurar TVs: " + t);
            }
        });
    }

    @JavascriptInterface
    public void pararProcuraTvs() {
        main.post(() -> { try { if (router != null) router.removeCallback(ouvinteRotas); } catch (Throwable ignorado) { } });
    }

    @JavascriptInterface
    public void escolherTvId(final String id) {
        main.post(() -> {
            try {
                if (router == null) return;
                for (MediaRouter.RouteInfo rota : router.getRoutes()) {
                    if (rota.getId().equals(id)) { router.selectRoute(rota); break; }
                }
                router.removeCallback(ouvinteRotas);
            } catch (Throwable t) {
                tvErro("Não foi possível ligar à TV: " + t);
            }
        });
    }

    @JavascriptInterface
    public void desligarTv() {
        main.post(() -> { try { if (cast != null) cast.getSessionManager().endCurrentSession(true); } catch (Throwable ignorado) { } });
    }

    // compatibilidade com a primeira versão da página
    @JavascriptInterface
    public void escolherTv() { procurarTvs(); }

    private void tvErro(String msg) {
        try { emitir(ev("tv").put("estado", "erro").put("msg", msg)); } catch (Exception ignorado) { }
    }

    /** Erro que fechou a app da última vez (guardado pelo MainActivity), para a página mostrar. */
    @JavascriptInterface
    public String ultimoErro() {
        android.content.SharedPreferences sp = atividade.getSharedPreferences("pedalada", Context.MODE_PRIVATE);
        String e = sp.getString("erro", "");
        sp.edit().remove("erro").apply();
        return e;
    }

    @JavascriptInterface
    public void enviarTv(final String json) {
        main.post(() -> {
            if (cast == null) return;
            CastSession s = cast.getSessionManager().getCurrentCastSession();
            if (s != null && s.isConnected()) {
                try { s.sendMessage(NS, json); } catch (Exception ignorado) { }
            }
        });
    }

    private void tv(String est, CastSession s) {
        try {
            JSONObject o = ev("tv").put("estado", est);
            if (s != null && s.getCastDevice() != null) o.put("nome", s.getCastDevice().getFriendlyName());
            emitir(o);
        } catch (Exception ignorado) { }
    }

    void fechar() {
        pararProcuraInterna();
        if (gatt != null) { try { gatt.disconnect(); } catch (Exception ignorado) { } }
        fecharGatt();
        if (cast != null) {
            SessionManager sm = cast.getSessionManager();
            sm.removeSessionManagerListener(ouvinteCast, CastSession.class);
        }
    }
}
