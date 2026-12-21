package com.dragonknight.offline;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.widget.ProgressBar;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

/**
 * In-app APK updater: reads a small manifest, downloads the APK, verifies its
 * checksum and hands it to the Android package installer. Android always shows
 * its own confirmation before an app is replaced; an ordinary app cannot skip it.
 */
final class Updater {
    private static final int CONNECT_TIMEOUT = 8000;
    private static final int READ_TIMEOUT = 30000;

    private Updater() {}

    private static final String REPO = "BadImps/dragonknight";
    private static final String API = "https://api.github.com/repos/" + REPO + "/releases/";

    static void check(Activity activity, String manifestUrl) {
        if (activity.getPackageName().endsWith(".preview")) {
            toast(activity, "Preview builds update through your private download link.");
            return;
        }
        activity.runOnUiThread(() -> new AlertDialog.Builder(activity)
            .setTitle("Check for updates")
            .setItems(new String[]{"GitHub release", "Open GitHub in browser", "Local server"}, (dialog, index) -> {
                if (index == 0) github(activity, "");
                else if (index == 1) {
                    try {
                        activity.startActivity(new Intent(Intent.ACTION_VIEW,
                            Uri.parse("https://github.com/" + REPO + "/releases/latest")));
                    } catch (Exception e) { toast(activity, "Could not open GitHub"); }
                } else local(activity, manifestUrl);
            }).show());
    }

    private static void requestAccess(Activity activity) {
        android.widget.EditText field = new android.widget.EditText(activity);
        field.setHint("Read-only GitHub token");
        field.setInputType(android.text.InputType.TYPE_CLASS_TEXT |
            android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD);
        field.setSaveEnabled(false);
        field.setImportantForAutofill(android.view.View.IMPORTANT_FOR_AUTOFILL_NO);
        new AlertDialog.Builder(activity).setTitle("Private GitHub release")
            .setMessage("Use a token with read access to repository contents for " + REPO +
                ". It is used for this update only. You can also open GitHub in your browser.")
            .setView(field).setNegativeButton("Cancel", null)
            .setPositiveButton("Check", (dialog, which) -> {
                String token = field.getText().toString().trim();
                field.setText("");
                if (!token.isEmpty()) github(activity, token);
            }).show();
    }

    private static HttpURLConnection githubConnection(String address, String token, boolean binary)
            throws IOException {
        if (!address.startsWith(API)) throw new IOException("Unexpected release URL");
        HttpURLConnection c = (HttpURLConnection)new URL(address).openConnection();
        c.setInstanceFollowRedirects(false);
        c.setConnectTimeout(CONNECT_TIMEOUT);
        c.setReadTimeout(READ_TIMEOUT);
        c.setRequestProperty("Accept", binary ? "application/octet-stream" : "application/vnd.github+json");
        if (!token.isEmpty()) c.setRequestProperty("Authorization", "Bearer " + token);
        return c;
    }

