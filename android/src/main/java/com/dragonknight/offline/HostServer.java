package com.dragonknight.offline;

import android.content.Context;
import android.net.nsd.NsdManager;
import android.net.nsd.NsdServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Enumeration;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.Semaphore;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Temporary WebSocket server hosted by the phone that created the group.
 * It only moves text frames; the authoritative room logic runs in the
 * host's WebView (3d/net/host.js), so the co-op simulation has one owner.
 */
final class HostServer {
    static final int PORT = 8787;
    private static final String PATH = "/ws";
    private static final String SERVICE = "_dragonknight._tcp";

    private final Handler main = new Handler(Looper.getMainLooper());
    private final NsdManager nsd;
    private final Map<String, Peer> peers = new ConcurrentHashMap<>();
    private final ArrayBlockingQueue<JSONObject> events = new ArrayBlockingQueue<>(512);
    private final Semaphore seats = new Semaphore(16);
    private final AtomicInteger peerIds = new AtomicInteger();
    private volatile ServerSocket socket;
    private Thread acceptThread;
    private volatile boolean running;
    private volatile String address = "";
    private NsdManager.RegistrationListener registration;

    HostServer(Context context) {
        nsd = context.getSystemService(NsdManager.class);
    }

    synchronized boolean start() {
        if (running) return true;
        try {
            ServerSocket next = new ServerSocket();
            next.setReuseAddress(true);
            next.bind(new InetSocketAddress(PORT));
            socket = next;
        } catch (IOException error) {
            Log.w("Dragonknight", "Could not host on port " + PORT, error);
            return false;
        }
        running = true;
        address = localAddress();
        ServerSocket session = socket;
        acceptThread = new Thread(() -> accept(session), "dragonknight-host");
        acceptThread.setDaemon(true);
        acceptThread.start();
        main.post(() -> { if(socket==session) register(); });
        Log.i("Dragonknight", "Hosting on port " + PORT);
        return true;
    }

    synchronized void stop() {
        running = false;
        main.post(this::unregister);
        try { if (socket != null) socket.close(); } catch (IOException ignored) {}
        socket = null;
        for (Peer peer : peers.values()) peer.close();
        peers.clear();
        events.clear();
        address = "";
    }

    String status() {
        JSONObject out = new JSONObject();
        try {
            out.put("running", running);
            out.put("port", PORT);
            out.put("address", address);
            out.put("peers", peers.size());
        } catch (JSONException ignored) {}
        return out.toString();
    }

    String poll() {
        JSONArray batch = new JSONArray();
        JSONObject event;
        int limit = 512;
        while ((event = events.poll()) != null) {
            batch.put(event);
            if (--limit == 0) break;
        }
        return batch.toString();
    }

    void send(String peerId, String text) {
        Peer peer = peers.get(peerId);
        if (peer != null) peer.send(text);
    }

    void broadcast(String text) {
        for (Peer peer : peers.values()) peer.send(text);
    }

    void closePeer(String peerId) {
        Peer peer = peers.get(peerId);
        if (peer != null) peer.close();
    }

    private void accept(ServerSocket session) {
        while (!session.isClosed()) {
            try {
                Socket client = session.accept();
                if (!client.getInetAddress().isSiteLocalAddress() || !seats.tryAcquire()) {
                    client.close();
                    continue;
                }
                Thread thread = new Thread(() -> read(client,session), "dragonknight-peer");
                thread.setDaemon(true);
                thread.start();
            } catch (IOException error) {
                if (running) Log.w("Dragonknight", "Host accept failed", error);
            }
        }
    }

