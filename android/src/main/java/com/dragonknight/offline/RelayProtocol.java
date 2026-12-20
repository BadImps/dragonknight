package com.dragonknight.offline;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;

/**
 * Minimal RFC 6455 wire format for the phone host relay.
 * Kept free of Android APIs so it can be exercised on a desktop JVM.
 */
final class RelayProtocol {
    static final int MAX_MESSAGE = 65536;
    private static final String GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

    private RelayProtocol() {}

    static String headerBlock(InputStream in) throws IOException {
        StringBuilder text = new StringBuilder();
        int matched = 0;
        while (text.length() < 8192) {
            int b = in.read();
            if (b < 0) return null;
            text.append((char) b);
            matched = (b == (matched % 2 == 0 ? '\r' : '\n')) ? matched + 1 : (b == '\r' ? 1 : 0);
            if (matched == 4) return text.substring(0, text.length() - 4);
        }
        return null;
    }

    /** Answers the opening handshake. Returns false when the request is not a websocket upgrade. */
    static boolean handshake(InputStream in, OutputStream out, String path) throws IOException {
        String request = headerBlock(in);
        if (request == null) return false;
        String[] lines = request.split("\r\n");
        if (lines.length == 0 || !lines[0].equals("GET " + path + " HTTP/1.1")) {
            out.write(("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
            return false;
        }
        String key = null;
        boolean upgrade = false, connection = false, version = false;
        for (int i = 1; i < lines.length; i++) {
            int colon = lines[i].indexOf(':');
            if (colon < 0) continue;
            String name = lines[i].substring(0, colon).trim().toLowerCase();
            String value = lines[i].substring(colon + 1).trim();
            if (name.equals("sec-websocket-key")) key = value;
            else if (name.equals("upgrade")) upgrade = value.equalsIgnoreCase("websocket");
            else if (name.equals("connection")) connection = value.toLowerCase().contains("upgrade");
            else if (name.equals("sec-websocket-version")) version = value.equals("13");
        }
        if (key == null || !upgrade || !connection || !version) {
            out.write(("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n").getBytes(StandardCharsets.US_ASCII));
            return false;
        }
        String accept;
        try {
            MessageDigest sha1 = MessageDigest.getInstance("SHA-1");
            accept = Base64.getEncoder().encodeToString(
                sha1.digest((key + GUID).getBytes(StandardCharsets.US_ASCII)));
        } catch (Exception error) {
            return false;
        }
        out.write(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\n" +
            "Connection: Upgrade\r\nSec-WebSocket-Accept: " + accept + "\r\n\r\n")
            .getBytes(StandardCharsets.US_ASCII));
        out.flush();
        return true;
    }

    /** Reads one complete text message; ping is skipped and close returns null. */
    static String readFrame(InputStream in) throws IOException {
        StringBuilder message = new StringBuilder();
        long total=0;
        for (;;) {
            int first = in.read();
            if (first < 0) return null;
            int second = in.read();
            if (second < 0) return null;
            boolean fin = (first & 0x80) != 0;
            int opcode = first & 0x0f;
            boolean masked = (second & 0x80) != 0;
            long length = second & 0x7f;
            if (length == 126) length = readUnsigned(in, 2);
            else if (length == 127) length = readUnsigned(in, 8);
            if (length < 0 || length > MAX_MESSAGE-total) throw new IOException("Message too large");
            total+=length;
            if (!masked) throw new IOException("Client frames must be masked");
            byte[] mask = new byte[4];
            readFully(in, mask);
            byte[] payload = new byte[(int) length];
            readFully(in, payload);
            for (int i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4];
            if (opcode == 0x8) return null;
            if (opcode == 0x9 || opcode == 0xA) continue;
            if (opcode == 0x1 || opcode == 0x0) {
                message.append(new String(payload, StandardCharsets.UTF_8));
                if (fin) return message.toString();
            } else if (opcode != 0x2) {
                throw new IOException("Unknown opcode " + opcode);
            }
        }
    }

    static void writeText(OutputStream out, byte[] payload) throws IOException {
        out.write(0x81);
        if (payload.length < 126) out.write(payload.length);
        else if (payload.length <= 0xffff) {
            out.write(126);
            out.write(payload.length >>> 8);
            out.write(payload.length & 0xff);
        } else {
            out.write(127);
            long size = payload.length & 0xffffffffL;
            for (int shift = 56; shift >= 0; shift -= 8) out.write((int) (size >>> shift) & 0xff);
        }
        out.write(payload);
        out.flush();
    }

    static long readUnsigned(InputStream in, int bytes) throws IOException {
        long value = 0;
        for (int i = 0; i < bytes; i++) {
            int b = in.read();
            if (b < 0) throw new IOException("Truncated frame");
            value = (value << 8) | b;
        }
        return value;
    }

    static void readFully(InputStream in, byte[] buffer) throws IOException {
        int offset = 0;
        while (offset < buffer.length) {
            int count = in.read(buffer, offset, buffer.length - offset);
            if (count < 0) throw new IOException("Truncated frame");
            offset += count;
        }
    }
}
