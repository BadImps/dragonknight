package com.dragonknight.offline;

import org.java_websocket.client.WebSocketClient;
import org.java_websocket.handshake.ServerHandshake;
import org.json.JSONArray;
import java.net.URI;
import java.util.Collections;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ArrayBlockingQueue;

/** Local-only connections for the HTTPS asset WebView, including discovery probes. */
final class LanClients {
    private final Map<Integer, Connection> sockets = new HashMap<>();
    private int next;

    private static final class Connection extends WebSocketClient {
        final ArrayBlockingQueue<String> messages = new ArrayBlockingQueue<>(96);
        volatile boolean opened, ended;

        Connection(URI uri) {
            super(uri, new org.java_websocket.drafts.Draft_6455(), Collections.emptyMap(), 7000);
            setTcpNoDelay(true);
            setConnectionLostTimeout(0); // CoopClient watches the snapshot stream.
        }
        @Override public void onOpen(ServerHandshake response) { opened = true; }
        @Override public void onClose(int code, String reason, boolean remote) { ended = true; }
        @Override public void onError(Exception error) { ended = true; }
        @Override public void onMessage(String message) {
            if (message.length() > 131072 || !messages.offer(message)) close();
        }
    }

    synchronized int connect(String url) {
        if (sockets.size() >= 24 || url == null ||
            !url.matches("ws://(?:10\\.[0-9]{1,3}|192\\.168|172\\.(?:1[6-9]|2[0-9]|3[01]))\\.[0-9]{1,3}\\.[0-9]{1,3}:[0-9]{1,5}/ws")) return 0;
        try {
            URI uri = URI.create(url);
            if (uri.getHost() == null || uri.getPort()<1 || uri.getPort()>65535) return 0;
            Connection socket = new Connection(uri);
            socket.connect();
            sockets.put(++next, socket);
            return next;
        } catch (RuntimeException invalid) { return 0; }
    }

    synchronized String poll(int id) {
        Connection socket = sockets.get(id);
        if (socket == null) return "[3]";
        JSONArray batch = new JSONArray();
        batch.put(socket.ended ? 3 : socket.opened ? 1 : 0);
        String text;
        while ((text = socket.messages.poll()) != null) batch.put(text);
        if (socket.ended) close(id);
        return batch.toString();
    }

    synchronized void send(int id, String text) {
        Connection socket = sockets.get(id);
        if (socket == null || !socket.isOpen() || text == null || text.length()>4096) return;
        try { socket.send(text); } catch (RuntimeException disconnected) { close(id); }
    }

    synchronized void close(int id) {
        Connection socket = sockets.remove(id);
        if (socket != null) socket.close();
    }

    synchronized void stop() {
        for (Connection socket : sockets.values()) socket.close();
        sockets.clear();
    }
}
