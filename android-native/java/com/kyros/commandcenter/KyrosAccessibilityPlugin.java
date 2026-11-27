package com.kyros.commandcenter;

import android.content.Intent;
import android.provider.Settings;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Capacitor Plugin exposing KyrosAccessibilityService safely to KYROS WebView.
 */
@CapacitorPlugin(name = "KyrosAccessibility")
public class KyrosAccessibilityPlugin extends Plugin {
    private final ExecutorService executor = Executors.newSingleThreadExecutor();

    @PluginMethod
    public void isEnabled(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("enabled", KyrosAccessibilityService.isServiceConnected());
        call.resolve(ret);
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("opened", true);
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Unable to open Android Accessibility Settings: " + ex.getMessage());
        }
    }

    @PluginMethod
    public void openAppByPackage(PluginCall call) {
        KyrosAccessibilityService svc = KyrosAccessibilityService.getInstance();
        if (svc == null) {
            call.reject("KyrosAccessibilityService is not enabled.");
            return;
        }
        String pkg = call.getString("packageName", "");
        JSObject ret = new JSObject();
        ret.put("ok", svc.openAppByPackage(pkg));
        call.resolve(ret);
    }

    @PluginMethod
    public void getScreenTree(PluginCall call) {
        KyrosAccessibilityService svc = KyrosAccessibilityService.getInstance();
        if (svc == null) {
            call.reject("KyrosAccessibilityService is not enabled.");
            return;
        }
        JSObject ret = new JSObject();
        ret.put("nodes", svc.getScreenTree());
        call.resolve(ret);
    }

    @PluginMethod
    public void clickByText(PluginCall call) {
        KyrosAccessibilityService svc = KyrosAccessibilityService.getInstance();
        if (svc == null) {
            call.reject("KyrosAccessibilityService is not enabled.");
            return;
        }
        JSObject ret = new JSObject();
        ret.put("ok", svc.clickByText(call.getString("text", "")));
        call.resolve(ret);
    }

    @PluginMethod
    public void clickByContentDesc(PluginCall call) {
        KyrosAccessibilityService svc = KyrosAccessibilityService.getInstance();
        if (svc == null) {
            call.reject("KyrosAccessibilityService is not enabled.");
            return;
        }
        JSObject ret = new JSObject();
        ret.put("ok", svc.clickByContentDesc(call.getString("contentDesc", "")));
        call.resolve(ret);
    }

    @PluginMethod
    public void inputText(PluginCall call) {
        KyrosAccessibilityService svc = KyrosAccessibilityService.getInstance();
        if (svc == null) {
            call.reject("KyrosAccessibilityService is not enabled.");
            return;
        }
        JSObject ret = new JSObject();
        ret.put("ok", svc.inputText(call.getString("text", "")));
        call.resolve(ret);
    }

    @PluginMethod
    public void performScroll(PluginCall call) {
        KyrosAccessibilityService svc = KyrosAccessibilityService.getInstance();
        if (svc == null) {
            call.reject("KyrosAccessibilityService is not enabled.");
            return;
        }
        JSObject ret = new JSObject();
        ret.put("ok", svc.performScroll(call.getString("direction", "down")));
        call.resolve(ret);
    }

    @PluginMethod
    public void performGlobalAction(PluginCall call) {
        KyrosAccessibilityService svc = KyrosAccessibilityService.getInstance();
        if (svc == null) {
            call.reject("KyrosAccessibilityService is not enabled.");
            return;
        }
        JSObject ret = new JSObject();
        ret.put("ok", svc.performNamedGlobalAction(call.getString("action", "")));
        call.resolve(ret);
    }

    /**
     * Executes a bounded multi-step playbook (max 8 steps) with 4-second polling per step.
     */
    @PluginMethod
    public void executeSteps(PluginCall call) {
        KyrosAccessibilityService svc = KyrosAccessibilityService.getInstance();
        if (svc == null) {
            call.reject("KyrosAccessibilityService is not enabled.");
            return;
        }

        JSArray steps = call.getArray("steps");
        if (steps == null) {
            call.reject("steps array is required.");
            return;
        }

        executor.execute(() -> {
            int maxSteps = Math.min(8, steps.length());
            int completed = 0;
            JSONArray logs = new JSONArray();
            boolean allOk = true;
            String errorMsg = null;

            for (int i = 0; i < maxSteps; i++) {
                try {
                    JSONObject step = steps.getJSONObject(i);
                    String action = step.optString("action", "");
                    long timeoutMs = Math.min(4000L, Math.max(500L, step.optLong("timeoutMs", 4000L)));
                    long deadline = System.currentTimeMillis() + timeoutMs;
                    boolean stepOk = false;

                    while (System.currentTimeMillis() <= deadline) {
                        stepOk = runSingleStep(svc, action, step);
                        if (stepOk) break;
                        Thread.sleep(320L);
                    }

                    if (stepOk) {
                        completed++;
                        logs.put("Step " + (i + 1) + " OK: " + action);
                        Thread.sleep(500L);
                    } else {
                        allOk = false;
                        errorMsg = "Step " + (i + 1) + " (" + action + ") timed out after " + timeoutMs + "ms.";
                        logs.put(errorMsg);
                        break;
                    }
                } catch (Exception ex) {
                    allOk = false;
                    errorMsg = "Step " + (i + 1) + " error: " + ex.getMessage();
                    logs.put(errorMsg);
                    break;
                }
            }

            JSObject ret = new JSObject();
            ret.put("ok", allOk);
            ret.put("completedSteps", completed);
            ret.put("logs", logs);
            if (errorMsg != null) ret.put("error", errorMsg);
            call.resolve(ret);
        });
    }

    private boolean runSingleStep(KyrosAccessibilityService svc, String action, JSONObject step) {
        switch (action) {
            case "openApp":
                return svc.openAppByPackage(step.optString("packageName", ""));
            case "clickByText":
                return svc.clickByText(step.optString("text", ""));
            case "clickByContentDesc":
                return svc.clickByContentDesc(step.optString("contentDesc", ""));
            case "inputText":
                return svc.inputText(step.optString("text", ""));
            case "performScroll":
                return svc.performScroll(step.optString("direction", "down"));
            case "performGlobalAction":
                return svc.performNamedGlobalAction(step.optString("globalAction", ""));
            case "getScreenTree":
                return svc.getScreenTree().length() >= 0;
            default:
                return false;
        }
    }
}
