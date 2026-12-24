package com.sandeep.kyros;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.Handler;
import android.os.Looper;
import android.text.TextUtils;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Hybrid conversation router:
 *  - Online: Gemini generateContent (configurable model/key/endpoint)
 *  - Offline: llama.cpp OpenAI-compatible endpoint or user supplied tunnel URL
 *  - Automatic mode tries online first then fails over to offline; manual mode obeys the user's choice
 *  - Last-resort loopback fallback through the Termux Kyros backend when automatic mode is active
 *  - Drives the native orb state machine: Idle -> Thinking -> Speaking -> Idle
 */
public class ConversationProviderRouter {
    public static final String PROVIDER_GEMINI = "online";
    public static final String PROVIDER_LOCAL = "offline";
    public static final String PROVIDER_ONLINE = PROVIDER_GEMINI;
    public static final String PROVIDER_OFFLINE = PROVIDER_LOCAL;
    public static final String PROVIDER_BACKEND = "kyros-backend";

    private static final String SYSTEM_PROMPT =
            "You are KYROS, a concise, calm J.A.R.V.I.S.-style personal AI assistant for Mr. Sandeep Kumar. "
                    + "Answer clearly in 1 to 3 short sentences for spoken use. "
                    + "Never apologize with 'Sorry sir, I have...' — answer directly or state briefly what is missing.";
    private static final String[] GEMINI_FAILOVER_MODELS = new String[] {
            "gemini-3.5-flash-lite",
            "gemini-3.1-flash-lite",
            "gemini-flash-lite-latest"
    };
    private static final long SPEAKING_VISIBLE_MS = 1200L;

    public static final class Message {
        public final String role;
        public final String content;

        public Message(String role, String content) {
            this.role = role == null ? "user" : role;
            this.content = content == null ? "" : content;
        }
    }

    public static final class Result {
        public final boolean ok;
        public final String text;
        public final String provider;
        public final String model;
        public final boolean failover;
        public final String error;
        public final String openUrl;

        public Result(boolean ok, String text, String provider, String model, boolean failover, String error) {
            this(ok, text, provider, model, failover, error, "");
        }

        public Result(boolean ok, String text, String provider, String model, boolean failover, String error, String openUrl) {
            this.ok = ok;
            this.text = text == null ? "" : text;
            this.provider = provider == null ? "" : provider;
            this.model = model == null ? "" : model;
            this.failover = failover;
            this.error = error == null ? "" : error;
            this.openUrl = openUrl == null ? "" : openUrl;
        }

        public static Result success(String text, String provider, String model, boolean failover) {
            return new Result(true, text, provider, model, failover, "", "");
        }

        public static Result success(String text, String provider, String model, boolean failover, String openUrl) {
            return new Result(true, text, provider, model, failover, "", openUrl);
        }

        public static Result failure(String provider, String error, boolean failover) {
            return new Result(false, "", provider, "", failover, error == null ? "Request failed." : error, "");
        }

        public JSONObject toJson() {
            JSONObject obj = new JSONObject();
            try {
                obj.put("ok", ok);
                obj.put("text", text);
                obj.put("provider", provider);
                obj.put("model", model);
                obj.put("failover", failover);
                obj.put("error", error);
                if (!openUrl.isEmpty()) {
                    obj.put("open_url", openUrl);
                }
            } catch (Exception ignored) {
            }
            return obj;
        }
    }

    public interface Callback {
        void onResult(Result result);
    }

    private final Context appContext;
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final AtomicInteger generation = new AtomicInteger(0);
    private volatile Future<?> activeFuture;
    private volatile boolean cancelled = false;

    public ConversationProviderRouter(Context context) {
        this.appContext = context.getApplicationContext();
    }

    public void ask(String prompt, List<Message> history, Callback callback) {
        askInternal(prompt, history, null, callback);
    }

    /** Manual provider override for one request ("online" or "offline"); bypasses mode selection. */
    public void askWithProvider(String prompt, List<Message> history, String forcedProvider, Callback callback) {
        askInternal(prompt, history, forcedProvider, callback);
    }

