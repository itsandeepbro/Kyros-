package com.sandeep.kyros;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.graphics.Path;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.DisplayMetrics;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Autonomous AccessibilityService macro dispatcher polling
 * http://127.0.0.1:8765/api/accessibility/pending.
 */
public class KyrosAccessibilityService extends AccessibilityService {
    private static final String BASE_URL = "http://127.0.0.1:8765";
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private volatile boolean active = false;

    @Override
    protected void onServiceConnected() {
        super.onServiceConnected();
        active = true;
        pollLoop();
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        if (!active || event == null) return;
        final CharSequence pkg = event.getPackageName();
        final AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root == null) return;
        final StringBuilder sb = new StringBuilder();
        collectText(root, sb, 0);
        executor.execute(() -> postJson(BASE_URL + "/api/accessibility/context",
                "{\"package\":" + JSONObject.quote(pkg == null ? "" : pkg.toString())
                        + ",\"text\":" + JSONObject.quote(sb.toString()) + "}"));
    }

    private void collectText(AccessibilityNodeInfo node, StringBuilder sb, int depth) {
        if (node == null || depth > 8 || sb.length() > 600) return;
        if (node.getText() != null) {
            sb.append(node.getText()).append(' ');
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            collectText(node.getChild(i), sb, depth + 1);
        }
    }

    private void pollLoop() {
        if (!active) return;
        executor.execute(() -> {
            try {
                HttpURLConnection conn = (HttpURLConnection) new URL(BASE_URL + "/api/accessibility/pending").openConnection();
                conn.setConnectTimeout(1500);
                conn.setReadTimeout(1500);
                if (conn.getResponseCode() == 200) {
                    BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream()));
                    StringBuilder raw = new StringBuilder();
                    String ln;
                    while ((ln = br.readLine()) != null) raw.append(ln);
                    br.close();
                    JSONObject obj = new JSONObject(raw.toString());
                    JSONArray arr = obj.optJSONArray("actions");
                    if (arr != null) {
                        for (int i = 0; i < arr.length(); i++) {
                            JSONObject act = arr.getJSONObject(i);
                            mainHandler.post(() -> dispatchAction(act));
                        }
                    }
                }
            } catch (Exception ignored) {}
            mainHandler.postDelayed(this::pollLoop, 1200);
        });
    }

    private boolean performSwipe(boolean down) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N) return false;
        DisplayMetrics dm = getResources().getDisplayMetrics();
        float x = dm.widthPixels * 0.5f;
        float y1 = dm.heightPixels * (down ? 0.72f : 0.28f);
        float y2 = dm.heightPixels * (down ? 0.28f : 0.72f);
        Path p = new Path();
        p.moveTo(x, y1);
        p.lineTo(x, y2);
        GestureDescription.StrokeDescription stroke = new GestureDescription.StrokeDescription(p, 0, 260);
        return dispatchGesture(new GestureDescription.Builder().addStroke(stroke).build(), null, null);
    }

    private void dispatchAction(JSONObject act) {
        String id = act.optString("id");
        String action = act.optString("action");
        String target = act.optString("target");
        String value = act.optString("value");
        boolean ok = false;

        switch (action) {
            case "home":
                ok = performGlobalAction(GLOBAL_ACTION_HOME);
                break;
            case "back":
                ok = performGlobalAction(GLOBAL_ACTION_BACK);
                break;
            case "recents":
                ok = performGlobalAction(GLOBAL_ACTION_RECENTS);
                break;
            case "scrollDown":
                ok = performSwipe(true);
                break;
            case "scrollUp":
                ok = performSwipe(false);
                break;
            case "screenshot":
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    ok = performGlobalAction(GLOBAL_ACTION_TAKE_SCREENSHOT);
                }
                break;
            case "lock":
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    ok = performGlobalAction(GLOBAL_ACTION_LOCK_SCREEN);
                }
                break;
            case "clickText":
                AccessibilityNodeInfo root = getRootInActiveWindow();
                if (root != null && !target.isEmpty()) {
                    List<AccessibilityNodeInfo> nodes = root.findAccessibilityNodeInfosByText(target);
                    for (AccessibilityNodeInfo n : nodes) {
                        if (n.isClickable()) {
                            ok = n.performAction(AccessibilityNodeInfo.ACTION_CLICK);
                            break;
                        } else if (n.getParent() != null && n.getParent().isClickable()) {
                            ok = n.getParent().performAction(AccessibilityNodeInfo.ACTION_CLICK);
                            break;
                        }
                    }
                }
                break;
            case "typeText":
                AccessibilityNodeInfo focusRoot = getRootInActiveWindow();
                if (focusRoot != null) {
                    AccessibilityNodeInfo focused = focusRoot.findFocus(AccessibilityNodeInfo.FOCUS_INPUT);
                    if (focused != null) {
                        Bundle args = new Bundle();
                        args.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, value);
                        ok = focused.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args);
                    }
                }
                break;
            default:
                break;
        }
        final boolean finalOk = ok;
        executor.execute(() -> postJson(BASE_URL + "/api/accessibility/result",
                "{\"id\":" + JSONObject.quote(id) + ",\"ok\":" + finalOk + "}"));
    }

    private void postJson(String endpoint, String body) {
        try {
            HttpURLConnection conn = (HttpURLConnection) new URL(endpoint).openConnection();
            conn.setRequestMethod("POST");
            conn.setDoOutput(true);
            conn.setConnectTimeout(1200);
            conn.setReadTimeout(1200);
            conn.setRequestProperty("Content-Type", "application/json");
            try (OutputStream os = conn.getOutputStream()) {
                os.write(body.getBytes(StandardCharsets.UTF_8));
            }
            conn.getResponseCode();
        } catch (Exception ignored) {}
    }

    @Override
    public void onInterrupt() {
        active = false;
    }

    @Override
    public void onDestroy() {
        active = false;
        executor.shutdownNow();
        super.onDestroy();
    }
}
