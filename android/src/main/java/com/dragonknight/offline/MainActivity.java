package com.dragonknight.offline;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.ActivityInfo;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebChromeClient;
import android.webkit.ValueCallback;
import android.webkit.JavascriptInterface;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;
import java.util.Locale;

public final class MainActivity extends Activity {
    private static final int PORTRAIT_PICKER = 7401;
    private static final String ASSET_HOST = "appassets.androidplatform.net";
    private static final String GAME_PREFIX = "/game/";
    private static final String START_URL = "https://" + ASSET_HOST + GAME_PREFIX + "mobile.html";
    private WebView game;
    private NearbyGames nearbyGames;
    private HostServer hostServer;
    private final LanClients lan = new LanClients();
    private ValueCallback<Uri[]> portraitPicker;

    @Override protected void onActivityResult(int requestCode,int resultCode,Intent data){
        super.onActivityResult(requestCode,resultCode,data);
        if(requestCode!=PORTRAIT_PICKER)return;
        if(portraitPicker!=null)portraitPicker.onReceiveValue(resultCode==RESULT_OK&&data!=null&&data.getData()!=null?new Uri[]{data.getData()}:null);
        portraitPicker=null;
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        nearbyGames = new NearbyGames(this);
        hostServer = new HostServer(this);
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, this::goBack);
        }
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true);
        }

        game = new WebView(this);
        game.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> callback,WebChromeClient.FileChooserParams params){
                if(portraitPicker!=null)portraitPicker.onReceiveValue(null);
                portraitPicker=callback;
                Intent picker=new Intent(Intent.ACTION_OPEN_DOCUMENT);
                picker.addCategory(Intent.CATEGORY_OPENABLE);picker.setType("image/*");
                startActivityForResult(picker,PORTRAIT_PICKER);
                return true;
            }
        });
        game.setBackgroundColor(Color.rgb(14, 13, 20));
        game.setLongClickable(false);
        game.setHapticFeedbackEnabled(false);
        WebSettings settings = game.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        // Co-op prototype connects to LAN servers over ws://; public servers should use wss://.
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        game.addJavascriptInterface(new GameControls(), "DragonknightNative");
        game.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !isGameUrl(request.getUrl());
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (!isGameUrl(uri) || !"GET".equals(request.getMethod())) return notFound();
                String asset = uri.getPath().substring(GAME_PREFIX.length());
                if (asset.isEmpty() || asset.endsWith("/")) asset += "index.html";
                try {
                    // WebView blocks external requests. Serve only the fixed public release feed.
                    if ("3d/release-history.json".equals(asset)) {
                        byte[] data = Updater.releaseHistory().getBytes(java.nio.charset.StandardCharsets.UTF_8);
                        return new WebResourceResponse("application/json", "UTF-8", new ByteArrayInputStream(data));
                    }
                    String type = mimeType(asset);
                    String encoding = type.startsWith("text/") || "application/json".equals(type)
                        ? "UTF-8" : null;
                    return new WebResourceResponse(type, encoding, getAssets().open(asset));
                } catch (IOException e) {
                    return notFound();
                }
            }
        });

        setContentView(game);
        if (savedInstanceState == null || game.restoreState(savedInstanceState) == null) {
            game.loadUrl(START_URL);
        }
    }

    private final class GameControls {
        @JavascriptInterface
        public void scanNearbyGames() {
            runOnUiThread(nearbyGames::start);
        }

        @JavascriptInterface
        public String nearbyGames() {
            return nearbyGames.results();
        }

        @JavascriptInterface
        public void stopNearbyGames() {
            runOnUiThread(nearbyGames::stop);
        }

        @JavascriptInterface
        public void quit() {
            runOnUiThread(() -> finishAndRemoveTask());
        }

        // The host phone runs a temporary relay; room rules stay in its WebView.
        @JavascriptInterface public int lanConnect(String url) { return lan.connect(url); }
        @JavascriptInterface public String lanPoll(int id) { return lan.poll(id); }
        @JavascriptInterface public void lanSend(int id, String text) { lan.send(id, text); }
        @JavascriptInterface public void lanClose(int id) { lan.close(id); }

        @JavascriptInterface
        public boolean hostGame() {
            return hostServer.start();
        }

        @JavascriptInterface
        public void stopHosting() {
            hostServer.stop();
        }

        @JavascriptInterface
        public String hostStatus() {
            return hostServer.status();
        }

        @JavascriptInterface
        public String pollHost() {
            return hostServer.poll();
        }

        @JavascriptInterface
        public void sendHost(String peer, String text) {
            hostServer.send(peer, text);
        }

        @JavascriptInterface
        public void broadcastHost(String text) {
            hostServer.broadcast(text);
        }

        @JavascriptInterface
        public void closeHostPeer(String peer) {
            hostServer.closePeer(peer);
        }

        @JavascriptInterface
        public void setOrientation(String orientation) {
            if (!"portrait".equals(orientation) && !"landscape".equals(orientation)) return;
            runOnUiThread(() -> setRequestedOrientation("landscape".equals(orientation)
                ? ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE : ActivityInfo.SCREEN_ORIENTATION_PORTRAIT));
        }

        @JavascriptInterface
        public String installedVersion() {
            try {
                android.content.pm.PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
                return info.versionName + "|" + info.versionCode;
            } catch (android.content.pm.PackageManager.NameNotFoundException e) {
                return "";
            }
        }

        @JavascriptInterface
        public void openReleaseWebsite() {
            runOnUiThread(() -> Updater.openReleaseWebsite(MainActivity.this));
        }

        @JavascriptInterface
        public void checkForUpdates(String manifestUrl) {
            if (manifestUrl == null || manifestUrl.isEmpty()) return;
            runOnUiThread(() -> Updater.check(MainActivity.this, manifestUrl));
        }
    }

    private static boolean isGameUrl(Uri uri) {
        String path = uri.getPath();
        return "https".equals(uri.getScheme()) && ASSET_HOST.equals(uri.getHost())
            && uri.getPort() == -1 && path != null && path.startsWith(GAME_PREFIX)
            && !path.contains("..") && !path.contains("\\");
    }

    private static WebResourceResponse notFound() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
            Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }

    private static String mimeType(String path) {
        String extension = path.substring(path.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        switch (extension) {
            case "html": return "text/html";
            case "css": return "text/css";
            case "js": return "text/javascript";
            case "json": return "application/json";
            case "png": return "image/png";
            case "webp": return "image/webp";
            case "woff2": return "font/woff2";
            case "svg": return "image/svg+xml";
            case "jpg": case "jpeg": return "image/jpeg";
            case "glb": return "model/gltf-binary";
            default: return "application/octet-stream";
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (!hasFocus) return;
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController bars = getWindow().getInsetsController();
            if (bars != null) {
                bars.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                bars.hide(WindowInsets.Type.systemBars());
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        }
    }

    @Override
    protected void onPause() {
        nearbyGames.stop();
        game.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        game.onResume();
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        game.saveState(state);
    }

    @Override
    public void onBackPressed() {
        goBack();
    }

    private void goBack() {
        if (game.canGoBack()) game.goBack();
        else finish();
    }

    @Override
    protected void onDestroy() {
        lan.stop();
        hostServer.stop();
        setContentView(new View(this));
        game.destroy();
        super.onDestroy();
    }
}
