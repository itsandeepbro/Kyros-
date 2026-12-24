package com.sandeep.kyros;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Path;
import android.graphics.Rect;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.DisplayMetrics;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityWindowInfo;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Full-screen accessibility controller for Kyros.
 *
 * Capabilities: read nodes, click by text/description, tap coordinates, swipe, scroll,
 * type text, global navigation, WhatsApp call hand-off, and bounded game macros.
 * The backend queue at /api/accessibility/pending remains supported for the Termux bridge.
 */
public class KyrosAccessibilityService extends AccessibilityService {
    public static final int MAX_MACRO_STEPS = 15;
    private static volatile KyrosAccessibilityService instance;

    public static final class ActionResult {
        public final boolean ok;
        public final String error;
        public final JSONObject data;

        ActionResult(boolean ok, String error, JSONObject data) {
            this.ok = ok;
            this.error = error == null ? "" : error;
            this.data = data == null ? new JSONObject() : data;
        }

        static ActionResult ok(JSONObject data) {
            return new ActionResult(true, "", data);
        }

        static ActionResult ok(String message) {
            JSONObject obj = new JSONObject();
            try {
                obj.put("message", message == null ? "" : message);
            } catch (Exception ignored) {
            }
            return new ActionResult(true, "", obj);
        }

        static ActionResult fail(String error) {
            return new ActionResult(false, error == null ? "Accessibility action failed." : error, new JSONObject());
        }
    }

    public interface ActionCallback {
        void onResult(ActionResult result);
    }

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private volatile boolean active = false;
    private volatile boolean macroCancelled = false;
    private long lastContextPostAt = 0L;

    public static KyrosAccessibilityService getInstance() {
        return instance;
    }

    public boolean isConnected() {
        return active && instance == this;
    }

