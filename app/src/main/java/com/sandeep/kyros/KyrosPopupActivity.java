package com.sandeep.kyros;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import org.json.JSONObject;

/**
 * Fallback compact / big / hands-free Midnight Glass card shown when overlay
 * permission is unavailable or the foreground overlay service cannot start.
 * Loads http://127.0.0.1:8765/kyros_popup.html?wake=1 and shares the native
 * hybrid provider + Needle tool bridges.
 */
public class KyrosPopupActivity extends Activity {
    private static final String BASE_POPUP_URL = "http://127.0.0.1:8765/kyros_popup.html";
    private static final String WAKE_POPUP_URL = "http://127.0.0.1:8765/kyros_popup.html?mode=small&wake=1";
    private String currentMode = "mini";
    private int compactHeightPx = 0;
    private FrameLayout scrim;
    private WebView webView;
    private FrameLayout card;
    private DisplayMetrics dm;
    private ConversationProviderRouter providerRouter;
    private NeedleToolRouter toolRouter;
    private CallStateObserver callStateObserver;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (getWindow() != null) {
            getWindow().setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
        }
        dm = getResources().getDisplayMetrics();

        providerRouter = new ConversationProviderRouter(this);
        toolRouter = new NeedleToolRouter(this, result -> {
            if (result != null) {
                deliverNativeResult("tool", result.toJson());
            }
        });
        callStateObserver = new CallStateObserver(this, inCall -> runOnUiThread(() -> {
            KyrosRuntime.setCallActive(inCall);
            if (inCall) {
                providerRouter.cancel();
                toolRouter.abort("Call interrupted the running task.");
            }
        }));
        callStateObserver.start();

        scrim = new FrameLayout(this);
        scrim.setBackgroundColor(Color.argb(65, 7, 17, 31));
        scrim.setOnClickListener(v -> finish());

