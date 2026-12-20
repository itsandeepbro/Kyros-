package com.sandeep.kyros;

import android.animation.ObjectAnimator;
import android.animation.ValueAnimator;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.provider.Settings;
import android.text.TextUtils;
import android.util.DisplayMetrics;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Foreground overlay service: bottom Midnight Glass / Electric Cyan wake card,
 * expand-to-full-chat WebView, blue neon wake border, floating Kyros pill,
 * shake detector, call-state muting, and native hybrid/tool bridges.
 */
public class KyrosOverlayService extends Service {
    public static final String ACTION_SHOW_WAKE = "com.sandeep.kyros.ACTION_SHOW_WAKE";
    public static final String ACTION_NEON_BORDER = "com.sandeep.kyros.ACTION_NEON_BORDER";
    public static final String EXTRA_SOURCE = "source";
    public static final String POPUP_URL = "http://127.0.0.1:8765/kyros_popup.html";
    public static final String WAKE_POPUP_URL = "http://127.0.0.1:8765/kyros_popup.html?wake=1";

    private static final String CHANNEL_ID = "kyros_overlay_channel";
    private static final int NOTIF_ID = 4101;
    private static final long BORDER_DURATION_MS = 4500L;
    private static final long HUD_POLL_MS = 1200L;

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService ioExecutor = Executors.newSingleThreadExecutor();
    private WindowManager windowManager;
    private LinearLayout cardView;
    private WebView webView;
    private TextView orbStateView;
    private TextView expandButton;
    private View orbDot;
    private ObjectAnimator orbPulse;
    private View pillView;
    private View neonBorderView;
    private ObjectAnimator borderPulse;
    private boolean expanded = false;
    private boolean overlayVisible = false;
    private volatile boolean pausedWakeByCall = false;
    private volatile boolean destroyed = false;

    private ShakeDetector shakeDetector;
    private CallStateObserver callStateObserver;
    private NeedleToolRouter toolRouter;
    private ConversationProviderRouter providerRouter;
    private KyrosRuntime.OrbStateListener orbStateListener;

    private final Runnable hideBorderRunnable = this::hideNeonBorder;
    private final Runnable hudPollRunnable = new Runnable() {
        @Override
        public void run() {
            if (destroyed) {
                return;
            }
            pollHudState();
            mainHandler.postDelayed(this, HUD_POLL_MS);
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();
        ensureForeground();
        windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);

        providerRouter = new ConversationProviderRouter(this);
        toolRouter = new NeedleToolRouter(this, result -> {
            if (result != null) {
                mainHandler.post(() -> deliverNativeResult("tool", result.toJson()));
            }
        });
        orbStateListener = state -> mainHandler.post(() -> updateOrbUi(state));
        KyrosRuntime.addOrbStateListener(orbStateListener);

        shakeDetector = new ShakeDetector(this, magnitude -> mainHandler.post(this::onShake));
        shakeDetector.start();
        callStateObserver = new CallStateObserver(this,
                inCall -> mainHandler.post(() -> onCallStateChanged(inCall)));
        callStateObserver.start();

        if (Settings.canDrawOverlays(this)) {
            showPill();
        }
        mainHandler.post(hudPollRunnable);
    }