    private void askInternal(final String prompt, final List<Message> history,
                             final String forcedProvider, final Callback callback) {
        final String text = prompt == null ? "" : prompt.trim();
        final Callback safeCallback = callback == null ? result -> { } : callback;
        if (text.isEmpty()) {
            mainHandler.post(() -> safeCallback.onResult(Result.failure("", "Message is required.", false)));
            return;
        }
        if (KyrosRuntime.isCallActive()) {
            mainHandler.post(() -> safeCallback.onResult(
                    Result.failure("", "Muted during an active or ringing call.", false)));
            return;
        }
        cancelled = false;
        final int requestId = generation.incrementAndGet();
        if (activeFuture != null) {
            activeFuture.cancel(true);
        }
        KyrosRuntime.setOrbState(OrbState.THINKING);
        final List<Message> safeHistory = history == null ? new ArrayList<>() : new ArrayList<>(history);
        activeFuture = executor.submit(() -> {
            Result result = runRouting(text, safeHistory, forcedProvider);
            if (cancelled || requestId != generation.get()) {
                return;
            }
            final Result finalResult = result;
            mainHandler.post(() -> {
                if (cancelled || requestId != generation.get()) {
                    return;
                }
                if (finalResult.ok) {
                    KyrosRuntime.setOrbState(OrbState.SPEAKING);
                    mainHandler.postDelayed(() -> {
                        if (requestId == generation.get() && KyrosRuntime.getOrbState() == OrbState.SPEAKING) {
                            KyrosRuntime.setOrbState(OrbState.IDLE);
                        }
                    }, SPEAKING_VISIBLE_MS);
                } else {
                    KyrosRuntime.setOrbState(OrbState.IDLE);
                }
                safeCallback.onResult(finalResult);
            });
        });
    }

    /** Abort an in-flight chat request (used when the device is shaken or a call arrives). */
    public void cancel() {
        cancelled = true;
        generation.incrementAndGet();
        Future<?> future = activeFuture;
        if (future != null) {
            future.cancel(true);
        }
        mainHandler.post(() -> KyrosRuntime.setOrbState(OrbState.IDLE));
    }

    private Result runRouting(String prompt, List<Message> history, String forcedProvider) {
        // Screen/chat reading, chaining (screen -> notes) and screen-aware actions need the
        // backend HUD route so it can fetch fresh Accessibility nodes and inject them safely.
        if (NeedleToolRouter.needsScreenContext(prompt)) {
            Result screenBackend = askKyrosBackend(prompt, false);
            if (screenBackend.ok) {
                return screenBackend;
            }
        }
        String mode = forcedProvider != null
                ? KyrosPrefs.MODE_MANUAL
                : KyrosPrefs.getProviderMode(appContext);
        String manualProvider = forcedProvider != null
                ? normalizeProvider(forcedProvider)
                : normalizeProvider(KyrosPrefs.getPreferredProvider(appContext));

        if (KyrosPrefs.MODE_MANUAL.equalsIgnoreCase(mode)) {
            if (PROVIDER_ONLINE.equals(manualProvider)) {
                if (TextUtils.isEmpty(KyrosPrefs.getGeminiApiKey(appContext).trim())) {
                    Result backend = askKyrosBackend(prompt, false);
                    if (backend.ok) {
                        return backend;
                    }
                }
                return askGemini(prompt, history, false);
            }
            return askOffline(prompt, history, false);
        }

        // Automatic failover:
        // 1) Native Gemini if a key + network exist directly in KyrosPrefs
        // 2) Loopback Termux KYROS backend (SecretStore Gemini + Needle 3 + SQLite history sync)
        // 3) Direct local llama.cpp offline endpoint (:8080)
        List<String> errors = new ArrayList<>();
        boolean attemptedOnline = false;
        boolean failover = false;
        boolean onlineConfigured = !TextUtils.isEmpty(KyrosPrefs.getGeminiApiKey(appContext).trim())
                && hasNetwork();
        if (onlineConfigured) {
            attemptedOnline = true;
            Result online = askGemini(prompt, history, false);
            if (online.ok) {
                return online;
            }
            errors.add("online: " + online.error);
            failover = true;
        }

        Result backend = askKyrosBackend(prompt, failover);
        if (backend.ok) {
            return backend;
        }
        errors.add("backend: " + backend.error);

        Result offline = askOffline(prompt, history, failover || attemptedOnline);
        if (offline.ok) {
            return offline;
        }
        errors.add("offline: " + offline.error);
        return Result.failure("", TextUtils.join(" | ", errors), true);
    }

