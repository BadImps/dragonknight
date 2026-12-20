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

    static void check(Activity activity, String manifestUrl) {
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
                    .setPositiveButton("Download", (dialog, which) -> download(activity, apkUrl, sha256, remoteName))
                    .setNegativeButton("Later", null)
                    .show());
            } catch (Exception error) {
                main.post(() -> toast(activity, "Update check failed: " + error.getMessage()));
            }
        }).start();
    }

    private static void download(Activity activity, String apkUrl, String sha256, String versionName) {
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
                HttpURLConnection connection = (HttpURLConnection) new URL(apkUrl).openConnection();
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
