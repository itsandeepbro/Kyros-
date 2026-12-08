package com.kyros.commandcenter;

import android.content.Context;
import android.content.Intent;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import android.net.Uri;
import android.provider.Settings;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Capacitor Plugin exposing KyrosAccessibilityService, native Android Intents,
 * and CameraManager Torch control directly to KYROS WebView (100% standalone, no Termux required).
 */
@CapacitorPlugin(name = "KyrosAccessibility")
public class KyrosAccessibilityPlugin extends Plugin {
    private static final Set<String> SAFE_INTENT_SCHEMES = new HashSet<>(
            Arrays.asList("https", "http", "youtube", "instagram", "whatsapp", "mailto", "tel")
    );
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
    public void openIntentUrl(PluginCall call) {
        String rawUrl = call.getString("url", "");
        if (rawUrl == null || rawUrl.trim().isEmpty()) {
            call.reject("url is required.");
            return;
        }
        try {
            Uri uri = Uri.parse(rawUrl.trim());
            String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase() : "";
            if (!SAFE_INTENT_SCHEMES.contains(scheme)) {
                call.reject("Blocked unsupported URI scheme: " + scheme);
                return;
            }
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("ok", true);
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Unable to launch Android Intent URL: " + ex.getMessage());
        }
    }

    @PluginMethod
    public void setTorch(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", true));
        try {
            CameraManager cameraManager = (CameraManager) getContext().getSystemService(Context.CAMERA_SERVICE);
            if (cameraManager == null) {
                JSObject ret = new JSObject();
                ret.put("ok", false);
                ret.put("message", "CameraManager is unavailable on this device.");
                call.resolve(ret);
                return;
            }
            String torchCameraId = null;
            for (String id : cameraManager.getCameraIdList()) {
                CameraCharacteristics chars = cameraManager.getCameraCharacteristics(id);
                Boolean hasFlash = chars.get(CameraCharacteristics.FLASH_INFO_AVAILABLE);
                Integer facing = chars.get(CameraCharacteristics.LENS_FACING);
                if (Boolean.TRUE.equals(hasFlash)
                        && (facing == null || facing == CameraCharacteristics.LENS_FACING_BACK)) {
                    torchCameraId = id;
                    break;
                }
            }
            if (torchCameraId == null) {
                JSObject ret = new JSObject();
                ret.put("ok", false);
                ret.put("message", "No rear camera flash detected on this device.");
                call.resolve(ret);
                return;
            }
            cameraManager.setTorchMode(torchCameraId, enabled);
            JSObject ret = new JSObject();
            ret.put("ok", true);
            ret.put("enabled", enabled);
            ret.put("message", enabled ? "Android torch turned ON." : "Android torch turned OFF.");
            call.resolve(ret);
        } catch (Exception ex) {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            ret.put("message", "Torch error: " + ex.getMessage());
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void openAppByPackage(PluginCall call) {
        String pkg = call.getString("packageName", "");
        if (pkg == null || pkg.trim().isEmpty()) {
            call.reject("packageName is required.");
            return;
        }
        // First try direct PackageManager launch (works even without Accessibility Service enabled!)
        try {
            Intent launchIntent = getContext().getPackageManager().getLaunchIntentForPackage(pkg.trim());
            if (launchIntent != null) {
                launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(launchIntent);
                JSObject ret = new JSObject();
                ret.put("ok", true);
                call.resolve(ret);
                return;
            }
        } catch (Exception ignored) {
            // Fall through to Accessibility Service launcher
        }
        KyrosAccessibilityService svc = KyrosAccessibilityService.getInstance();
        if (svc == null) {
            JSObject ret = new JSObject();
            ret.put("ok", false);
            call.resolve(ret);
            return;
        }
        JSObject ret = new JSObject();
        ret.put("ok", svc.openAppByPackage(pkg.trim()));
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