    private String normalizeProvider(String provider) {
        return KyrosPrefs.PROVIDER_OFFLINE.equalsIgnoreCase(provider)
                ? PROVIDER_OFFLINE : PROVIDER_ONLINE;
    }

    private boolean isDeprecatedGeminiModel(String model) {
        if (model == null) return true;
        String m = model.trim().toLowerCase();
        return m.isEmpty()
                || m.equals("gemini-2.5-flash")
                || m.equals("gemini-2.5-flash-lite")
                || m.equals("gemini-2.0-flash")
                || m.equals("gemini-3.8-flash")
                || m.equals("gemini-3.6-flash")
                || m.equals("gemini-3.7-flash")
                || m.equals("gemini-4-argon")
                || m.equals("gemini-4-hydrogen");
    }

    private Result askGemini(String prompt, List<Message> history, boolean failover) {
        String apiKey = KyrosPrefs.getGeminiApiKey(appContext).trim();
        if (apiKey.isEmpty()) {
            return Result.failure(PROVIDER_GEMINI, "Gemini API key is not configured.", failover);
        }
        if (!hasNetwork()) {
            return Result.failure(PROVIDER_GEMINI, "No network connection.", failover);
        }
        List<String> candidatesToTry = new ArrayList<>();
        String selected = KyrosPrefs.getGeminiModel(appContext);
        if (!isDeprecatedGeminiModel(selected)) {
            candidatesToTry.add(selected);
        }
        for (String fb : GEMINI_FAILOVER_MODELS) {
            if (!candidatesToTry.contains(fb)) {
                candidatesToTry.add(fb);
            }
        }
        Result lastFail = Result.failure(PROVIDER_GEMINI, "Gemini request failed.", failover);
        for (String model : candidatesToTry) {
            lastFail = askGeminiSingle(apiKey, model, prompt, history, failover);
            if (lastFail.ok) {
                return lastFail;
            }
            if (!lastFail.error.startsWith("HTTP 404")
                    && !lastFail.error.startsWith("HTTP 429")
                    && !lastFail.error.startsWith("HTTP 503")) {
                break;
            }
        }
        return lastFail;
    }

    private Result askGeminiSingle(String apiKey, String model, String prompt, List<Message> history, boolean failover) {
        String url = geminiUrl(model);
        String failModel = model;
        try {
            JSONObject payload = new JSONObject();
            JSONObject systemInstruction = new JSONObject();
            JSONArray sysParts = new JSONArray();
            sysParts.put(new JSONObject().put("text", SYSTEM_PROMPT));
            systemInstruction.put("parts", sysParts);
            payload.put("system_instruction", systemInstruction);

            JSONArray contents = new JSONArray();
            int limit = KyrosPrefs.getRecentHistoryLimit(appContext);
            int start = Math.max(0, history.size() - limit);
            for (int i = start; i < history.size(); i++) {
                Message msg = history.get(i);
                if (msg == null || TextUtils.isEmpty(msg.content)) {
                    continue;
                }
                JSONObject content = new JSONObject();
                content.put("role", "assistant".equalsIgnoreCase(msg.role) ? "model" : "user");
                JSONArray parts = new JSONArray();
                parts.put(new JSONObject().put("text", msg.content));
                content.put("parts", parts);
                contents.put(content);
            }
            JSONObject userContent = new JSONObject();
            userContent.put("role", "user");
            JSONArray userParts = new JSONArray();
            userParts.put(new JSONObject().put("text", prompt));
            userContent.put("parts", userParts);
            contents.put(userContent);
            payload.put("contents", contents);

            JSONObject config = new JSONObject();
            config.put("temperature", 0.5);
            config.put("maxOutputTokens", 512);
            payload.put("generationConfig", config);

            Map<String, String> headers = new HashMap<>();
            headers.put("x-goog-api-key", apiKey);
            KyrosHttp.Response response = KyrosHttp.postJson(url, payload, headers, 12000, 28000);
            JSONObject obj = response.json();
            if (!response.ok) {
                return Result.failure(PROVIDER_GEMINI,
                        "HTTP " + response.code + ": " + response.errorMessage("Gemini request failed."),
                        failover);
            }
            JSONArray candidates = obj.optJSONArray("candidates");
            if (candidates == null || candidates.length() == 0) {
                String blockReason = obj.optString("promptFeedback", "");
                return Result.failure(PROVIDER_GEMINI,
                        blockReason.isEmpty() ? "Gemini returned no candidates." : blockReason, failover);
            }
            JSONObject candidate = candidates.optJSONObject(0);
            if (candidate == null) {
                return Result.failure(PROVIDER_GEMINI, "Gemini returned an empty candidate.", failover);
            }
            JSONObject content = candidate.optJSONObject("content");
            JSONArray parts = content == null ? null : content.optJSONArray("parts");
            StringBuilder text = new StringBuilder();
            if (parts != null) {
                for (int i = 0; i < parts.length(); i++) {
                    JSONObject part = parts.optJSONObject(i);
                    if (part != null) {
                        String piece = part.optString("text", "");
                        if (!piece.isEmpty()) {
                            if (text.length() > 0) {
                                text.append('\n');
                            }
                            text.append(piece);
                        }
                    }
                }
            }
            String reply = text.toString().trim();
            if (reply.isEmpty()) {
                return Result.failure(PROVIDER_GEMINI, "Gemini response contained no text.", failover);
            }
            return Result.success(reply, PROVIDER_GEMINI, failModel, failover);
        } catch (Exception exc) {
            return Result.failure(PROVIDER_GEMINI,
                    exc.getMessage() == null ? exc.getClass().getSimpleName() : exc.getMessage(), failover);
        }
    }

