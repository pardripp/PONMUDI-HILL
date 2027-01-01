package com.parthipbinu.ponmudi;

import android.app.Activity;
import android.content.Intent;
import android.content.res.AssetManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;
import org.json.JSONObject;

/**
 * Ponmudi as an Android app. The game runs in a full-screen WebView, and every file it asks for is served from inside
 * the app under a private https address, so it works with no internet. The only other address it may reach is the online
 * service named in src/online/service.json, and only for players who use the online part. Everything else is refused.
 */
public class MainActivity extends Activity {
    static final String HOST = "appassets.androidplatform.net";
    static final String HOME = "https://" + HOST + "/index.html?app=android";
    private WebView web;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        web.setBackgroundColor(0xff0d1a14);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);                  // settings and the wildlife log
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setTextZoom(100);                            // a large system font would break the menus
        s.setSupportMultipleWindows(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setGeolocationEnabled(false);
        web.setWebViewClient(new Files(this, getAssets()));
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new Pictures(this), "PonmudiFiles"); // sharing and saving photos and clips
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        setContentView(web);
        fullScreen();
        if (Build.VERSION.SDK_INT >= 33) Back33.listen(this);
        String code = signInCode(getIntent());
        web.loadUrl(code == null ? HOME : HOME + "&code=" + code);
    }

    /** The browser hands the player back after signing in with Google: com.parthipbinu.ponmudi://signin?code=... */
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        String code = signInCode(intent);
        if (code != null && web != null) web.evaluateJavascript("window.ponmudiSignIn && window.ponmudiSignIn('" + code + "')", null);
    }

    /** null if this is not a return from signing in, empty if signing in was cancelled. The game checks the code against its own secret. */
    private String signInCode(Intent intent) {
        Uri u = intent == null ? null : intent.getData();
        if (u == null || !"com.parthipbinu.ponmudi".equals(u.getScheme()) || !"signin".equals(u.getHost())) return null;
        setIntent(new Intent(Intent.ACTION_MAIN)); // use it once, also if Android starts the page again
        String code = u.getQueryParameter("code");
        return code != null && code.matches("[A-Za-z0-9._-]{1,200}") ? code : "";
    }

    /** Hide the status and navigation bars. A swipe from the edge shows them for a moment. */
    @SuppressWarnings("deprecation")
    private void fullScreen() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.hide(WindowInsets.Type.systemBars());
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) fullScreen();
    }

    @Override
    protected void onPause() {
        // The game hears this as the page going out of sight: it pauses the drive and the sound
        if (web != null) { web.onPause(); web.pauseTimers(); }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) { web.resumeTimers(); web.onResume(); }
        fullScreen();
    }

    @Override
    protected void onDestroy() {
        if (web != null) { web.destroy(); web = null; }
        super.onDestroy();
    }

    /** Back pauses the drive, then goes to the menu, then leaves: the game keeps its own history for this */
    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (!backInGame()) super.onBackPressed();
    }

    boolean backInGame() {
        if (web == null || !web.canGoBack()) return false;
        web.goBack();
        return true;
    }

    /** Android 13 and newer: apps made for Android 16 no longer get onBackPressed. In its own class so older phones never load it */
    static final class Back33 implements OnBackInvokedCallback {
        private final MainActivity app;
        private Back33(MainActivity app) { this.app = app; }
        static void listen(MainActivity app) {
            app.getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, new Back33(app));
        }
        @Override public void onBackInvoked() { if (!app.backInGame()) app.finish(); }
    }

    /** If Android stops the game's drawing process (low memory), start again instead of closing */
    void restart() {
        if (web != null) { web.destroy(); web = null; }
        recreate();
    }

    static final class Files extends WebViewClient {
        private final MainActivity app;
        private final AssetManager assets;
        private final String online; // host of the online service, or null if there is none
        private static final Map<String, String> TYPES = new HashMap<String, String>();
        static {
            TYPES.put("html", "text/html"); TYPES.put("js", "text/javascript"); TYPES.put("mjs", "text/javascript");
            TYPES.put("css", "text/css"); TYPES.put("json", "application/json"); TYPES.put("webmanifest", "application/manifest+json");
            TYPES.put("png", "image/png"); TYPES.put("jpg", "image/jpeg"); TYPES.put("webp", "image/webp"); TYPES.put("svg", "image/svg+xml");
            TYPES.put("bin", "application/octet-stream"); TYPES.put("mp3", "audio/mpeg"); TYPES.put("woff2", "font/woff2"); TYPES.put("md", "text/plain");
        }

        Files(MainActivity app, AssetManager assets) { this.app = app; this.assets = assets; this.online = onlineHost(assets); }

        private static String onlineHost(AssetManager assets) {
            try {
                InputStream in = assets.open("www/src/online/service.json");
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] part = new byte[1024];
                for (int n; (n = in.read(part)) > 0; ) out.write(part, 0, n);
                in.close();
                Uri u = Uri.parse(new JSONObject(out.toString("UTF-8")).getString("url"));
                return "https".equals(u.getScheme()) && u.getHost() != null && !u.getHost().isEmpty() ? u.getHost() : null;
            } catch (Exception e) {
                return null;
            }
        }

        private static WebResourceResponse answer(int code, String reason) {
            Map<String, String> h = new HashMap<String, String>();
            h.put("Cache-Control", "no-store");
            return new WebResourceResponse("text/plain", "utf-8", code, reason, h, new ByteArrayInputStream(new byte[0]));
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri u = request.getUrl();
            if (online != null && "https".equals(u.getScheme()) && online.equals(u.getHost())) return null; // let it through
            if (!"https".equals(u.getScheme()) || !HOST.equals(u.getHost())) return answer(403, "Offline game");
            String p = u.getPath();
            if (p == null || p.equals("/") || p.isEmpty()) p = "/index.html";
            if (p.contains("..") || p.contains("//") || p.contains("\\")) return answer(403, "Forbidden");
            int dot = p.lastIndexOf('.');
            String ext = dot < 0 ? "" : p.substring(dot + 1).toLowerCase(java.util.Locale.ROOT);
            String type = TYPES.containsKey(ext) ? TYPES.get(ext) : "application/octet-stream";
            boolean text = type.startsWith("text/") || type.endsWith("json") || type.endsWith("+xml");
            try {
                InputStream in = assets.open("www" + p, AssetManager.ACCESS_STREAMING);
                Map<String, String> h = new HashMap<String, String>();
                h.put("Cache-Control", "no-cache");
                return new WebResourceResponse(type, text ? "utf-8" : null, 200, "OK", h, in);
            } catch (IOException e) {
                return answer(404, "Not found");
            }
        }

        /** Links to other sites open in the phone's browser; the game page itself never leaves the app */
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri u = request.getUrl();
            if ("https".equals(u.getScheme()) && HOST.equals(u.getHost())) return false;
            if (request.hasGesture() && ("https".equals(u.getScheme()) || "http".equals(u.getScheme()))) {
                try { app.startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { /* no browser */ }
            }
            return true;
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            app.restart();
            return true;
        }
    }
}