    private void read(Socket client, ServerSocket session) {
        Peer peer = null;
        try {
            client.setTcpNoDelay(true);
            client.setSoTimeout(5000);
            InputStream in = new BufferedInputStream(client.getInputStream());
            OutputStream out = client.getOutputStream();
            if (!RelayProtocol.handshake(in, out, PATH)) return;
            client.setSoTimeout(0);
            peer = new Peer("p" + peerIds.incrementAndGet(), client, out);
            synchronized(this) {
                if (socket!=session) return;
                peers.put(peer.id, peer);
            }
            peer.startWriter();
            emit(peer.id, "open", null);
            while (session==socket) {
                String message = RelayProtocol.readFrame(in);
                if (message == null) break;
                if (!message.isEmpty()) emit(peer.id, "text", message);
            }
        } catch (IOException error) {
            // Wi-Fi drops surface here; the close event drives reconnection.
        } finally {
            seats.release();
            if (peer != null) {
                peers.remove(peer.id, peer);
                peer.close();
                emit(peer.id, "close", null);
            } else {
                try { client.close(); } catch (IOException ignored) {}
            }
        }
    }

    private void emit(String peer, String kind, String text) {
        JSONObject event = new JSONObject();
        try {
            event.put("peer", peer);
            event.put("kind", kind);
            if (text != null) event.put("text", text);
            if (!events.offer(event)) closePeer(peer);
        } catch (JSONException ignored) {}
    }

    private void register() {
        if (nsd == null) return;
            NsdServiceInfo service = new NsdServiceInfo();
            service.setServiceName(("Dragonknight on " + Build.MODEL).replaceAll("[^A-Za-z0-9 \\-]", "").trim());
            service.setServiceType(SERVICE);
            service.setPort(PORT);
            service.setAttribute("protocol", "1");
            NsdManager.RegistrationListener listener = new NsdManager.RegistrationListener() {
                @Override public void onServiceRegistered(NsdServiceInfo info) {}
                @Override public void onRegistrationFailed(NsdServiceInfo info, int error) {
                    Log.w("Dragonknight", "Nearby hosting unavailable: " + error);
                }
                @Override public void onServiceUnregistered(NsdServiceInfo info) {}
                @Override public void onUnregistrationFailed(NsdServiceInfo info, int error) {}
            };
            registration = listener;
            try {
                nsd.registerService(service, NsdManager.PROTOCOL_DNS_SD, listener);
            } catch (RuntimeException error) {
                Log.w("Dragonknight", "Could not advertise host", error);
            }
    }

    private void unregister() {
        NsdManager.RegistrationListener listener = registration;
        registration = null;
        if (listener == null || nsd == null) return;
        main.post(() -> {
            try { nsd.unregisterService(listener); } catch (RuntimeException ignored) {}
        });
    }

    private static String localAddress() {
        String fallback="127.0.0.1";
        try {
            Enumeration<NetworkInterface> interfaces = NetworkInterface.getNetworkInterfaces();
            for (NetworkInterface network : Collections.list(interfaces)) {
                if (!network.isUp() || network.isLoopback()) continue;
                for (InetAddress inet : Collections.list(network.getInetAddresses())) {
                    if (inet instanceof Inet4Address && inet.isSiteLocalAddress()) {
                        String name=network.getName();
                        if(name.startsWith("ap") || name.startsWith("swlan"))return inet.getHostAddress();
                        if(name.startsWith("wlan") || name.startsWith("wifi") || fallback.equals("127.0.0.1"))
                            fallback=inet.getHostAddress();
                    }
                }
            }
        } catch (Exception ignored) {}
        return fallback;
    }

    private final class Peer {
        final String id;
        final Socket socket;
        final OutputStream out;
        volatile boolean open = true;
        final ArrayBlockingQueue<String> outgoing = new ArrayBlockingQueue<>(24);
        Thread writer;

        Peer(String id, Socket socket, OutputStream out) {
            this.id = id;
            this.socket = socket;
            this.out = out;
        }

        void send(String text) {
            if (open && !outgoing.offer(text)) close();
        }

        void startWriter() {
            writer=new Thread(() -> {
                try {
                    while(open) RelayProtocol.writeText(out,outgoing.take().getBytes(StandardCharsets.UTF_8));
                } catch (IOException | InterruptedException disconnected) {
                    close();
                }
            }, "dragonknight-send");
            writer.start();
        }

        void close() {
            if (!open) return;
            open = false;
            if(writer!=null)writer.interrupt();
            try { socket.close(); } catch (IOException ignored) {}
        }
    }
}