    @Override
    protected void onServiceConnected() {
        super.onServiceConnected();
        instance = this;
        active = true;
        pollLoop();
    }

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        if (!active || event == null) {
            return;
        }
        long now = System.currentTimeMillis();
        if (now - lastContextPostAt < 450L) {
            return;
        }
        lastContextPostAt = now;
        final CharSequence pkg = event.getPackageName();
        final AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root == null) {
            return;
        }
        final StringBuilder sb = new StringBuilder();
        collectText(root, sb, 0);
        final String packageName = pkg == null ? "" : pkg.toString();
        final String text = sb.toString();
        executor.execute(() -> {
            try {
                JSONObject body = new JSONObject();
                body.put("package", packageName);
                body.put("text", text);
                Map<String, String> headers = new HashMap<>();
                headers.put("Origin", KyrosPrefs.getBackendUrl(this));
                KyrosHttp.postJson(KyrosPrefs.getBackendUrl(this) + "/api/accessibility/context",
                        body, headers, 1200, 1200);
            } catch (Exception ignored) {
            }
        });
    }

    private void collectText(AccessibilityNodeInfo node, StringBuilder sb, int depth) {
        if (node == null || depth > 10 || sb.length() > 800) {
            return;
        }
        if (node.getText() != null) {
            sb.append(node.getText()).append(' ');
        }
        if (node.getContentDescription() != null) {
            sb.append(node.getContentDescription()).append(' ');
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            collectText(node.getChild(i), sb, depth + 1);
        }
    }

    private void pollLoop() {
        if (!active) {
            return;
        }
        executor.execute(() -> {
            try {
                String base = KyrosPrefs.getBackendUrl(this);
                Map<String, String> headers = new HashMap<>();
                headers.put("Origin", base);
                KyrosHttp.Response response = KyrosHttp.get(
                        base + "/api/accessibility/pending", headers, 1500, 1500);
                if (response.ok) {
                    JSONObject obj = response.json();
                    JSONArray arr = obj.optJSONArray("actions");
                    if (arr != null) {
                        for (int i = 0; i < arr.length(); i++) {
                            final JSONObject act = arr.optJSONObject(i);
                            if (act != null) {
                                mainHandler.post(() -> dispatchAction(act));
                            }
                        }
                    }
                }
            } catch (Exception ignored) {
            }
            if (active) {
                mainHandler.postDelayed(this::pollLoop, 1200L);
            }
        });
    }

    private void dispatchAction(JSONObject act) {
        final String id = act.optString("id", "");
        String action = act.optString("action", "");
        String target = act.optString("target", "");
        String value = act.optString("value", "");
        ActionCallback callback = result -> postActionResult(id, result);

        switch (action) {
            case "home":
                postActionResult(id, globalResult(performGlobalAction(GLOBAL_ACTION_HOME), "home"));
                break;
            case "back":
                postActionResult(id, globalResult(performGlobalAction(GLOBAL_ACTION_BACK), "back"));
                break;
            case "recents":
                postActionResult(id, globalResult(performGlobalAction(GLOBAL_ACTION_RECENTS), "recents"));
                break;
            case "scrollDown":
                scroll("down", callback);
                break;
            case "scrollUp":
                scroll("up", callback);
                break;
            case "screenshot":
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    postActionResult(id, globalResult(
                            performGlobalAction(GLOBAL_ACTION_TAKE_SCREENSHOT), "screenshot"));
                } else {
                    postActionResult(id, ActionResult.fail("Screenshot requires Android 9+."));
                }
                break;
            case "lock":
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    postActionResult(id, globalResult(
                            performGlobalAction(GLOBAL_ACTION_LOCK_SCREEN), "lock"));
                } else {
                    postActionResult(id, ActionResult.fail("Lock screen requires Android 9+."));
                }
                break;
            case "clickText":
                int textRetries = act.optInt("scroll_retries", 0);
                if (textRetries > 0) {
                    clickTextScroll(target, textRetries, callback);
                } else {
                    performClickText(target, callback);
                }
                break;
            case "clickTextScroll":
                clickTextScroll(target, act.optInt("scroll_retries", 3), callback);
                break;
            case "typeText":
                typeText(
                        value,
                        act.optBoolean("focus_first_editable", true),
                        act.optBoolean("append", false),
                        target,
                        callback);
                break;
            case "tap_xy":
            case "tap":
                tapXY((float) act.optDouble("x", 0), (float) act.optDouble("y", 0), callback);
                break;
            case "swipe":
                swipe((float) act.optDouble("x1", 0), (float) act.optDouble("y1", 0),
                        (float) act.optDouble("x2", 0), (float) act.optDouble("y2", 0),
                        act.optLong("duration", 260L), callback);
                break;
            case "scroll":
                scroll(value.isEmpty() ? target : value, callback);
                break;
            case "read_nodes":
                readNodes(callback);
                break;
            case "openApp":
                openApp(target.isEmpty() ? value : target, callback);
                break;
            case "openAppLabel":
                openAppLabel(target.isEmpty() ? value : target, callback);
                break;
            case "game_macro":
                JSONArray steps = act.optJSONArray("steps");
                runGameMacro(steps, callback);
                break;
            default:
                postActionResult(id, ActionResult.fail("Unsupported accessibility action: " + action));
                break;
        }
    }

    private void openApp(String target, ActionCallback callback) {
        String pkg = target == null ? "" : target.trim();
        if (pkg.isEmpty()) {
            finish(callback, ActionResult.fail("openApp requires a target package name."));
            return;
        }
        try {
            Intent launch = getPackageManager().getLaunchIntentForPackage(pkg);
            if (launch == null) {
                finish(callback, ActionResult.fail("No launchable app found for package: " + pkg));
                return;
            }
            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(launch);
            finish(callback, ActionResult.ok("Opened " + pkg));
        } catch (Exception exc) {
            finish(callback, ActionResult.fail("openApp failed: " + exc.getMessage()));
        }
    }

    /** Resolve an installed app by launcher label (e.g. "Notes", "Notepad", "Chrome") or package name. */
    private void openAppLabel(String label, ActionCallback callback) {
        runOnMain(() -> {
            if (!active) {
                finish(callback, ActionResult.fail("Accessibility service is not connected."));
                return;
            }
            String raw = label == null ? "" : label.trim();
            if (raw.isEmpty()) {
                finish(callback, ActionResult.fail("App label is required."));
                return;
            }
            try {
                PackageManager pm = getPackageManager();
                if (raw.contains(".") && !raw.contains(" ")) {
                    Intent direct = pm.getLaunchIntentForPackage(raw);
                    if (direct != null) {
                        direct.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(direct);
                        JSONObject data = new JSONObject();
                        data.put("app", raw);
                        data.put("package", raw);
                        finish(callback, ActionResult.ok(data));
                        return;
                    }
                }
                String key = raw.toLowerCase(Locale.ROOT);
                String normTarget = normalizeAppKey(key);
                Intent query = new Intent(Intent.ACTION_MAIN);
                query.addCategory(Intent.CATEGORY_LAUNCHER);
                List<ResolveInfo> apps = pm.queryIntentActivities(query, 0);
                String bestPackage = "";
                String bestLabel = "";
                int bestScore = 0;
                for (ResolveInfo info : apps) {
                    if (info == null || info.activityInfo == null) {
                        continue;
                    }
                    CharSequence cs = info.loadLabel(pm);
                    String appLabel = cs == null ? "" : cs.toString().trim();
                    String appLabelLower = appLabel.toLowerCase(Locale.ROOT);
                    String pkg = info.activityInfo.packageName == null ? "" : info.activityInfo.packageName;
                    String pkgLower = pkg.toLowerCase(Locale.ROOT);
                    String normLabel = normalizeAppKey(appLabelLower);
                    String normPkg = normalizeAppKey(pkgLower);
                    int score = 0;
                    if (appLabelLower.equals(key) || normLabel.equals(normTarget)) {
                        score = 100;
                    } else if (pkgLower.equals(key) || normPkg.equals(normTarget)) {
                        score = 95;
                    } else if (appMatchesAlias(key, normTarget, appLabelLower, normLabel, pkgLower, normPkg)) {
                        score = 70;
                    } else if (!normTarget.isEmpty() && normLabel.contains(normTarget)) {
                        score = 60;
                    } else if (!normTarget.isEmpty() && normPkg.contains(normTarget)) {
                        score = 50;
                    }
                    if (score > bestScore) {
                        bestScore = score;
                        bestPackage = pkg;
                        bestLabel = appLabel;
                    }
                }
                if (bestPackage.isEmpty()) {
                    finish(callback, ActionResult.fail("No installed app matched '" + raw + "'."));
                    return;
                }
                Intent launch = pm.getLaunchIntentForPackage(bestPackage);
                if (launch == null) {
                    finish(callback, ActionResult.fail("App '" + raw + "' has no launchable activity."));
                    return;
                }
                launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(launch);
                JSONObject data = new JSONObject();
                data.put("app", bestLabel.isEmpty() ? raw : bestLabel);
                data.put("package", bestPackage);
                finish(callback, ActionResult.ok(data));
            } catch (Exception exc) {
                finish(callback, ActionResult.fail("Could not open app '" + raw + "': " + exc.getMessage()));
            }
        });
    }

    private String normalizeAppKey(String value) {
        return value == null ? "" : value.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]", "");
    }

    private boolean appMatchesAlias(String key, String normTarget, String labelLower,
                                    String normLabel, String pkgLower, String normPkg) {
        String probe = key + " " + normTarget;
        if (probe.contains("notepad") || probe.contains("note") || probe.contains("notebook")) {
            return labelLower.contains("note") || labelLower.contains("keep") || labelLower.contains("memo")
                    || normLabel.contains("note") || normPkg.contains("note") || normPkg.contains("keep")
                    || normPkg.contains("memo") || pkgLower.contains("notes");
        }
        if (probe.contains("browser") || probe.contains("chrome") || probe.contains("internet")) {
            return normPkg.contains("chrome") || normPkg.contains("browser") || normLabel.contains("chrome")
                    || normLabel.contains("browser");
        }
        if (probe.contains("chatgpt") || probe.contains("openai")) {
            return normPkg.contains("chatgpt") || normPkg.contains("openai") || normLabel.contains("chatgpt");
        }
        if (probe.contains("gemini")) {
            return normPkg.contains("bard") || normPkg.contains("gemini") || normLabel.contains("gemini");
        }
        if (probe.contains("recorder") || probe.contains("voice")) {
            return normPkg.contains("recorder") || normLabel.contains("recorder");
        }
        if (probe.contains("files") || probe.contains("file manager")) {
            return normPkg.contains("documentsui") || normPkg.contains("filemanager")
                    || normLabel.contains("files") || normLabel.contains("file manager");
        }
        return false;
    }

    private ActionResult globalResult(boolean ok, String action) {
        if (ok) {
            return ActionResult.ok(action + " performed");
        }
        return ActionResult.fail("Global action failed: " + action);
    }

    public void tapXY(float x, float y, ActionCallback callback) {
        runOnMain(() -> {
            if (!active) {
                finish(callback, ActionResult.fail("Accessibility service is not connected."));
                return;
            }
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N) {
                finish(callback, ActionResult.fail("Gesture dispatch requires Android 7+."));
                return;
            }
            if (x < 0 || y < 0) {
                finish(callback, ActionResult.fail("Tap coordinates are invalid."));
                return;
            }
            Path path = new Path();
            path.moveTo(x, y);
            GestureDescription.StrokeDescription stroke =
                    new GestureDescription.StrokeDescription(path, 0, 60);
            dispatchGesture(new GestureDescription.Builder().addStroke(stroke).build(),
                    new GestureResultCallback() {
                        @Override
                        public void onCompleted(GestureDescription gestureDescription) {
                            finish(callback, ActionResult.ok("Tapped " + (int) x + "," + (int) y));
                        }

                        @Override
                        public void onCancelled(GestureDescription gestureDescription) {
                            finish(callback, ActionResult.fail("Tap gesture was cancelled."));
                        }
                    }, null);
        });
    }

    public void swipe(float x1, float y1, float x2, float y2, long durationMs, ActionCallback callback) {
        runOnMain(() -> {
            if (!active) {
                finish(callback, ActionResult.fail("Accessibility service is not connected."));
                return;
            }
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N) {
                finish(callback, ActionResult.fail("Gesture dispatch requires Android 7+."));
                return;
            }
            long duration = Math.max(60L, Math.min(3000L, durationMs));
            Path path = new Path();
            path.moveTo(x1, y1);
            path.lineTo(x2, y2);
            GestureDescription.StrokeDescription stroke =
                    new GestureDescription.StrokeDescription(path, 0, duration);
            dispatchGesture(new GestureDescription.Builder().addStroke(stroke).build(),
                    new GestureResultCallback() {
                        @Override
                        public void onCompleted(GestureDescription gestureDescription) {
                            finish(callback, ActionResult.ok("Swipe completed"));
                        }

                        @Override
                        public void onCancelled(GestureDescription gestureDescription) {
                            finish(callback, ActionResult.fail("Swipe gesture was cancelled."));
                        }
                    }, null);
        });
    }

    public void scroll(String direction, ActionCallback callback) {
        DisplayMetrics dm = getResources().getDisplayMetrics();
        float x = dm.widthPixels * 0.5f;
        String clean = direction == null ? "down" : direction.toLowerCase(Locale.ROOT);
        if (clean.contains("up")) {
            swipe(x, dm.heightPixels * 0.28f, x, dm.heightPixels * 0.74f, 280L, callback);
        } else if (clean.contains("left")) {
            swipe(dm.widthPixels * 0.82f, dm.heightPixels * 0.5f,
                    dm.widthPixels * 0.18f, dm.heightPixels * 0.5f, 280L, callback);
        } else if (clean.contains("right")) {
            swipe(dm.widthPixels * 0.18f, dm.heightPixels * 0.5f,
                    dm.widthPixels * 0.82f, dm.heightPixels * 0.5f, 280L, callback);
        } else {
            swipe(x, dm.heightPixels * 0.74f, x, dm.heightPixels * 0.28f, 280L, callback);
        }
    }

    public void readNodes(ActionCallback callback) {
        runOnMain(() -> {
            try {
                JSONObject result = buildNodesJson();
                finish(callback, ActionResult.ok(result));
            } catch (Exception exc) {
                finish(callback, ActionResult.fail("Could not read nodes: " + exc.getMessage()));
            }
        });
    }

    private JSONObject buildNodesJson() throws Exception {
        AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root == null) {
            List<AccessibilityWindowInfo> windows = getWindows();
            if (windows != null) {
                for (AccessibilityWindowInfo window : windows) {
                    if (window != null && window.getRoot() != null) {
                        root = window.getRoot();
                        break;
                    }
                }
            }
        }
        JSONObject out = new JSONObject();
        JSONArray nodes = new JSONArray();
        if (root == null) {
            out.put("ok", false);
            out.put("error", "No active window.");
            out.put("nodes", nodes);
            return out;
        }
        out.put("ok", true);
        out.put("package", root.getPackageName() == null ? "" : root.getPackageName().toString());
        collectNodes(root, nodes, 0, new int[]{0});
        out.put("nodes", nodes);
        out.put("text", buildScreenText(nodes));
        return out;
    }

    private String buildScreenText(JSONArray nodes) {
        if (nodes == null) {
            return "";
        }
        StringBuilder sb = new StringBuilder();
        Set<String> seen = new HashSet<>();
        for (int i = 0; i < nodes.length(); i++) {
            JSONObject item = nodes.optJSONObject(i);
            if (item == null) {
                continue;
            }
            String label = item.optString("text", "").trim();
            if (label.isEmpty()) {
                label = item.optString("desc", "").trim();
            }
            if (label.isEmpty()) {
                continue;
            }
            label = label.replaceAll("\\s+", " ");
            String key = label.toLowerCase(Locale.ROOT);
            if (!seen.add(key)) {
                continue;
            }
            if (sb.length() > 0) {
                sb.append(" | ");
            }
            sb.append(label);
            if (sb.length() >= 2200) {
                return sb.substring(0, 2200);
            }
        }
        return sb.toString();
    }

    private void collectNodes(AccessibilityNodeInfo node, JSONArray out, int depth, int[] count) {
        if (node == null || depth > 12 || count[0] >= 220) {
            return;
        }
        Rect rect = new Rect();
        node.getBoundsInScreen(rect);
        String text = node.getText() == null ? "" : node.getText().toString();
        String desc = node.getContentDescription() == null ? "" : node.getContentDescription().toString();
        String viewId = "";
        try {
            viewId = node.getViewIdResourceName() == null ? "" : node.getViewIdResourceName();
        } catch (Exception ignored) {
        }
        if (!text.isEmpty() || !desc.isEmpty() || node.isClickable() || node.isEditable() || node.isScrollable()) {
            try {
                JSONObject item = new JSONObject();
                item.put("text", text);
                item.put("desc", desc);
                item.put("view_id", viewId);
                item.put("class", node.getClassName() == null ? "" : node.getClassName().toString());
                item.put("package", node.getPackageName() == null ? "" : node.getPackageName().toString());
                item.put("clickable", node.isClickable());
                item.put("long_clickable", node.isLongClickable());
                item.put("scrollable", node.isScrollable());
                item.put("editable", node.isEditable());
                item.put("enabled", node.isEnabled());
                item.put("bounds", rect.left + "," + rect.top + "," + rect.right + "," + rect.bottom);
                item.put("center_x", rect.centerX());
                item.put("center_y", rect.centerY());
                out.put(item);
                count[0]++;
            } catch (Exception ignored) {
            }
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            collectNodes(node.getChild(i), out, depth + 1, count);
        }
    }

    public void performClickText(String text, ActionCallback callback) {
        runOnMain(() -> {
            if (!active) {
                finish(callback, ActionResult.fail("Accessibility service is not connected."));
                return;
            }
            AccessibilityNodeInfo node = findBestNode(text, false);
            if (node == null) {
                finish(callback, ActionResult.fail("No visible control matched '" + text + "'."));
                return;
            }
            if (clickNode(node)) {
                JSONObject data = new JSONObject();
                try {
                    data.put("clicked", text == null ? "" : text);
                } catch (Exception ignored) {
                }
                finish(callback, ActionResult.ok(data));
                return;
            }
            Rect rect = new Rect();
            node.getBoundsInScreen(rect);
            if (rect.width() > 0 && rect.height() > 0) {
                tapXY(rect.centerX(), rect.centerY(), callback);
            } else {
                finish(callback, ActionResult.fail("Matched '" + text + "' but it is not clickable."));
            }
        });
    }

    /** Find a control by text, scrolling down up to retries times when it is not visible yet. */
    public void clickTextScroll(String text, int retries, ActionCallback callback) {
        int bounded = Math.max(0, Math.min(5, retries));
        runOnMain(() -> clickTextScrollAttempt(text, bounded, 0, callback));
    }

    private void clickTextScrollAttempt(String text, int retriesLeft, int scrollsDone, ActionCallback callback) {
        if (!active) {
            finish(callback, ActionResult.fail("Accessibility service is not connected."));
            return;
        }
        AccessibilityNodeInfo node = findBestNode(text, false);
        if (node != null) {
            if (clickNode(node)) {
                JSONObject data = new JSONObject();
                try {
                    data.put("clicked", text == null ? "" : text);
                    data.put("scrolls", scrollsDone);
                } catch (Exception ignored) {
                }
                finish(callback, ActionResult.ok(data));
                return;
            }
            Rect rect = new Rect();
            node.getBoundsInScreen(rect);
            if (rect.width() > 0 && rect.height() > 0) {
                tapXY(rect.centerX(), rect.centerY(), callback);
                return;
            }
        }
        if (retriesLeft <= 0) {
            finish(callback, ActionResult.fail(
                    "No clickable control matched '" + text + "' after " + scrollsDone + " scroll(s)."));
            return;
        }
        scroll("down", scrollResult -> {
            if (!scrollResult.ok) {
                finish(callback, scrollResult);
                return;
            }
            mainHandler.postDelayed(
                    () -> clickTextScrollAttempt(text, retriesLeft - 1, scrollsDone + 1, callback), 320L);
        });
    }

    public void typeText(String value, ActionCallback callback) {
        typeText(value, true, false, "", callback);
    }

    /**
     * Type into the focused field, or focus/tap the first editable field when needed.
     * append=true concatenates with any existing field text instead of replacing it.
     */
    public void typeText(String value, boolean focusFirstEditable, boolean append,
                         String target, ActionCallback callback) {
        String safeValue = value == null ? "" : value;
        runOnMain(() -> typeTextAttempt(safeValue, focusFirstEditable, append, target, callback, 0));
    }

    private void typeTextAttempt(String value, boolean focusFirstEditable, boolean append,
                                 String target, ActionCallback callback, int attempt) {
        if (!active) {
            finish(callback, ActionResult.fail("Accessibility service is not connected."));
            return;
        }
        AccessibilityNodeInfo root = getRootInActiveWindow();
        AccessibilityNodeInfo focused = root == null ? null
                : root.findFocus(AccessibilityNodeInfo.FOCUS_INPUT);
        AccessibilityNodeInfo editable;
        if (focused != null && focused.isEditable()) {
            editable = focused;
        } else if (focusFirstEditable) {
            editable = findEditableNode(root, target);
        } else {
            editable = null;
        }
        if (editable == null && attempt < 3) {
            mainHandler.postDelayed(
                    () -> typeTextAttempt(value, focusFirstEditable, append, target, callback, attempt + 1), 360L);
            return;
        }
        if (editable == null) {
            finish(callback, ActionResult.fail("No editable text field found."));
            return;
        }
        boolean wasFocused = (focused != null && focused.equals(editable));
        String finalValue = value;
        if (append) {
            String existing = editable.getText() == null ? "" : editable.getText().toString();
            if (!existing.isEmpty()) {
                String sep = existing.endsWith(" ") || existing.endsWith("\n") ? "" : " ";
                finalValue = existing + sep + value;
            }
        }
        Bundle args = new Bundle();
        args.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, finalValue);
        boolean ok = editable.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args);
        if (ok) {
            JSONObject data = new JSONObject();
            try {
                data.put("typed", true);
                data.put("appended", append);
                data.put("chars", finalValue.length());
                data.put("focused_first", !wasFocused);
            } catch (Exception ignored) {
            }
            finish(callback, ActionResult.ok(data));
            return;
        }
        // Not accepted yet: focus and tap the editable field, then retry on the next tick.
        if (!wasFocused) {
            editable.performAction(AccessibilityNodeInfo.ACTION_FOCUS);
        }
        Rect rect = new Rect();
        editable.getBoundsInScreen(rect);
        if (attempt < 2 && rect.width() > 0 && rect.height() > 0 && Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            if (attempt == 0) {
                editable.performAction(AccessibilityNodeInfo.ACTION_CLICK);
            }
            try {
                Path path = new Path();
                path.moveTo(rect.centerX(), rect.centerY());
                GestureDescription.StrokeDescription stroke =
                        new GestureDescription.StrokeDescription(path, 0, 60);
                dispatchGesture(new GestureDescription.Builder().addStroke(stroke).build(), null, null);
            } catch (Exception ignored) {
            }
            mainHandler.postDelayed(
                    () -> typeTextAttempt(value, focusFirstEditable, append, target, callback, attempt + 1), 360L);
            return;
        }
        finish(callback, ActionResult.fail("Text field refused input."));
    }

    private AccessibilityNodeInfo findEditableNode(AccessibilityNodeInfo root, String target) {
        if (root == null) {
            return null;
        }
        if (target != null && !target.trim().isEmpty()) {
            AccessibilityNodeInfo hinted = findBestNode(target, true);
            if (hinted != null && hinted.isEditable()) {
                return hinted;
            }
        }
        List<AccessibilityNodeInfo> editables = new ArrayList<>();
        collectEditableNodes(root, editables, 0);
        for (AccessibilityNodeInfo node : editables) {
            Rect rect = new Rect();
            node.getBoundsInScreen(rect);
            if (rect.width() > 0 && rect.height() > 0 && node.isEnabled()) {
                return node;
            }
        }
        return editables.isEmpty() ? null : editables.get(0);
    }

    private void collectEditableNodes(AccessibilityNodeInfo node, List<AccessibilityNodeInfo> out, int depth) {
        if (node == null || depth > 14 || out.size() >= 20) {
            return;
        }
        if (node.isEditable() && node.isEnabled()) {
            out.add(node);
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            collectEditableNodes(node.getChild(i), out, depth + 1);
        }
    }

    /**
     * After the WhatsApp chat is visible, find the video/voice call action and click it.
     * This is only invoked by CallDispatcher after the user's confirmation gate.
     */
    public void startWhatsAppCall(boolean video, ActionCallback callback) {
        runOnMain(() -> mainHandler.postDelayed(() -> {
            if (!active) {
                finish(callback, ActionResult.fail("Accessibility service is not connected."));
                return;
            }
            String[] patterns = video
                    ? new String[]{"video call", "videocall", "video_call", "video call button", "video"}
                    : new String[]{"voice call", "voice_call", "audio call", "call voice", "call"};
            AccessibilityNodeInfo node = findBestNodeByPatterns(patterns, video);
            if (node == null) {
                finish(callback, ActionResult.fail("Could not find the WhatsApp call control."));
                return;
            }
            if (clickNode(node)) {
                finish(callback, ActionResult.ok("WhatsApp " + (video ? "video" : "voice") + " call tapped."));
                return;
            }
            Rect rect = new Rect();
            node.getBoundsInScreen(rect);
            if (rect.width() > 0 && rect.height() > 0) {
                tapXY(rect.centerX(), rect.centerY(), callback);
            } else {
                finish(callback, ActionResult.fail("WhatsApp call control is not clickable."));
            }
        }, 900L));
    }

    private AccessibilityNodeInfo findBestNode(String text, boolean allowContainsOnly) {
        if (text == null || text.trim().isEmpty()) {
            return null;
        }
        String wanted = text.trim().toLowerCase(Locale.ROOT);
        AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root == null) {
            return null;
        }
        List<AccessibilityNodeInfo> matches = new ArrayList<>();
        collectMatchingNodes(root, wanted, matches, 0, false);
        if (matches.isEmpty() && (allowContainsOnly || true)) {
            collectMatchingNodes(root, wanted, matches, 0, true);
        }
        AccessibilityNodeInfo first = null;
        for (AccessibilityNodeInfo node : matches) {
            if (first == null) {
                first = node;
            }
            if (node.isClickable() || clickableAncestor(node) != null) {
                return node;
            }
        }
        return first;
    }

    private AccessibilityNodeInfo findBestNodeByPatterns(String[] patterns, boolean videoOnly) {
        AccessibilityNodeInfo root = getRootInActiveWindow();
        if (root == null) {
            return null;
        }
        List<AccessibilityNodeInfo> matches = new ArrayList<>();
        collectPatternNodes(root, patterns, videoOnly, matches, 0);
        AccessibilityNodeInfo first = null;
        for (AccessibilityNodeInfo node : matches) {
            if (first == null) {
                first = node;
            }
            if (node.isClickable() || clickableAncestor(node) != null) {
                return node;
            }
        }
        return first;
    }

    private void collectMatchingNodes(AccessibilityNodeInfo node, String wanted,
                                      List<AccessibilityNodeInfo> out, int depth, boolean contains) {
        if (node == null || depth > 14 || out.size() >= 80) {
            return;
        }
        String text = node.getText() == null ? "" : node.getText().toString().trim().toLowerCase(Locale.ROOT);
        String desc = node.getContentDescription() == null ? ""
                : node.getContentDescription().toString().trim().toLowerCase(Locale.ROOT);
        String viewId = "";
        try {
            viewId = node.getViewIdResourceName() == null ? ""
                    : node.getViewIdResourceName().toLowerCase(Locale.ROOT);
        } catch (Exception ignored) {
        }
        boolean match = contains
                ? text.contains(wanted) || desc.contains(wanted) || viewId.contains(wanted)
                : text.equals(wanted) || desc.equals(wanted);
        if (match) {
            out.add(node);
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            collectMatchingNodes(node.getChild(i), wanted, out, depth + 1, contains);
        }
    }

    private void collectPatternNodes(AccessibilityNodeInfo node, String[] patterns, boolean videoOnly,
                                     List<AccessibilityNodeInfo> out, int depth) {
        if (node == null || depth > 14 || out.size() >= 100) {
            return;
        }
        String text = node.getText() == null ? "" : node.getText().toString().toLowerCase(Locale.ROOT);
        String desc = node.getContentDescription() == null ? ""
                : node.getContentDescription().toString().toLowerCase(Locale.ROOT);
        String viewId = "";
        try {
            viewId = node.getViewIdResourceName() == null ? ""
                    : node.getViewIdResourceName().toLowerCase(Locale.ROOT);
        } catch (Exception ignored) {
        }
        String haystack = text + " " + desc + " " + viewId;
        if (!videoOnly && haystack.contains("video")) {
            // Voice call matching must never accidentally tap the video-call button.
        } else {
            for (String pattern : patterns) {
                if (!pattern.isEmpty() && haystack.contains(pattern)) {
                    out.add(node);
                    break;
                }
            }
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            collectPatternNodes(node.getChild(i), patterns, videoOnly, out, depth + 1);
        }
    }

    private AccessibilityNodeInfo clickableAncestor(AccessibilityNodeInfo node) {
        AccessibilityNodeInfo parent = node == null ? null : node.getParent();
        int guard = 0;
        while (parent != null && guard < 6) {
            if (parent.isClickable()) {
                return parent;
            }
            parent = parent.getParent();
            guard++;
        }
        return null;
    }

    private boolean clickNode(AccessibilityNodeInfo node) {
        if (node == null) {
            return false;
        }
        if (node.isClickable()) {
            return node.performAction(AccessibilityNodeInfo.ACTION_CLICK);
        }
        AccessibilityNodeInfo parent = clickableAncestor(node);
        if (parent != null) {
            return parent.performAction(AccessibilityNodeInfo.ACTION_CLICK);
        }
        return false;
    }

    /** Executes a bounded list of macro gestures (max 15 steps), abortable by shake. */
    public void runGameMacro(JSONArray steps, ActionCallback callback) {
        runOnMain(() -> {
            if (!active) {
                finish(callback, ActionResult.fail("Accessibility service is not connected."));
                return;
            }
            if (steps == null || steps.length() == 0) {
                finish(callback, ActionResult.fail("Macro has no steps."));
                return;
            }
            macroCancelled = false;
            int limit = Math.min(MAX_MACRO_STEPS, steps.length());
            executeMacroStep(steps, 0, limit, 0, callback);
        });
    }

    private void executeMacroStep(JSONArray steps, int index, int limit, int executed, ActionCallback callback) {
        if (macroCancelled || KyrosRuntime.isAbortRequested()) {
            finish(callback, ActionResult.fail("Macro aborted."));
            return;
        }
        if (index >= limit) {
            JSONObject data = new JSONObject();
            try {
                data.put("executed_steps", executed);
                data.put("max_steps", MAX_MACRO_STEPS);
            } catch (Exception ignored) {
            }
            finish(callback, ActionResult.ok(data));
            return;
        }
        JSONObject step = steps.optJSONObject(index);
        if (step == null) {
            executeMacroStep(steps, index + 1, limit, executed + 1, callback);
            return;
        }
        String action = step.optString("action", "wait").toLowerCase(Locale.ROOT);
        ActionCallback next = result -> {
            if (!result.ok) {
                finish(callback, result);
                return;
            }
            executeMacroStep(steps, index + 1, limit, executed + 1, callback);
        };
        switch (action) {
            case "tap":
            case "tap_xy":
                tapXY((float) step.optDouble("x", 0), (float) step.optDouble("y", 0), next);
                break;
            case "swipe":
                swipe((float) step.optDouble("x1", 0), (float) step.optDouble("y1", 0),
                        (float) step.optDouble("x2", 0), (float) step.optDouble("y2", 0),
                        step.optLong("duration", 280L), next);
                break;
            case "click":
            case "click_text":
                performClickText(step.optString("text", ""), next);
                break;
            case "home":
                finish(next, globalResult(performGlobalAction(GLOBAL_ACTION_HOME), "home"));
                break;
            case "back":
                finish(next, globalResult(performGlobalAction(GLOBAL_ACTION_BACK), "back"));
                break;
            case "wait":
            default:
                long waitMs = Math.max(20L, Math.min(2000L, step.optLong("ms", 250L)));
                mainHandler.postDelayed(() -> next.onResult(ActionResult.ok("waited")), waitMs);
                break;
        }
    }

    public void abortMacro() {
        macroCancelled = true;
    }

    private void finish(ActionCallback callback, ActionResult result) {
        if (callback != null) {
            callback.onResult(result);
        }
    }

    private void runOnMain(Runnable runnable) {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            runnable.run();
        } else {
            mainHandler.post(runnable);
        }
    }

    private void postActionResult(String id, ActionResult result) {
        if (id == null || id.isEmpty()) {
            return;
        }
        executor.execute(() -> {
            try {
                JSONObject body = new JSONObject();
                body.put("id", id);
                body.put("ok", result.ok);
                body.put("error", result.error);
                body.put("data", result.data);
                String base = KyrosPrefs.getBackendUrl(this);
                Map<String, String> headers = new HashMap<>();
                headers.put("Origin", base);
                KyrosHttp.postJson(base + "/api/accessibility/result", body, headers, 1200, 1200);
            } catch (Exception ignored) {
            }
        });
    }

    @Override
    public void onInterrupt() {
        active = false;
        macroCancelled = true;
    }

    @Override
    public void onDestroy() {
        active = false;
        macroCancelled = true;
        if (instance == this) {
            instance = null;
        }
        executor.shutdownNow();
        super.onDestroy();
    }
}