    private Result askOffline(String prompt, List<Message> history, boolean failover) {
        String url = offlineUrl();
        String model = KyrosPrefs.getOfflineModel(appContext);
        try {
            JSONArray messages = new JSONArray();
            messages.put(new JSONObject().put("role", "system").put("content", SYSTEM_PROMPT));
            int limit = KyrosPrefs.getRecentHistoryLimit(appContext);
            int start = Math.max(0, history.size() - limit);
            for (int i = start; i < history.size(); i++) {
                Message msg = history.get(i);
                if (msg == null || TextUtils.isEmpty(msg.content)) {
                    continue;
                }
                String role = "assistant".equalsIgnoreCase(msg.role) ? "assistant" : "user";
                messages.put(new JSONObject().put("role", role).put("content", msg.content));
            }
            messages.put(new JSONObject().put("role", "user").put("content", prompt));

            JSONObject payload = new JSONObject();
            payload.put("model", model);
            payload.put("messages", messages);
            payload.put("max_tokens", 512);
            payload.put("temperature", 0.5);
            payload.put("stream", false);

            Map<String, String> headers = new HashMap<>();
            String apiKey = KyrosPrefs.getOfflineApiKey(appContext).trim();
            if (!apiKey.isEmpty()) {
                headers.put("Authorization", "Bearer " + apiKey);
            }
            KyrosHttp.Response response = KyrosHttp.postJson(url, payload, headers, 10000, 35000);
            JSONObject obj = response.json();
            if (!response.ok) {
                return Result.failure(PROVIDER_LOCAL,
                        "HTTP " + response.code + ": " + response.errorMessage("Offline request failed."),
                        failover);
            }
            String reply = "";
            JSONArray choices = obj.optJSONArray("choices");
            if (choices != null && choices.length() > 0) {
                JSONObject choice = choices.optJSONObject(0);
                if (choice != null) {
                    JSONObject message = choice.optJSONObject("message");
                    if (message != null) {
                        reply = message.optString("content", "").trim();
                    }
                    if (reply.isEmpty()) {
                        reply = choice.optString("text", "").trim();
                    }
                }
            }
            if (reply.isEmpty()) {
                return Result.failure(PROVIDER_LOCAL, "Offline model returned no text.", failover);
            }
            return Result.success(reply, PROVIDER_LOCAL, model, failover);
        } catch (Exception exc) {
            return Result.failure(PROVIDER_LOCAL,
                    exc.getMessage() == null ? exc.getClass().getSimpleName() : exc.getMessage(), failover);
        }
    }

