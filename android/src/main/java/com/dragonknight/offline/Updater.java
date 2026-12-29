package com.dragonknight.offline;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.drawable.GradientDrawable;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.content.pm.SigningInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.view.Gravity;
import android.view.Window;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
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
    private static final String RELEASES_PAGE = "https://github.com/" + REPO + "/releases/latest";

    static String releaseHistory() throws IOException {
        return readText("https://api.github.com/repos/" + REPO + "/releases?per_page=30", 1048576);
    }

    static void openReleaseWebsite(Activity activity) {
        try {
            activity.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(RELEASES_PAGE)));
        } catch (android.content.ActivityNotFoundException e) {
            toast(activity, "No browser available to open GitHub.");
        }
    }

    static void check(Activity activity, String manifestUrl) {
        if (activity.getPackageName().endsWith(".preview")) {
            toast(activity, "Preview builds update through your private download link.");
            return;
        }
        activity.runOnUiThread(() -> github(activity, ""));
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
                    String assetName=asset.getString("name");
                    if (!assetName.equals("Dragonknight-" + tag + ".apk") && !assetName.equals("dragonknight-android-release.apk")) continue;
                    String digest = asset.optString("digest", "");
                    if (!digest.matches("sha256:[0-9a-fA-F]{64}")) throw new IOException("Missing APK checksum");
                    String address = asset.getString("browser_download_url");
                    activity.runOnUiThread(() -> {
                        AlertDialog prompt = new AlertDialog.Builder(activity)
                            .setTitle("Update available · v" + version)
                            .setMessage("Current version v" + installed + "\nAvailable version v" + version + "\n\nDownload and install this update?")
                            .setNegativeButton("Later", null)
                            .setPositiveButton("Download", (d,w) -> download(activity,address,digest.substring(7),version,token.isEmpty()?null:token))
                            .create();
                        prompt.show();
                        styleDialog(prompt);
                    });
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
        bar.setProgressTintList(ColorStateList.valueOf(0xffffd795));
        bar.setProgressBackgroundTintList(ColorStateList.valueOf(0xff544255));
        LinearLayout content = new LinearLayout(activity);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(activity,22),dp(activity,20),dp(activity,22),dp(activity,18));
        TextView title = new TextView(activity);
        title.setText("Updating Dragonknight · v" + versionName);
        title.setTextColor(0xffffdc9c);
        title.setTextSize(20);
        title.setGravity(Gravity.CENTER_VERTICAL);
        title.setTypeface(null,android.graphics.Typeface.BOLD);
        TextView message = new TextView(activity);
        message.setText("Downloading your update. Keep Dragonknight open until it finishes.");
        message.setTextColor(0xffffefd6);
        message.setTextSize(14);
        message.setPadding(0,dp(activity,8),0,dp(activity,16));
        content.addView(title,new LinearLayout.LayoutParams(-1,-2));
        content.addView(message,new LinearLayout.LayoutParams(-1,-2));
        content.addView(bar,new LinearLayout.LayoutParams(-1,dp(activity,8)));
        final AlertDialog dialog = new AlertDialog.Builder(activity)
            .setView(content).setCancelable(false).create();
        dialog.show();
        styleDialog(dialog);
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

    private static int dp(Context context,int value) {
        return Math.round(value*context.getResources().getDisplayMetrics().density);
    }

    private static void styleDialog(AlertDialog dialog) {
        Window window=dialog.getWindow();
        if(window==null)return;
        android.widget.TextView message=dialog.findViewById(android.R.id.message);
        if(message!=null)message.setTextColor(0xffffefd6);
        for(int id:new int[]{-1,-2,-3}){
            android.widget.Button button=dialog.getButton(id);
            if(button!=null)button.setTextColor(0xffffd795);
        }
        GradientDrawable background=new GradientDrawable();
        background.setColor(0xff211827);
        background.setCornerRadius(dp(dialog.getContext(),18));
        background.setStroke(dp(dialog.getContext(),1),0xffd4aa64);
        window.setBackgroundDrawable(background);
        window.addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);
        WindowManager.LayoutParams attributes=window.getAttributes();
        attributes.dimAmount=.62f;
        window.setAttributes(attributes);
    }

    private static void install(Activity activity, File apk) {
        if (!apk.exists()) {
            toast(activity, "Update file is missing");
            return;
        }
        // The checksum proves the bytes match the release; the signer check proves
        // Android will accept those bytes as an in-place update of this install.
        PackageManager packages = activity.getPackageManager();
        String installedSigner = signerDigest(packages, activity.getPackageName(), false);
        String updateSigner = signerDigest(packages, apk.getAbsolutePath(), true);
        if (installedSigner != null && updateSigner != null && !installedSigner.equals(updateSigner)) {
            showSignerMismatch(activity);
            return;
        }
        if (Build.VERSION.SDK_INT >= 26 && !packages.canRequestPackageInstalls()) {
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

    /** SHA-256 of the APK's signing certificate(s), or null when unavailable. */
    @SuppressWarnings("deprecation")
    private static String signerDigest(PackageManager packages, String target, boolean archive) {
        try {
            int flags = Build.VERSION.SDK_INT >= 28
                ? PackageManager.GET_SIGNING_CERTIFICATES
                : PackageManager.GET_SIGNATURES;
            PackageInfo info = archive
                ? packages.getPackageArchiveInfo(target, flags)
                : packages.getPackageInfo(target, flags);
            if (info == null) return null;
            Signature[] signatures;
            if (Build.VERSION.SDK_INT >= 28) {
                SigningInfo signing = info.signingInfo;
                if (signing == null) return null;
                signatures = signing.getApkContentsSigners();
            } else {
                signatures = info.signatures;
            }
            if (signatures == null || signatures.length == 0) return null;
            MessageDigest sha = MessageDigest.getInstance("SHA-256");
            java.util.TreeSet<String> digests = new java.util.TreeSet<>();
            for (Signature signature : signatures) {
                sha.reset();
                byte[] hash = sha.digest(signature.toByteArray());
                StringBuilder hex = new StringBuilder();
                for (byte value : hash) hex.append(String.format("%02x", value));
                digests.add(hex.toString());
            }
            return String.join(",", digests);
        } catch (Exception unavailable) {
            return null;
        }
    }

    private static void showSignerMismatch(Activity activity) {
        AlertDialog dialog = new AlertDialog.Builder(activity)
            .setTitle("Fresh install required")
            .setMessage("This update was signed with a different key than the installed Dragonknight app, so Android cannot install it in place.\n\n"
                + "Uninstall Dragonknight once, then install the latest APK from the release page. Future updates will install normally. Uninstalling clears local progress.")
            .setPositiveButton("Release page", (d, w) -> activity.startActivity(
                new Intent(Intent.ACTION_VIEW, Uri.parse(RELEASES_PAGE))))
            .setNeutralButton("App settings", (d, w) -> activity.startActivity(
                new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.parse("package:" + activity.getPackageName()))))
            .setNegativeButton("Cancel", null)
            .create();
        dialog.show();
        styleDialog(dialog);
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