        card = new FrameLayout(this);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.parseColor("#0D1B2D"));
        bg.setCornerRadius(dp(20));
        bg.setStroke(Math.max(1, dp(2)), Color.parseColor("#20C8F5"));
        card.setBackground(bg);
        card.setClipToOutline(true);
        card.setOnClickListener(v -> {
            // Keep touches inside the card from dismissing it.
        });

        String mode = getIntent() != null ? getIntent().getStringExtra("mode") : "small";
        currentMode = (mode == null || mode.trim().isEmpty()) ? "mini" : mode.trim().toLowerCase();
        applyCardSize(currentMode);

        webView = new WebView(this);
        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setCacheMode(WebSettings.LOAD_NO_CACHE);
        ws.setMediaPlaybackRequiresUserGesture(false);
        ws.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        webView.setBackgroundColor(Color.TRANSPARENT);
        webView.addJavascriptInterface(new PopupBridge(), "KyrosNative");
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                try {
                    if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO)
                            == android.content.pm.PackageManager.PERMISSION_GRANTED) {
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
                KyrosWebBridge.install(view);
            }
        });
        webView.loadUrl(buildUrl(mode));

        FrameLayout.LayoutParams webLp = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT);
        card.addView(webView, webLp);
        scrim.addView(card);
        setContentView(scrim);
    }

    private String buildUrl(String mode) {
        String clean = mode == null ? "mini" : mode.trim().toLowerCase();
        if ("big".equals(clean)) {
            return BASE_POPUP_URL + "?mode=big&big=1&wake=1";
        }
        if ("3d".equals(clean)) {
            return BASE_POPUP_URL + "?mode=3d&big=1&wake=1";
        }
        if ("small".equals(clean) || "stop_touch".equals(clean)) {
            return BASE_POPUP_URL + "?mode=small&wake=1";
        }
        return WAKE_POPUP_URL;
    }

    private int maxCompactPx() {
        return Math.min(dp(292), Math.max(dp(210), (int) (dm.heightPixels * 0.40f)));
    }

    private void applyCardSize(String mode) {
        if (card == null || dm == null) {
            return;
        }
        String clean = (mode == null || mode.trim().isEmpty()) ? "mini" : mode.trim().toLowerCase();
        currentMode = clean;
        int widthPx = Math.max(dp(280), dm.widthPixels - dp(20));
        int heightPx = compactHeightPx > 0
                ? Math.max(dp(150), Math.min(compactHeightPx, maxCompactPx()))
                : Math.min(dp(250), maxCompactPx());
        boolean isBig = "big".equals(clean) || "3d".equals(clean);
        boolean isSmall = "small".equals(clean) || "stop_touch".equals(clean);
        if (isBig) {
            widthPx = (int) (dm.widthPixels * 0.95f);
            heightPx = (int) (dm.heightPixels * 0.86f);
        } else if (isSmall) {
            widthPx = Math.min(dp(280), dm.widthPixels - dp(20));
            heightPx = dp(52);
        }
        if (scrim != null) {
            scrim.setBackgroundColor((isSmall || !isBig) ? Color.TRANSPARENT : Color.argb(65, 7, 17, 31));
        }
        if (getWindow() != null) {
            if (isSmall || !isBig) {
                getWindow().addFlags(WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL);
            } else {
                getWindow().clearFlags(WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL);
            }
        }
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(widthPx, heightPx);
        lp.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
        lp.bottomMargin = dp(12);
        card.setLayoutParams(lp);
    }

    private int dp(float value) {
        return (int) (value * dm.density);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        String mode = intent != null ? intent.getStringExtra("mode") : "mini";
        currentMode = (mode == null || mode.trim().isEmpty()) ? "mini" : mode.trim().toLowerCase();
        compactHeightPx = 0;
        applyCardSize(currentMode);
        if (webView != null) {
            webView.loadUrl(buildUrl(currentMode));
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
                webView.destroy();
            } catch (Exception ignored) {
            }
            webView = null;
        }
        super.onDestroy();
    }

    private void askProvider(String message) {
        if (KyrosRuntime.isCallActive()) {
            JSONObject payload = new JSONObject();
            try {
                payload.put("ok", false);
                payload.put("error", "Muted during call.");
            } catch (Exception ignored) {
            }
            deliverNativeResult("chat", payload);
            return;
        }
        providerRouter.ask(message, new java.util.ArrayList<>(), result ->
                deliverNativeResult("chat", result == null ? new JSONObject() : result.toJson()));
    }

    private void submitPrompt(String message) {
        String clean = message == null ? "" : message.trim();
        if (clean.isEmpty()) {
            return;
        }
        if (toolRouter.matchesDeviceAction(clean)) {
            KyrosRuntime.setOrbState(OrbState.EXECUTING);
            toolRouter.routeInstruction(clean, result ->
                    deliverNativeResult("tool", result == null ? new JSONObject() : result.toJson()));
            return;
        }
        askProvider(clean);
    }

    private void routeNativeTool(String tool, String argsJson, boolean confirmed) {
        JSONObject args = new JSONObject();
        try {
            if (argsJson != null && !argsJson.trim().isEmpty()) {
                args = new JSONObject(argsJson);
            }
        } catch (Exception ignored) {
        }
        toolRouter.executeTool(tool, args, confirmed, result ->
                deliverNativeResult("tool", result == null ? new JSONObject() : result.toJson()));
    }

    private void deliverNativeResult(String kind, JSONObject payload) {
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

    public class PopupBridge {
        @JavascriptInterface
        public void closePopup() {
            runOnUiThread(KyrosPopupActivity.this::finish);
        }

        @JavascriptInterface
        public void setPopupMode(String mode) {
            runOnUiThread(() -> applyCardSize(mode));
        }

        @JavascriptInterface
        public void setCompactHeightDp(int dpHeight) {
            runOnUiThread(() -> {
                if (!"big".equals(currentMode) && !"3d".equals(currentMode)
                        && !"small".equals(currentMode) && !"stop_touch".equals(currentMode)
                        && dpHeight > 40) {
                    compactHeightPx = dp(dpHeight);
                    applyCardSize(currentMode);
                }
            });
        }

        @JavascriptInterface
        public void setInputFocus(boolean focused) {
            // Activity window already tracks IME focus naturally.
        }

        @JavascriptInterface
        public void setStopTouch(boolean enabled) {
            runOnUiThread(() -> {
                boolean curSmall = "small".equals(currentMode) || "stop_touch".equals(currentMode);
                if (enabled != curSmall) {
                    applyCardSize(enabled ? "small" : "mini");
                }
            });
        }

        @JavascriptInterface
        public void askNative(String message) {
            runOnUiThread(() -> askProvider(message));
        }

        @JavascriptInterface
        public void ask(String message) {
            runOnUiThread(() -> askProvider(message));
        }

        @JavascriptInterface
        public void submitPrompt(String message) {
            runOnUiThread(() -> KyrosPopupActivity.this.submitPrompt(message));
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
                        deliverNativeResult("tool", result == null ? new JSONObject() : result.toJson()));
            });
        }

        @JavascriptInterface
        public void confirmPending(String id, boolean approved) {
            runOnUiThread(() -> toolRouter.confirmPending(id, approved, result ->
                    deliverNativeResult("tool", result == null ? new JSONObject() : result.toJson())));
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
                KyrosPrefs.setProviderMode(KyrosPopupActivity.this, mode);
                KyrosPrefs.setPreferredProvider(KyrosPopupActivity.this, preferredProvider);
            });
        }
    }
}