    private Result askKyrosBackend(String prompt, boolean failover) {
        String base = KyrosPrefs.getBackendUrl(appContext).replaceAll("/+$", "");
        boolean voiceTriggered = WakeReceiver.SOURCE_OPENWAKEWORD.equals(KyrosRuntime.getLastWakeSource());
        try {
            JSONObject payload = new JSONObject();
            payload.put("message", prompt);
            payload.put("source", voiceTriggered ? "voice" : "text");
            payload.put("tts", voiceTriggered);
            Map<String, String> headers = new HashMap<>();
            headers.put("Origin", base);
            KyrosHttp.Response response = KyrosHttp.postJson(
                    base + "/api/hud/ask", payload, headers, 4000, 45000);
            JSONObject obj = response.json();
            String reply = obj.optString("kyros", "").trim();
            boolean ok = obj.optBoolean("ok", response.ok);
            if (!ok || reply.isEmpty()) {
                String err = obj.optString("error", "");
                if (err.isEmpty()) {
                    err = "HTTP " + response.code;
                }
                return Result.failure(PROVIDER_BACKEND, err, failover);
            }
            return Result.success(
                    reply,
                    PROVIDER_BACKEND,
                    obj.optString("model", "gemini-3.5-flash-lite"),
                    failover,
                    obj.optString("open_url", ""));
        } catch (Exception exc) {
            return Result.failure(PROVIDER_BACKEND,
                    exc.getMessage() == null ? exc.getClass().getSimpleName() : exc.getMessage(), failover);
        }
    }

    private String geminiUrl(String model) {
        String base = KyrosPrefs.getGeminiEndpoint(appContext).replaceAll("/+$", "");
        if (base.contains(":generateContent")) {
            return base;
        }
        if (base.endsWith("/models")) {
            return base + "/" + model + ":generateContent";
        }
        if (base.endsWith("/v1") || base.endsWith("/v1beta")) {
            return base + "/models/" + model + ":generateContent";
        }
        return base + "/models/" + model + ":generateContent";
    }

    private String offlineUrl() {
        String tunnel = KyrosPrefs.getOfflineTunnelUrl(appContext).trim();
        String base = tunnel.isEmpty() ? KyrosPrefs.getOfflineEndpoint(appContext) : tunnel;
        base = base.trim().replaceAll("/+$", "");
        if (base.endsWith("/chat/completions")) {
            return base;
        }
        if (base.endsWith("/v1")) {
            return base + "/chat/completions";
        }
        if (base.contains("/v1/")) {
            return base;
        }
        return base + "/v1/chat/completions";
    }

    private boolean hasNetwork() {
        try {
            ConnectivityManager cm = (ConnectivityManager) appContext.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) {
                return true;
            }
            Network network = cm.getActiveNetwork();
            if (network == null) {
                return false;
            }
            NetworkCapabilities caps = cm.getNetworkCapabilities(network);
            return caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
        } catch (Exception ignored) {
            return true;
        }
    }

    /** Returns a JSON summary of the current provider configuration for UI/reporting. */
    public JSONObject configurationJson() {
        JSONObject obj = new JSONObject();
        try {
            obj.put("mode", KyrosPrefs.getProviderMode(appContext));
            obj.put("preferred_provider", KyrosPrefs.getPreferredProvider(appContext));
            obj.put("gemini_model", KyrosPrefs.getGeminiModel(appContext));
            obj.put("gemini_configured", !TextUtils.isEmpty(KyrosPrefs.getGeminiApiKey(appContext).trim()));
            obj.put("offline_endpoint", KyrosPrefs.getOfflineEndpoint(appContext));
            obj.put("offline_tunnel_url", KyrosPrefs.getOfflineTunnelUrl(appContext));
            obj.put("offline_model", KyrosPrefs.getOfflineModel(appContext));
            obj.put("backend_url", KyrosPrefs.getBackendUrl(appContext));
            obj.put("call_confirmation_enabled", KyrosPrefs.isCallConfirmationEnabled(appContext));
            obj.put("messaging_confirmation_enabled", KyrosPrefs.isMessagingConfirmationEnabled(appContext));
        } catch (Exception ignored) {
        }
        return obj;
    }

    public void shutdown() {
        cancel();
        executor.shutdownNow();
    }
}