    private void ensureForeground() {
        try {
            if (Build.VERSION.SDK_INT >= 34) {
                startForeground(NOTIF_ID, buildNotification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
            } else {
                startForeground(NOTIF_ID, buildNotification());
            }
        } catch (Exception exc) {
            try {
                startForeground(NOTIF_ID, buildNotification());
            } catch (Exception ignored) {
            }
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        ensureForeground();
        if (intent != null) {
            String action = intent.getAction();
            String source = intent.getStringExtra(EXTRA_SOURCE);
            if (ACTION_NEON_BORDER.equals(action)) {
                showNeonBorder(BORDER_DURATION_MS);
            } else if (ACTION_SHOW_WAKE.equals(action) || WakeReceiver.ACTION_WAKE.equals(action)) {
                if (!KyrosRuntime.isCallActive()) {
                    KyrosRuntime.setLastWakeSource(source == null ? "unknown" : source);
                    showWakePopup(source == null ? "unknown" : source);
                }
            }
        }
        return START_STICKY;
    }

    private void showWakePopup(String source) {
        if (!Settings.canDrawOverlays(this)) {
            try {
                Intent popup = new Intent(this, KyrosPopupActivity.class);
                popup.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                popup.putExtra("wake", true);
                popup.putExtra(EXTRA_SOURCE, source);
                startActivity(popup);
            } catch (Exception ignored) {
            }
            return;
        }
        showNeonBorder(BORDER_DURATION_MS);
        expanded = false;
        ensureOverlayCard();
        if (cardView == null) {
            return;
        }
        overlayVisible = true;
        hidePill();
        updateOrbUi(OrbState.LISTENING);
        KyrosRuntime.setOrbState(OrbState.LISTENING);
        if (webView != null) {
            webView.loadUrl(buildPopupUrl(false));
        }
        cardView.setVisibility(View.VISIBLE);
        cardView.setAlpha(0f);
        cardView.setTranslationY(dp(220));
        cardView.animate()
                .alpha(1f)
                .translationY(0f)
                .setDuration(260L)
                .start();
    }

    private void ensureOverlayCard() {
        if (cardView != null || windowManager == null) {
            return;
        }
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        GradientDrawable background = new GradientDrawable();
        background.setColor(Color.parseColor("#0D1B2D"));
        background.setCornerRadius(dp(18));
        background.setStroke((int) dp(2), Color.parseColor("#20C8F5"));
        card.setBackground(background);
        card.setClipToOutline(true);
        card.setElevation(dp(18));

        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.setPadding((int) dp(14), (int) dp(10), (int) dp(10), (int) dp(5));

        orbDot = new View(this);
        LinearLayout.LayoutParams dotLp = new LinearLayout.LayoutParams((int) dp(10), (int) dp(10));
        dotLp.setMargins(0, 0, (int) dp(8), 0);
        orbDot.setLayoutParams(dotLp);
        orbDot.setBackground(orbDrawable(Color.parseColor("#20C8F5")));
        header.addView(orbDot);

        TextView title = new TextView(this);
        title.setText("KYROS");
        title.setTextColor(Color.parseColor("#F3F7FC"));
        title.setTextSize(14f);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setLetterSpacing(0.08f);
        header.addView(title);

        orbStateView = new TextView(this);
        orbStateView.setText(OrbState.IDLE.label());
        orbStateView.setTextColor(Color.parseColor("#20C8F5"));
        orbStateView.setTextSize(10.5f);
        orbStateView.setTypeface(Typeface.DEFAULT_BOLD);
        orbStateView.setPadding((int) dp(7), (int) dp(3), (int) dp(7), (int) dp(3));
        GradientDrawable stateBg = new GradientDrawable();
        stateBg.setColor(Color.parseColor("#12243A"));
        stateBg.setCornerRadius(dp(999));
        stateBg.setStroke((int) dp(1), Color.parseColor("#20C8F5"));
        orbStateView.setBackground(stateBg);
        LinearLayout.LayoutParams stateLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        stateLp.setMargins((int) dp(8), 0, 0, 0);
        orbStateView.setLayoutParams(stateLp);
        header.addView(orbStateView);

        View spacer = new View(this);
        header.addView(spacer, new LinearLayout.LayoutParams(0, 1, 1f));

        expandButton = new TextView(this);
        expandButton.setText("⤢");
        expandButton.setTextColor(Color.parseColor("#91A3B8"));
        expandButton.setTextSize(20f);
        expandButton.setGravity(Gravity.CENTER);
        expandButton.setPadding((int) dp(8), 0, (int) dp(8), 0);
        expandButton.setOnClickListener(v -> toggleExpanded());
        header.addView(expandButton);

        TextView close = new TextView(this);
        close.setText("✕");
        close.setTextColor(Color.parseColor("#91A3B8"));
        close.setTextSize(17f);
        close.setGravity(Gravity.CENTER);
        close.setPadding((int) dp(8), 0, (int) dp(4), 0);
        close.setOnClickListener(v -> hideOverlay());
        header.addView(close);
        card.addView(header, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        webView = new WebView(this);
        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setCacheMode(WebSettings.LOAD_NO_CACHE);
        ws.setMediaPlaybackRequiresUserGesture(false);
        ws.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        webView.setBackgroundColor(Color.TRANSPARENT);
        webView.addJavascriptInterface(new OverlayBridge(), "KyrosNative");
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

            @Override
            public void onReceivedError(WebView view, android.webkit.WebResourceRequest request,
                                        android.webkit.WebResourceError error) {
                if (request != null && request.isForMainFrame()) {
                    view.loadDataWithBaseURL(null, offlineHtml(), "text/html", "UTF-8", null);
                }
            }
        });
        card.addView(webView, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
        cardView = card;
        addCardToWindow();
    }

    private void addCardToWindow() {
        if (cardView == null || windowManager == null) {
            return;
        }
        WindowManager.LayoutParams lp = overlayLayoutParams();
        try {
            windowManager.addView(cardView, lp);
        } catch (Exception exc) {
            cardView = null;
            webView = null;
        }
    }

    private WindowManager.LayoutParams overlayLayoutParams() {
        DisplayMetrics dm = getResources().getDisplayMetrics();
        int type = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                : WindowManager.LayoutParams.TYPE_PHONE;
        int height = expanded ? ViewGroup.LayoutParams.MATCH_PARENT
                : Math.max((int) dp(320), (int) (dm.heightPixels * 0.58f));
        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                height,
                type,
                WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL
                        | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                PixelFormat.TRANSLUCENT);
        lp.gravity = Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL;
        lp.x = 0;
        lp.y = expanded ? 0 : (int) dp(8);
        lp.softInputMode = WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE;
        return lp;
    }

    private void toggleExpanded() {
        setExpanded(!expanded);
    }

    private void setExpanded(boolean next) {
        if (cardView == null) {
            return;
        }
        expanded = next;
        if (expandButton != null) {
            expandButton.setText(expanded ? "⤡" : "⤢");
        }
        try {
            windowManager.updateViewLayout(cardView, overlayLayoutParams());
        } catch (Exception ignored) {
        }
        if (webView != null) {
            webView.loadUrl(buildPopupUrl(expanded));
        }
    }

    private String buildPopupUrl(boolean big) {
        return big ? POPUP_URL + "?wake=1&big=1" : WAKE_POPUP_URL;
    }

    private void hideOverlay() {
        overlayVisible = false;
        if (cardView != null && windowManager != null) {
            try {
                windowManager.removeView(cardView);
            } catch (Exception ignored) {
            }
        }
        if (webView != null) {
            try {
                webView.stopLoading();
                webView.onPause();
                webView.destroy();
            } catch (Exception ignored) {
            }
        }
        webView = null;
        cardView = null;
        orbStateView = null;
        expandButton = null;
        orbDot = null;
        if (orbPulse != null) {
            orbPulse.cancel();
            orbPulse = null;
        }
        if (!KyrosRuntime.isCallActive()) {
            showPill();
        }
    }

    private void showPill() {
        if (windowManager == null || pillView != null || !Settings.canDrawOverlays(this)
                || overlayVisible) {
            return;
        }
        TextView pill = new TextView(this);
        pill.setText("◉ KYROS");
        pill.setTextColor(Color.parseColor("#20C8F5"));
        pill.setTextSize(12f);
        pill.setTypeface(Typeface.DEFAULT_BOLD);
        pill.setPadding((int) dp(18), (int) dp(9), (int) dp(18), (int) dp(9));
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.parseColor("#E60D1B2D"));
        bg.setCornerRadius(dp(999));
        bg.setStroke((int) dp(2), Color.parseColor("#20C8F5"));
        pill.setBackground(bg);
        pill.setElevation(dp(10));
        pill.setOnClickListener(v -> showWakePopup("pill"));

        int type = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                : WindowManager.LayoutParams.TYPE_PHONE;
        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                type,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
                PixelFormat.TRANSLUCENT);
        lp.gravity = Gravity.BOTTOM | Gravity.END;
        lp.x = (int) dp(16);
        lp.y = (int) dp(120);
        try {
            windowManager.addView(pill, lp);
            pillView = pill;
        } catch (Exception ignored) {
        }
    }

    private void hidePill() {
        if (pillView != null && windowManager != null) {
            try {
                windowManager.removeView(pillView);
            } catch (Exception ignored) {
            }
        }
        pillView = null;
    }

    private void showNeonBorder(long durationMs) {
        if (!Settings.canDrawOverlays(this) || windowManager == null) {
            return;
        }
        if (neonBorderView == null) {
            FrameLayout border = new FrameLayout(this);
            GradientDrawable glow = new GradientDrawable();
            glow.setColor(Color.TRANSPARENT);
            glow.setStroke((int) dp(3), Color.parseColor("#20C8F5"));
            glow.setCornerRadius(dp(18));
            border.setBackground(glow);

            int type = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                    : WindowManager.LayoutParams.TYPE_PHONE;
            WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    type,
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                            | WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
                            | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
                    PixelFormat.TRANSLUCENT);
            try {
                windowManager.addView(border, lp);
                neonBorderView = border;
                borderPulse = ObjectAnimator.ofFloat(border, "alpha", 0.38f, 1f);
                borderPulse.setDuration(430L);
                borderPulse.setRepeatMode(ValueAnimator.REVERSE);
                borderPulse.setRepeatCount(ValueAnimator.INFINITE);
                borderPulse.start();
            } catch (Exception ignored) {
                neonBorderView = null;
            }
        }
        mainHandler.removeCallbacks(hideBorderRunnable);
        mainHandler.postDelayed(hideBorderRunnable, durationMs);
    }

    private void hideNeonBorder() {
        if (borderPulse != null) {
            borderPulse.cancel();
            borderPulse = null;
        }
        if (windowManager != null && neonBorderView != null) {
            try {
                windowManager.removeView(neonBorderView);
            } catch (Exception ignored) {
            }
            neonBorderView = null;
        }
    }

    private void updateOrbUi(OrbState state) {
        OrbState clean = state == null ? OrbState.IDLE : state;
        if (orbStateView != null) {
            orbStateView.setText(clean.label());
        }
        if (orbDot == null) {
            return;
        }
        int color;
        switch (clean) {
            case LISTENING:
                color = Color.parseColor("#20C8F5");
                break;
            case THINKING:
                color = Color.parseColor("#987BFF");
                break;
            case SPEAKING:
                color = Color.parseColor("#20C8F5");
                break;
            case EXECUTING:
                color = Color.parseColor("#987BFF");
                break;
            case IDLE:
            default:
                color = Color.parseColor("#91A3B8");
                break;
        }
        orbDot.setBackground(orbDrawable(color));
        if (orbPulse != null) {
            orbPulse.cancel();
            orbPulse = null;
        }
        if (clean == OrbState.IDLE) {
            orbDot.setAlpha(1f);
        } else {
            orbPulse = ObjectAnimator.ofFloat(orbDot, "alpha", 1f, 0.35f);
            orbPulse.setDuration(620L);
            orbPulse.setRepeatMode(ValueAnimator.REVERSE);
            orbPulse.setRepeatCount(ValueAnimator.INFINITE);
            orbPulse.start();
        }
    }

    private GradientDrawable orbDrawable(int color) {
        GradientDrawable dot = new GradientDrawable();
        dot.setShape(GradientDrawable.OVAL);
        dot.setColor(color);
        return dot;
    }

    private void onShake() {
        if (KyrosRuntime.isCallActive()) {
            return;
        }
        toolRouter.abort("Shake detected; tool macro aborted.");
        providerRouter.cancel();
        WakeReceiver.dispatchWake(this, WakeReceiver.SOURCE_SHAKE);
    }

    private void onCallStateChanged(boolean inCall) {
        KyrosRuntime.setCallActive(inCall);
        if (inCall) {
            providerRouter.cancel();
            if (overlayVisible) {
                hideOverlay();
            }
            if (webView != null) {
                webView.onPause();
                webView.evaluateJavascript(
                        "window.KyrosCallActive && window.KyrosCallActive(true);", null);
            }
            setWakePausedForCall(true);
        } else {
            if (webView != null) {
                webView.onResume();
                webView.evaluateJavascript(
                        "window.KyrosCallActive && window.KyrosCallActive(false);", null);
            }
            setWakePausedForCall(false);
            if (!overlayVisible) {
                showPill();
            }
        }
    }

    private void setWakePausedForCall(boolean pause) {
        ioExecutor.execute(() -> {
            String base = KyrosPrefs.getBackendUrl(this);
            Map<String, String> headers = new HashMap<>();
            headers.put("Origin", base);
            try {
                KyrosHttp.Response stateResponse = KyrosHttp.get(
                        base + "/api/hud/state", headers, 1200, 1200);
                JSONObject state = stateResponse.json();
                boolean paused = state.optBoolean("paused", false);
                JSONObject stop = new JSONObject();
                KyrosHttp.postJson(base + "/api/tts/stop", stop, headers, 1200, 1200);
                if (pause) {
                    if (!paused) {
                        JSONObject toggle = new JSONObject();
                        toggle.put("action", "pause_toggle");
                        KyrosHttp.Response res = KyrosHttp.postJson(
                                base + "/api/hud/toggle", toggle, headers, 1200, 1200);
                        pausedWakeByCall = res.ok;
                    }
                } else if (pausedWakeByCall && paused) {
                    JSONObject toggle = new JSONObject();
                    toggle.put("action", "pause_toggle");
                    KyrosHttp.postJson(base + "/api/hud/toggle", toggle, headers, 1200, 1200);
                    pausedWakeByCall = false;
                }
            } catch (Exception ignored) {
            }
        });
    }

    private void pollHudState() {
        ioExecutor.execute(() -> {
            String base = KyrosPrefs.getBackendUrl(this);
            Map<String, String> headers = new HashMap<>();
            headers.put("Origin", base);
            try {
                KyrosHttp.Response response = KyrosHttp.get(
                        base + "/api/hud/state", headers, 1000, 1000);
                if (!response.ok) {
                    return;
                }
                JSONObject state = response.json();
                OrbState remote = OrbState.fromBackendMode(state.optString("mode", "IDLE"));
                mainHandler.post(() -> {
                    if (destroyed || KyrosRuntime.isCallActive()) {
                        return;
                    }
                    // Do not let the Python bridge's IDLE overwrite a native request in flight.
                    if (remote != OrbState.IDLE || KyrosRuntime.getOrbState() == OrbState.IDLE) {
                        KyrosRuntime.setOrbState(remote);
                    }
                });
            } catch (Exception ignored) {
            }
        });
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
        providerRouter.ask(message, new ArrayList<>(), result ->
                mainHandler.post(() -> deliverNativeResult("chat", result.toJson())));
    }

    private void submitPrompt(String message) {
        final String clean = message == null ? "" : message.trim();
        if (clean.isEmpty()) {
            return;
        }
        if (toolRouter.matchesDeviceAction(clean)) {
            KyrosRuntime.setOrbState(OrbState.EXECUTING);
            toolRouter.routeInstruction(clean, result ->
                    mainHandler.post(() -> deliverNativeResult("tool", result.toJson())));
            return;
        }
        askProvider(clean);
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
                mainHandler.post(() -> deliverNativeResult("tool", result.toJson())));
    }

    private void deliverNativeResult(String kind, JSONObject payload) {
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
    }

    public class OverlayBridge {
        @JavascriptInterface
        public void closePopup() {
            mainHandler.post(KyrosOverlayService.this::hideOverlay);
        }

        @JavascriptInterface
        public void setPopupMode(String mode) {
            mainHandler.post(() -> setExpanded("big".equalsIgnoreCase(mode)));
        }

        @JavascriptInterface
        public void askNative(String message) {
            mainHandler.post(() -> askProvider(message));
        }

        @JavascriptInterface
        public void ask(String message) {
            mainHandler.post(() -> askProvider(message));
        }

        @JavascriptInterface
        public void submitPrompt(String message) {
            mainHandler.post(() -> KyrosOverlayService.this.submitPrompt(message));
        }

        @JavascriptInterface
        public void routeInstruction(String instruction) {
            mainHandler.post(() -> {
                KyrosRuntime.setOrbState(OrbState.EXECUTING);
                toolRouter.routeInstruction(instruction, result ->
                        mainHandler.post(() -> deliverNativeResult("tool", result.toJson())));
            });
        }

        @JavascriptInterface
        public void routeTool(String tool, String argsJson, boolean confirmed) {
            mainHandler.post(() -> routeNativeTool(tool, argsJson, confirmed));
        }

        @JavascriptInterface
        public void confirmPending(String id, boolean approved) {
            mainHandler.post(() -> toolRouter.confirmPending(id, approved, result ->
                    mainHandler.post(() -> deliverNativeResult("tool", result.toJson()))));
        }

        @JavascriptInterface
        public void abortTools() {
            mainHandler.post(() -> toolRouter.abort("User aborted tools."));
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
            mainHandler.post(() -> {
                KyrosPrefs.setProviderMode(KyrosOverlayService.this, mode);
                KyrosPrefs.setPreferredProvider(KyrosOverlayService.this, preferredProvider);
            });
        }

        @JavascriptInterface
        public void openAccessibilitySettings() {
            mainHandler.post(() -> {
                Intent intent = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                try {
                    startActivity(intent);
                } catch (Exception ignored) {
                }
            });
        }

        @JavascriptInterface
        public void openOverlaySettings() {
            mainHandler.post(() -> {
                Intent intent = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        android.net.Uri.parse("package:" + getPackageName()));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                try {
                    startActivity(intent);
                } catch (Exception ignored) {
                }
            });
        }
    }

    private String offlineHtml() {
        return "<html><body style='background:#07111F;color:#F3F7FC;font-family:sans-serif;"
                + "padding:22px;text-align:center'>"
                + "<h3 style='color:#20C8F5'>Kyros backend offline</h3>"
                + "<p style='color:#91A3B8'>Start Termux: <code>kyroswake</code> or "
                + "<code>bash ~/start_kyros.sh</code></p>"
                + "<button onclick=\"location.href='" + buildPopupUrl(expanded)
                + "'\" style='background:#20C8F5;color:#07111F;border:none;padding:10px 18px;"
                + "border-radius:12px;font-weight:bold'>Retry</button></body></html>";
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID, getString(R.string.overlay_channel_name),
                    NotificationManager.IMPORTANCE_LOW);
            channel.setDescription("Kyros floating assistant overlay");
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }

    private Notification buildNotification() {
        Intent open = new Intent(this, MainActivity.class);
        PendingIntent pendingIntent = PendingIntent.getActivity(
                this, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                ? new Notification.Builder(this, CHANNEL_ID)
                : new Notification.Builder(this);
        return builder
                .setContentTitle(getString(R.string.overlay_notification_title))
                .setContentText(getString(R.string.overlay_notification_text))
                .setSmallIcon(android.R.drawable.ic_btn_speak_now)
                .setContentIntent(pendingIntent)
                .setOngoing(true)
                .build();
    }

    private float dp(float value) {
        return value * getResources().getDisplayMetrics().density;
    }

    @Override
    public void onDestroy() {
        destroyed = true;
        mainHandler.removeCallbacks(hudPollRunnable);
        mainHandler.removeCallbacks(hideBorderRunnable);
        if (shakeDetector != null) {
            shakeDetector.stop();
        }
        if (callStateObserver != null) {
            callStateObserver.stop();
        }
        if (orbStateListener != null) {
            KyrosRuntime.removeOrbStateListener(orbStateListener);
        }
        if (toolRouter != null) {
            toolRouter.shutdown();
        }
        if (providerRouter != null) {
            providerRouter.shutdown();
        }
        ioExecutor.shutdownNow();
        hideNeonBorder();
        hideOverlay();
        hidePill();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