    private static void github(Activity activity, String token) {
        toast(activity, "Checking GitHub…");
        new Thread(() -> {
            try {
                HttpURLConnection c = githubConnection(API + "latest", token, false);
                JSONObject release;
                try {
                    int code = c.getResponseCode();
                    if ((code == 404 || code == 401 || code == 403) && token.isEmpty()) {
                        activity.runOnUiThread(() -> requestAccess(activity));
                        return;
                    }
                    if (code != 200) throw new IOException("GitHub returned HTTP " + code);
                    release = new JSONObject(readResponse(c, 1024 * 1024));
                } finally { c.disconnect(); }
                String tag = release.getString("tag_name");
                String version = tag.replaceFirst("^v", "");
                String installed = activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0).versionName;
                if (!newer(version, installed)) {
                    toast(activity, "Dragonknight is up to date (v" + installed + ")");
                    return;
                }
                org.json.JSONArray assets = release.getJSONArray("assets");
                for (int i=0; i<assets.length(); i++) {
                    JSONObject asset = assets.getJSONObject(i);
                    if (!asset.getString("name").equals("Dragonknight-" + tag + ".apk")) continue;
                    String digest = asset.optString("digest", "");
                    if (!digest.matches("sha256:[0-9a-fA-F]{64}")) throw new IOException("Missing APK checksum");
                    String address = API + "assets/" + asset.getLong("id");
                    activity.runOnUiThread(() -> new AlertDialog.Builder(activity)
                        .setTitle("Dragonknight v" + version)
                        .setMessage("Download this release from GitHub?")
                        .setNegativeButton("Later", null)
                        .setPositiveButton("Download", (d,w) -> download(activity,address,digest.substring(7),version,token))
                        .show());
                    return;
                }
                throw new IOException("No production APK attached to " + tag);
            } catch (Exception e) { toast(activity, "GitHub update failed: " + e.getMessage()); }
        }).start();
    }

    private static boolean newer(String remote, String installed) throws IOException {
        String[] a = remote.split("[.]"), b = installed.split("[.]");
        if (a.length != 3 || b.length != 3) throw new IOException("Invalid release version");
        for (int i=0; i<3; i++) {
            int cmp = Integer.compare(Integer.parseInt(a[i]),Integer.parseInt(b[i]));
            if (cmp != 0) return cmp > 0;
        }
        return false;
    }

    private static void local(Activity activity, String manifestUrl) {
        if (activity.getPackageName().endsWith(".preview")) {
            toast(activity, "Preview builds update through your private download link.");
            return;
        }
        final Handler main = new Handler(Looper.getMainLooper());
        new Thread(() -> {
            try {
                JSONObject manifest = new JSONObject(readText(manifestUrl, 64 * 1024));
                int remoteCode = manifest.optInt("versionCode", 0);
                String remoteName = manifest.optString("versionName", "?");
                String apk = manifest.optString("apk", "");
                String sha256 = manifest.optString("sha256", "");
                PackageInfo installed = activity.getPackageManager()
                    .getPackageInfo(activity.getPackageName(), 0);
                long installedCode = Build.VERSION.SDK_INT >= 28
                    ? installed.getLongVersionCode() : installed.versionCode;
                if (remoteCode <= installedCode) {
                    final String current = String.valueOf(installed.versionName);
                    main.post(() -> toast(activity, "Dragonknight is up to date (v" + current + ")"));
                    return;
                }
                if (apk.isEmpty()) {
                    main.post(() -> toast(activity, "A new version exists but no APK is published yet"));
                    return;
                }
                String apkUrl = new URL(new URL(manifestUrl), apk).toString();
                main.post(() -> new AlertDialog.Builder(activity)
                    .setTitle("Update available")
                    .setMessage("Dragonknight v" + remoteName + " is ready. Download and install it now?")
                    .setPositiveButton("Download", (dialog, which) -> download(activity, apkUrl, sha256, remoteName, null))
                    .setNegativeButton("Later", null)
                    .show());
            } catch (Exception error) {
                main.post(() -> toast(activity, "Update check failed: " + error.getMessage()));
            }
        }).start();
    }

    private static void download(Activity activity, String apkUrl, String sha256, String versionName, String token) {
        final Handler main = new Handler(Looper.getMainLooper());
        final ProgressBar bar = new ProgressBar(activity, null, android.R.attr.progressBarStyleHorizontal);
        bar.setMax(100);
        final AlertDialog dialog = new AlertDialog.Builder(activity)
            .setTitle("Downloading v" + versionName)
            .setMessage("Keep Dragonknight open until the download finishes.")
            .setView(bar)
            .setCancelable(false)
            .show();
        new Thread(() -> {
            File target = new File(activity.getCacheDir(), UpdateProvider.APK_NAME);
            try {
                HttpURLConnection connection;
                if (token == null) connection = (HttpURLConnection)new URL(apkUrl).openConnection();
                else {
                    connection = githubConnection(apkUrl,token,true);
                    int response = connection.getResponseCode();
                    if (response == 302) {
                        String redirect = connection.getHeaderField("Location");
                        connection.disconnect();
                        if (redirect == null || !redirect.startsWith("https://")) throw new IOException("Invalid asset redirect");
                        // The signed asset URL needs no GitHub credentials.
                        connection = (HttpURLConnection)new URL(redirect).openConnection();
                    } else if (response != 200) {
                        connection.disconnect();
                        throw new IOException("GitHub download returned HTTP " + response);
                    }
                }
                connection.setConnectTimeout(CONNECT_TIMEOUT);
                connection.setReadTimeout(READ_TIMEOUT);
                int total = connection.getContentLength();
                try (InputStream in = connection.getInputStream();
                     OutputStream out = new FileOutputStream(target)) {
                    byte[] buffer = new byte[64 * 1024];
                    long copied = 0;
                    int read, lastPercent = -1;
                    while ((read = in.read(buffer)) != -1) {
                        out.write(buffer, 0, read);
                        copied += read;
                        if (total > 0) {
                            int percent = (int) (copied * 100 / total);
                            if (percent != lastPercent) {
                                lastPercent = percent;
                                final int value = percent;
                                main.post(() -> bar.setProgress(value));
                            }
                        }
                    }
                } finally {
                    connection.disconnect();
                }
                if (!sha256.isEmpty() && !sha256.equalsIgnoreCase(sha256(target))) {
                    throw new IOException("Downloaded APK failed its checksum");
                }
                main.post(() -> { dialog.dismiss(); install(activity, target); });
            } catch (Exception error) {
                main.post(() -> {
                    dialog.dismiss();
                    toast(activity, "Update failed: " + error.getMessage());
                });
            }
        }).start();
    }

    private static void install(Activity activity, File apk) {
        if (!apk.exists()) {
            toast(activity, "Update file is missing");
            return;
        }
        if (Build.VERSION.SDK_INT >= 26 && !activity.getPackageManager().canRequestPackageInstalls()) {
            new AlertDialog.Builder(activity)
                .setTitle("Allow installs")
                .setMessage("Android needs permission to install this update. Enable \"Install unknown apps\" for Dragonknight, then try again.")
                .setPositiveButton("Open settings", (dialog, which) -> activity.startActivity(
                    new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + activity.getPackageName()))))
                .setNegativeButton("Cancel", null)
                .show();
            return;
        }
        Uri uri = new Uri.Builder()
            .scheme("content")
            .authority(UpdateProvider.AUTHORITY)
            .appendPath(UpdateProvider.APK_NAME)
            .build();
        Intent intent = new Intent(Intent.ACTION_VIEW)
            .setDataAndType(uri, "application/vnd.android.package-archive")
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            activity.startActivity(intent);
            toast(activity, "Confirm the update in the installer");
        } catch (Exception error) {
            toast(activity, "Install failed: " + error.getMessage());
        }
    }

    private static String readText(String address, int limit) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        connection.setConnectTimeout(CONNECT_TIMEOUT);
        connection.setReadTimeout(CONNECT_TIMEOUT);
        return readResponse(connection,limit);
    }

    private static String readResponse(HttpURLConnection connection,int limit) throws IOException {
        try (InputStream in = connection.getInputStream()) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[4096];
            int read;
            while ((read = in.read(buffer)) != -1) {
                out.write(buffer, 0, read);
                if (out.size() > limit) throw new IOException("Update manifest is too large");
            }
            return out.toString("UTF-8");
        } finally {
            connection.disconnect();
        }
    }

    private static String sha256(File file) throws Exception {
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new FileInputStream(file)) {
            byte[] buffer = new byte[64 * 1024];
            int read;
            while ((read = in.read(buffer)) != -1) digest.update(buffer, 0, read);
        }
        StringBuilder hex = new StringBuilder();
        for (byte b : digest.digest()) hex.append(String.format("%02x", b));
        return hex.toString();
    }

    private static void toast(Activity activity, String message) {
        activity.runOnUiThread(() ->
            Toast.makeText(activity, message, Toast.LENGTH_LONG).show());
    }
}
