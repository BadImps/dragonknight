package com.dragonknight.offline;

import android.content.Context;
import android.net.nsd.NsdManager;
import android.net.nsd.NsdServiceInfo;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.net.Inet4Address;
import java.net.InetAddress;
import java.util.LinkedHashMap;
import java.util.Map;

/** A bounded DNS-SD scan. Android's legacy resolver accepts one request at a time. */
final class NearbyGames {
    private static final String TYPE = "_dragonknight._tcp";
    private static final int LIMIT = 20;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final NsdManager nsd;
    private final Map<String, NsdServiceInfo> pending = new LinkedHashMap<>();
    private final Map<String, JSONObject> results = new LinkedHashMap<>();
    private Scan scan;
    private boolean resolving;
    private volatile String snapshot = "[]";
    private final Runnable timeout = this::stop;

    NearbyGames(Context context) {
        nsd = context.getSystemService(NsdManager.class);
    }

    String results() {
        return snapshot;
    }

    void start() {
        stop();
        results.clear();
        publish();
        if (nsd == null) return;
        scan = new Scan();
        try {
            nsd.discoverServices(TYPE, NsdManager.PROTOCOL_DNS_SD, scan);
            main.postDelayed(timeout, 8000);
        } catch (RuntimeException error) {
            Log.w("Dragonknight", "Could not start nearby discovery", error);
            stop();
        }
    }

    void stop() {
        main.removeCallbacks(timeout);
        Scan previous = scan;
        scan = null;
        pending.clear();
        if (previous != null) previous.cancel();
    }

    private void publish() {
        snapshot = new JSONArray(results.values()).toString();
    }

    private void resolveNext() {
        if (scan == null || resolving || pending.isEmpty()) return;
        String name = pending.keySet().iterator().next();
        NsdServiceInfo service = pending.remove(name);
        Scan current = scan;
        current.resolvingName = name;
        resolving = true;
        try {
            nsd.resolveService(service, new NsdManager.ResolveListener() {
                @Override public void onResolveFailed(NsdServiceInfo info, int error) {
                    main.post(() -> resolved(current, name, null));
                }

                @Override public void onServiceResolved(NsdServiceInfo info) {
                    main.post(() -> resolved(current, name, info));
                }
            });
        } catch (RuntimeException error) {
            resolved(current, name, null);
        }
    }

    private void resolved(Scan current, String name, NsdServiceInfo info) {
        resolving = false;
        boolean stillPresent = name.equals(current.resolvingName);
        current.resolvingName = null;
        if (current == scan && stillPresent && info != null) {
            InetAddress host = info.getHost();
            byte[] protocol = info.getAttributes().get("protocol");
            if (host instanceof Inet4Address && !host.isLoopbackAddress() &&
                    !host.isAnyLocalAddress() && !host.isMulticastAddress() &&
                    protocol != null && protocol.length == 1 && protocol[0] == '1' &&
                    info.getPort() > 0 && info.getPort() <= 65535 && results.size() < LIMIT) {
                try {
                    JSONObject game = new JSONObject();
                    game.put("name", name);
                    game.put("url", "ws://" + host.getHostAddress() + ":" + info.getPort() + "/ws");
                    results.put(name, game);
                    publish();
                } catch (org.json.JSONException error) {
                    Log.w("Dragonknight", "Could not read nearby server", error);
                }
            }
        }
        resolveNext();
    }

    private final class Scan implements NsdManager.DiscoveryListener {
        private boolean started;
        private String resolvingName;

        void cancel() {
            if (!started) return;
            started = false;
            try {
                nsd.stopServiceDiscovery(this);
            } catch (RuntimeException error) {
                Log.w("Dragonknight", "Could not stop nearby discovery", error);
            }
        }

        @Override public void onDiscoveryStarted(String type) {
            main.post(() -> {
                started = true;
                if (scan != this) cancel();
            });
        }

        @Override public void onStartDiscoveryFailed(String type, int error) {
            main.post(() -> { if (scan == this) stop(); });
        }

        @Override public void onDiscoveryStopped(String type) {}
        @Override public void onStopDiscoveryFailed(String type, int error) {
            Log.w("Dragonknight", "Nearby discovery stop failed: " + error);
        }

        @Override public void onServiceFound(NsdServiceInfo info) {
            main.post(() -> {
                String name = info.getServiceName();
                if (scan != this || name.equals(resolvingName) || results.containsKey(name) ||
                        pending.size() >= LIMIT) return;
                pending.put(name, info);
                resolveNext();
            });
        }

        @Override public void onServiceLost(NsdServiceInfo info) {
            main.post(() -> {
                if (scan != this) return;
                String name = info.getServiceName();
                if (name.equals(resolvingName)) resolvingName = null;
                pending.remove(name);
                if (results.remove(name) != null) publish();
            });
        }
    }
}
