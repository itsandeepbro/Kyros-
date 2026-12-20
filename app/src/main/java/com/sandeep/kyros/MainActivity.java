package com.sandeep.kyros;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * Native 4-tab shell: Home, Chat, Study, More.
 * The tabs wrap the local Kyros web app, hide the duplicate in-page tab bar,
 * and expose native hybrid routing, Needle tools, overlay, and permission bridges.
 */
public class MainActivity extends AppCompatActivity {
    private static final String KYROS_UI_URL = "http://127.0.0.1:8765/";
    private static final int REQ_PERMS = 101;

    private static final String[] TAB_NAMES = {"home", "chat", "study", "more"};
    private static final String[] TAB_LABELS = {"Home", "Chat", "Study", "More"};
    private static final String[] TAB_ICONS = {"\u2302", "\u25C9", "\u25A4", "\u22EF"};

    private WebView webView;
    private LinearLayout[] tabItems;
    private TextView[] tabIcons;
    private TextView[] tabLabels;
    private String currentTab = "home";
    private boolean pageReady = false;

    private ConversationProviderRouter providerRouter;
    private NeedleToolRouter toolRouter;
    private CallStateObserver callStateObserver;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestRuntimePermissions();

        providerRouter = new ConversationProviderRouter(this);
        toolRouter = new NeedleToolRouter(this, result -> {
            if (result != null) {
                postNativeResult("tool", result.toJson());
            }
        });
        callStateObserver = new CallStateObserver(this, inCall -> runOnUiThread(() -> {
            KyrosRuntime.setCallActive(inCall);
            if (inCall) {
                if (providerRouter != null) {
                    providerRouter.cancel();
                }
                if (toolRouter != null) {
                    toolRouter.abort("Call interrupted the running task.");
                }
            }
        }));
        callStateObserver.start();

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.parseColor("#07111F"));

        webView = new WebView(this);
        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setCacheMode(WebSettings.LOAD_NO_CACHE);
        ws.setMediaPlaybackRequiresUserGesture(false);
        ws.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);

        webView.addJavascriptInterface(new KyrosNativeBridge(), "KyrosNative");
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                try {
                    if (ContextCompat.checkSelfPermission(MainActivity.this,
                            Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                        request.grant(request.getResources());
                    } else {
                        request.deny();
                    }
                } catch (Exception ignored) {
                    try {
                        request.deny();
                    } catch (Exception ignoredAgain) {
                    }
                }
            }
        });
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                pageReady = true;
                injectNavigationBridge(view);
                view.postDelayed(() -> selectWebTab(currentTab), 450L);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                if (req != null && req.isForMainFrame()) {
                    String offlineHtml = "<html><body style='background:#07111F;color:#F3F7FC;font-family:sans-serif;padding:28px;text-align:center'>"
                            + "<h2 style='color:#20C8F5'>KYROS Server Offline</h2>"
                            + "<p style='color:#91A3B8'>Start Termux backend: <code>kyroswake</code> (or <code>bash ~/start_kyros.sh</code>)</p>"
                            + "<button onclick=\"location.href='" + KYROS_UI_URL + "'\" style='background:#20C8F5;color:#07111F;border:none;padding:12px 20px;border-radius:12px;font-weight:bold'>Retry</button>"
                            + "</body></html>";
                    view.loadDataWithBaseURL(null, offlineHtml, "text/html", "UTF-8", null);
                }
            }
        });
        root.addView(webView, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        View divider = new View(this);
        divider.setBackgroundColor(Color.parseColor("#20324D"));
        root.addView(divider, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, Math.max(1, dp(1))));

        root.addView(buildBottomNav(), new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        setContentView(root);
        setTabUi("home");
        webView.loadUrl(KYROS_UI_URL);

        if (Settings.canDrawOverlays(this)) {
            startOverlayService();
        }
    }

    private LinearLayout buildBottomNav() {
        LinearLayout nav = new LinearLayout(this);
        nav.setOrientation(LinearLayout.HORIZONTAL);
        nav.setBackgroundColor(Color.parseColor("#0D1B2D"));
        nav.setGravity(Gravity.CENTER_VERTICAL);
        nav.setPadding(dp(8), dp(6), dp(8), dp(8));
        nav.setElevation(dp(12));

        tabItems = new LinearLayout[TAB_NAMES.length];
        tabIcons = new TextView[TAB_NAMES.length];
        tabLabels = new TextView[TAB_NAMES.length];

        for (int i = 0; i < TAB_NAMES.length; i++) {
            final String tabName = TAB_NAMES[i];
            LinearLayout item = new LinearLayout(this);
            item.setOrientation(LinearLayout.VERTICAL);
            item.setGravity(Gravity.CENTER);
            item.setClickable(true);
            item.setFocusable(true);
            item.setPadding(dp(4), dp(6), dp(4), dp(6));
            item.setOnClickListener(v -> selectNativeTab(tabName));

            TextView icon = new TextView(this);
            icon.setText(TAB_ICONS[i]);
            icon.setTextSize(19f);
            icon.setGravity(Gravity.CENTER);
            icon.setIncludeFontPadding(false);
            item.addView(icon);

            TextView label = new TextView(this);
            label.setText(TAB_LABELS[i]);
            label.setTextSize(11f);
            label.setTypeface(Typeface.DEFAULT_BOLD);
            label.setGravity(Gravity.CENTER);
            label.setLetterSpacing(0.04f);
            label.setPadding(0, dp(3), 0, 0);
            item.addView(label);

            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                    0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
            lp.setMargins(dp(2), 0, dp(2), 0);
            nav.addView(item, lp);

            tabItems[i] = item;
            tabIcons[i] = icon;
            tabLabels[i] = label;
        }
        return nav;
    }

    private void selectNativeTab(String requested) {
        String name = normalizeTab(requested);
        currentTab = name;
        setTabUi(name);
        selectWebTab(name);
    }

    private void selectWebTab(String name) {
        if (!pageReady || webView == null) {
            return;
        }
        String safe = normalizeTab(name);
        try {
            webView.evaluateJavascript(
                    "window.KyrosSetTab && window.KyrosSetTab('" + safe + "');", null);
        } catch (Exception ignored) {
        }
    }

    private void setTabUi(String requested) {
        String selected = normalizeTab(requested);
        currentTab = selected;
        if (tabItems == null) {
            return;
        }
        for (int i = 0; i < TAB_NAMES.length; i++) {
            boolean active = TAB_NAMES[i].equals(selected);
            GradientDrawable bg = new GradientDrawable();
            bg.setColor(active ? Color.parseColor("#12243A") : Color.TRANSPARENT);
            bg.setCornerRadius(dp(16));
            if (active) {
                bg.setStroke(Math.max(1, dp(1)), Color.parseColor("#20C8F5"));
            }
            tabItems[i].setBackground(bg);
            int color = Color.parseColor(active ? "#20C8F5" : "#91A3B8");
            tabIcons[i].setTextColor(color);
            tabLabels[i].setTextColor(active ? Color.parseColor("#F3F7FC") : color);
        }
    }

    private String normalizeTab(String raw) {
        if (raw != null) {
            for (String name : TAB_NAMES) {
                if (name.equalsIgnoreCase(raw.trim())) {
                    return name;
                }
            }
        }
        return "home";
    }

    private void injectNavigationBridge(WebView view) {
        String js = "(function(){"
                + "var id='kyros-native-nav-css';"
                + "if(!document.getElementById(id)){"
                + "var s=document.createElement('style');s.id=id;"
                + "s.textContent='.tabbar-wrap{display:none!important}"
                + ".screen{padding-bottom:24px!important}"
                + ".screen.chat-screen{padding-bottom:12px!important}';"
                + "document.head.appendChild(s);}"
                + "window.KyrosSetTab=function(tab){"
                + "var b=document.querySelector('.tab[data-tab=\"'+tab+'\"]');"
                + "if(b){b.click();return;}"
                + "document.querySelectorAll('[data-screen]').forEach(function(s){"
                + "s.classList.toggle('active',s.id==='screen-'+tab);});"
                + "if(window.KyrosNative&&KyrosNative.notifyTab){KyrosNative.notifyTab(tab);}};"
                + "if(!window.__kyrosNavObserver){window.__kyrosNavObserver=true;"
                + "var last='';"
                + "var sync=function(){"
                + "var a=document.querySelector('[data-screen].active');"
                + "if(!a)return;"
                + "var n=a.id.replace('screen-','');"
                + "if(n!==last){last=n;"
                + "if(window.KyrosNative&&KyrosNative.notifyTab){KyrosNative.notifyTab(n);}}};"
                + "var ob=new MutationObserver(sync);"
                + "document.querySelectorAll('[data-screen]').forEach(function(s){"
                + "ob.observe(s,{attributes:true,attributeFilter:['class']});});"
                + "setTimeout(sync,300);}"
                + "})();";
        try {
            view.evaluateJavascript(js, null);
        } catch (Exception ignored) {
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (Settings.canDrawOverlays(this)) {
            startOverlayService();
        }
    }

    @Override
    protected void onDestroy() {
        if (callStateObserver != null) {
            callStateObserver.stop();
        }
        if (toolRouter != null) {
            toolRouter.shutdown();
        }
        if (providerRouter != null) {
            providerRouter.shutdown();
        }
        if (webView != null) {
            try {
                webView.removeJavascriptInterface("KyrosNative");
                webView.destroy();
            } catch (Exception ignored) {
            }
            webView = null;
        }
        super.onDestroy();
    }

    private void requestRuntimePermissions() {
        List<String> needed = new ArrayList<>();
        addIfMissing(needed, Manifest.permission.RECORD_AUDIO);
        addIfMissing(needed, Manifest.permission.READ_CONTACTS);
        addIfMissing(needed, Manifest.permission.READ_PHONE_STATE);
        addIfMissing(needed, Manifest.permission.CALL_PHONE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            addIfMissing(needed, Manifest.permission.POST_NOTIFICATIONS);
        }
        if (!needed.isEmpty()) {
            ActivityCompat.requestPermissions(this, needed.toArray(new String[0]), REQ_PERMS);
        }
    }

    private void addIfMissing(List<String> list, String permission) {
        if (ContextCompat.checkSelfPermission(this, permission)
                != PackageManager.PERMISSION_GRANTED) {
            list.add(permission);
        }
    }

    private void startOverlayService() {
        Intent svc = new Intent(this, KyrosOverlayService.class);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            startForegroundService(svc);
        } else {
            startService(svc);
        }
    }

    private void askNative(String message) {
        final String clean = message == null ? "" : message.trim();
        if (clean.isEmpty()) {
            return;
        }
        if (KyrosRuntime.isCallActive()) {
            JSONObject payload = new JSONObject();
            try {
                payload.put("ok", false);
                payload.put("error", "Muted during an active or ringing call.");
            } catch (Exception ignored) {
            }
            postNativeResult("chat", payload);
            return;
        }
        providerRouter.ask(clean, new ArrayList<>(), result ->
                postNativeResult("chat", result == null ? new JSONObject() : result.toJson()));
    }

    private void submitPrompt(String message) {
        final String clean = message == null ? "" : message.trim();
        if (clean.isEmpty()) {
            return;
        }
        if (toolRouter.matchesDeviceAction(clean)) {
            KyrosRuntime.setOrbState(OrbState.EXECUTING);
            toolRouter.routeInstruction(clean, result ->
                    postNativeResult("tool", result == null ? new JSONObject() : result.toJson()));
            return;
        }
        askNative(clean);
    }

    private void routeNativeTool(String tool, String argsJson, boolean confirmed) {
        JSONObject args = new JSONObject();
        try {
            if (!TextUtils.isEmpty(argsJson)) {
                args = new JSONObject(argsJson);
            }
        } catch (Exception ignored) {
        }
        toolRouter.executeTool(tool, args, confirmed, result ->
                postNativeResult("tool", result == null ? new JSONObject() : result.toJson()));
    }

    private void postNativeResult(String kind, JSONObject payload) {
        runOnUiThread(() -> {
            if (webView == null || payload == null) {
                return;
            }
            try {
                JSONObject envelope = new JSONObject();
                envelope.put("kind", kind);
                envelope.put("payload", payload);
                String js = "window.KyrosNativeResult && window.KyrosNativeResult("
                        + JSONObject.quote(envelope.toString()) + ");";
                webView.evaluateJavascript(js, null);
            } catch (Exception ignored) {
            }
        });
    }

    private int dp(float value) {
        return (int) (value * getResources().getDisplayMetrics().density);
    }

    public class KyrosNativeBridge {
        @JavascriptInterface
        public boolean canDrawOverlays() {
            return Settings.canDrawOverlays(MainActivity.this);
        }

        @JavascriptInterface
        public void requestOverlayPermission() {
            runOnUiThread(() -> {
                if (!Settings.canDrawOverlays(MainActivity.this)) {
                    Intent i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                            Uri.parse("package:" + getPackageName()));
                    startActivity(i);
                } else {
                    startOverlayService();
                }
            });
        }

        @JavascriptInterface
        public void openOverlaySettings() {
            requestOverlayPermission();
        }

        @JavascriptInterface
        public void openAccessibilitySettings() {
            runOnUiThread(() -> startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS)));
        }

        @JavascriptInterface
        public void openPopup() {
            runOnUiThread(() -> {
                Intent i = new Intent(MainActivity.this, KyrosPopupActivity.class);
                i.putExtra("wake", true);
                startActivity(i);
            });
        }

        @JavascriptInterface
        public void startOverlay() {
            runOnUiThread(() -> {
                if (Settings.canDrawOverlays(MainActivity.this)) {
                    startOverlayService();
                } else {
                    Intent i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                            Uri.parse("package:" + getPackageName()));
                    startActivity(i);
                }
            });
        }

        @JavascriptInterface
        public void stopOverlay() {
            runOnUiThread(() -> stopService(new Intent(MainActivity.this, KyrosOverlayService.class)));
        }

        @JavascriptInterface
        public void notifyTab(String tab) {
            runOnUiThread(() -> {
                String clean = normalizeTab(tab);
                if (!clean.equals(currentTab)) {
                    setTabUi(clean);
                }
            });
        }

        @JavascriptInterface
        public void askNative(String message) {
            runOnUiThread(() -> MainActivity.this.askNative(message));
        }

        @JavascriptInterface
        public void ask(String message) {
            runOnUiThread(() -> MainActivity.this.askNative(message));
        }

        @JavascriptInterface
        public void submitPrompt(String message) {
            runOnUiThread(() -> MainActivity.this.submitPrompt(message));
        }

        @JavascriptInterface
        public void routeTool(String tool, String argsJson, boolean confirmed) {
            runOnUiThread(() -> routeNativeTool(tool, argsJson, confirmed));
        }

        @JavascriptInterface
        public void routeInstruction(String instruction) {
            runOnUiThread(() -> {
                KyrosRuntime.setOrbState(OrbState.EXECUTING);
                toolRouter.routeInstruction(instruction, result ->
                        postNativeResult("tool", result == null ? new JSONObject() : result.toJson()));
            });
        }

        @JavascriptInterface
        public void confirmPending(String id, boolean approved) {
            runOnUiThread(() -> toolRouter.confirmPending(id, approved, result ->
                    postNativeResult("tool", result == null ? new JSONObject() : result.toJson())));
        }

        @JavascriptInterface
        public void abortTools() {
            runOnUiThread(() -> toolRouter.abort("User aborted tools."));
        }

        @JavascriptInterface
        public String getOrbState() {
            return KyrosRuntime.getOrbState().label();
        }

        @JavascriptInterface
        public boolean isCallActive() {
            return KyrosRuntime.isCallActive();
        }

        @JavascriptInterface
        public String getProviderConfig() {
            return providerRouter.configurationJson().toString();
        }

        @JavascriptInterface
        public void setProviderMode(String mode, String preferredProvider) {
            runOnUiThread(() -> {
                KyrosPrefs.setProviderMode(MainActivity.this, mode);
                KyrosPrefs.setPreferredProvider(MainActivity.this, preferredProvider);
            });
        }

        @JavascriptInterface
        public void configureProvider(String mode, String preferredProvider,
                                      String geminiKey, String geminiModel, String geminiEndpoint,
                                      String offlineEndpoint, String offlineTunnelUrl,
                                      String offlineModel, String offlineApiKey, String backendUrl) {
            runOnUiThread(() -> {
                KyrosPrefs.setProviderMode(MainActivity.this, mode);
                KyrosPrefs.setPreferredProvider(MainActivity.this, preferredProvider);
                KyrosPrefs.setGeminiApiKey(MainActivity.this, geminiKey);
                KyrosPrefs.setGeminiModel(MainActivity.this, geminiModel);
                KyrosPrefs.setGeminiEndpoint(MainActivity.this, geminiEndpoint);
                KyrosPrefs.setOfflineEndpoint(MainActivity.this, offlineEndpoint);
                KyrosPrefs.setOfflineTunnelUrl(MainActivity.this, offlineTunnelUrl);
                KyrosPrefs.setOfflineModel(MainActivity.this, offlineModel);
                KyrosPrefs.setOfflineApiKey(MainActivity.this, offlineApiKey);
                KyrosPrefs.setBackendUrl(MainActivity.this, backendUrl);
            });
        }

        @JavascriptInterface
        public void setConfirmationGates(boolean callConfirmation, boolean messagingConfirmation) {
            runOnUiThread(() -> {
                KyrosPrefs.setCallConfirmationEnabled(MainActivity.this, callConfirmation);
                KyrosPrefs.setMessagingConfirmationEnabled(MainActivity.this, messagingConfirmation);
            });
        }
    }
}
