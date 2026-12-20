package com.sandeep.kyros;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.text.TextUtils;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Bounded Needle 3 tool router for the native Kyros controller.
 *
 * Exactly ten tools are exposed:
 *   open_app, dial_contact, place_call, whatsapp_message, whatsapp_call,
 *   tap_xy, swipe, scroll, read_nodes, game_macro
 *
 * Safety: hard maxSteps = 15, duplicate-call loop guard, confirmation gates for
 * external calls/messages, and immediate abort on shake.
 */
public class NeedleToolRouter {
    public static final int MAX_STEPS = 15;
    public static final String TOOL_OPEN_APP = "open_app";
    public static final String TOOL_DIAL_CONTACT = "dial_contact";
    public static final String TOOL_PLACE_CALL = "place_call";
    public static final String TOOL_WHATSAPP_MESSAGE = "whatsapp_message";
    public static final String TOOL_WHATSAPP_CALL = "whatsapp_call";
    public static final String TOOL_TAP_XY = "tap_xy";
    public static final String TOOL_SWIPE = "swipe";
    public static final String TOOL_SCROLL = "scroll";
    public static final String TOOL_READ_NODES = "read_nodes";
    public static final String TOOL_GAME_MACRO = "game_macro";

    public static final Set<String> TOOL_NAMES = new LinkedHashSet<>(Arrays.asList(
            TOOL_OPEN_APP, TOOL_DIAL_CONTACT, TOOL_PLACE_CALL, TOOL_WHATSAPP_MESSAGE,
            TOOL_WHATSAPP_CALL, TOOL_TAP_XY, TOOL_SWIPE, TOOL_SCROLL, TOOL_READ_NODES,
            TOOL_GAME_MACRO
    ));

    public interface Callback {
        void onResult(ToolResult result);
    }

    public interface Listener {
        void onToolResult(ToolResult result);
    }

    public static final class ToolCall {
        public final String name;
        public final JSONObject arguments;

        public ToolCall(String name, JSONObject arguments) {
            this.name = name == null ? "" : name;
            this.arguments = arguments == null ? new JSONObject() : arguments;
        }

        public String signature() {
            return name + "|" + arguments.toString();
        }
    }

    public static final class ToolResult {
        public final boolean ok;
        public final boolean requiresConfirmation;
        public final boolean aborted;
        public final String tool;
        public final String message;
        public final JSONObject data;

        public ToolResult(boolean ok, boolean requiresConfirmation, boolean aborted,
                          String tool, String message, JSONObject data) {
            this.ok = ok;
            this.requiresConfirmation = requiresConfirmation;
            this.aborted = aborted;
            this.tool = tool == null ? "" : tool;
            this.message = message == null ? "" : message;
            this.data = data == null ? new JSONObject() : data;
        }

        public static ToolResult ok(String tool, String message, JSONObject data) {
            return new ToolResult(true, false, false, tool, message, data);
        }

        public static ToolResult fail(String tool, String message) {
            return new ToolResult(false, false, false, tool, message, new JSONObject());
        }

        public static ToolResult confirmation(String tool, String message, JSONObject data) {
            return new ToolResult(false, true, false, tool, message, data);
        }

        public static ToolResult aborted(String tool, String message) {
            return new ToolResult(false, false, true, tool, message, new JSONObject());
        }

        public JSONObject toJson() {
            JSONObject obj = new JSONObject();
            try {
                obj.put("ok", ok);
                obj.put("requires_confirmation", requiresConfirmation);
                obj.put("aborted", aborted);
                obj.put("tool", tool);
                obj.put("message", message);
                obj.put("data", data);
            } catch (Exception ignored) {
            }
            return obj;
        }
    }

    public static final class PendingConfirmation {
        public final String id;
        public final String tool;
        public final JSONObject arguments;
        public final String summary;
        List<ToolCall> remaining;
        String backendInstruction = "";

        PendingConfirmation(String tool, JSONObject arguments, String summary, List<ToolCall> remaining) {
            this.id = "confirm_" + UUID.randomUUID().toString().replace("-", "");
            this.tool = tool;
            this.arguments = arguments == null ? new JSONObject() : arguments;
            this.summary = summary == null ? "" : summary;
            this.remaining = remaining == null ? new ArrayList<>() : new ArrayList<>(remaining);
        }

        public JSONObject toJson() {
            JSONObject obj = new JSONObject();
            try {
                obj.put("id", id);
                obj.put("tool", tool);
                obj.put("arguments", arguments);
                obj.put("summary", summary);
            } catch (Exception ignored) {
            }
            return obj;
        }
    }

    private final Context appContext;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService ioExecutor = Executors.newSingleThreadExecutor();
    private final Map<String, Integer> callCounts = new HashMap<>();
    private final Listener listener;
    private volatile boolean aborted = false;
    private int stepCount = 0;
    private PendingConfirmation pendingConfirmation;

    private static final Map<String, String> APP_HINTS = new HashMap<>();

    static {
        APP_HINTS.put("youtube", "com.google.android.youtube");
        APP_HINTS.put("yt", "com.google.android.youtube");
        APP_HINTS.put("whatsapp", "com.whatsapp");
        APP_HINTS.put("whatsapp business", "com.whatsapp.w4b");
        APP_HINTS.put("chrome", "com.android.chrome");
        APP_HINTS.put("browser", "com.android.chrome");
        APP_HINTS.put("camera", "com.android.camera");
        APP_HINTS.put("settings", "com.android.settings");
        APP_HINTS.put("calculator", "com.google.android.calculator");
        APP_HINTS.put("clock", "com.google.android.deskclock");
        APP_HINTS.put("maps", "com.google.android.apps.maps");
        APP_HINTS.put("google maps", "com.google.android.apps.maps");
        APP_HINTS.put("gmail", "com.google.android.gm");
        APP_HINTS.put("spotify", "com.spotify.music");
        APP_HINTS.put("phone", "com.google.android.dialer");
        APP_HINTS.put("dialer", "com.google.android.dialer");
        APP_HINTS.put("messages", "com.google.android.apps.messaging");
        APP_HINTS.put("contacts", "com.google.android.contacts");
        APP_HINTS.put("files", "com.android.documentsui");
        APP_HINTS.put("play store", "com.android.vending");
        APP_HINTS.put("instagram", "com.instagram.android");
        APP_HINTS.put("telegram", "org.telegram.messenger");
        APP_HINTS.put("chatgpt", "com.openai.chatgpt");
        APP_HINTS.put("gemini", "com.google.android.apps.bard");
        APP_HINTS.put("antigem", "ai.antigem");
        APP_HINTS.put("termux", "com.termux");
        APP_HINTS.put("minecraft", "com.mojang.minecraftpe");
        APP_HINTS.put("rapido", "com.rapido.passenger");
        APP_HINTS.put("gallery", "com.google.android.apps.photos");
        APP_HINTS.put("calendar", "com.google.android.calendar");
        APP_HINTS.put("drive", "com.google.android.apps.docs");
    }

    public NeedleToolRouter(Context context) {
        this(context, null);
    }

    public NeedleToolRouter(Context context, Listener listener) {
        this.appContext = context.getApplicationContext();
        this.listener = listener;
    }

    public Set<String> getToolNames() {
        return new LinkedHashSet<>(TOOL_NAMES);
    }

    public int getStepCount() {
        return stepCount;
    }

    public boolean isAborted() {
        return aborted;
    }

    public PendingConfirmation getPendingConfirmation() {
        return pendingConfirmation;
    }

    public JSONObject getPendingConfirmationJson() {
        return pendingConfirmation == null ? new JSONObject() : pendingConfirmation.toJson();
    }

    /** True when the instruction is a device/UI automation request that Needle should handle. */
    public boolean matchesDeviceAction(String instruction) {
        if (instruction == null || instruction.trim().isEmpty()) {
            return false;
        }
        String clean = stripWakePrefix(instruction.trim());
        if (clean.isEmpty()) {
            return false;
        }
        if (!parseDeterministicCalls(clean).isEmpty()) {
            return true;
        }
        return looksLikeAutomation(clean);
    }

    /**
     * Broad but conservative automation classifier. It deliberately excludes general
     * questions so ordinary chat still reaches the hybrid LLM router.
     */
    private boolean looksLikeAutomation(String raw) {
        String clean = stripWakePrefix(raw).toLowerCase(Locale.ROOT);
        if (clean.isEmpty()) {
            return false;
        }
        return clean.matches("^(?:turn|switch)\\s+(?:on|off)\\b.*\\b(?:flashlight|torch|wifi|wi-fi|bluetooth|airplane|dnd|do not disturb)\\b.*$")
                || clean.matches("^(?:set|change|adjust|increase|decrease|mute|unmute|dim|brighten|maximize|minimize)\\b.*\\b(?:brightness|volume|sound|audio)\\b.*$")
                || clean.matches("^(?:vibrate|buzz)\\b.*$")
                || clean.matches("^(?:check|show|get|read|tell\\s+me|what(?:'s|\\s+is))\\b.*\\b(?:battery|charging|sensors?|accelerometer|gyroscope|magnetometer|clipboard|location|gps|notifications?|sms|texts?|messages?)\\b.*$")
                || clean.matches("^(?:take|capture|snap)\\s+(?:a\\s+)?(?:photo|picture|pic|selfie)\\b.*$")
                || clean.matches("^(?:read|check|show|get|list)\\s+(?:my\\s+)?(?:recent\\s+)?(?:sms|texts?|messages?)\\b.*$")
                || clean.matches("^(?:search|find|look\\s*up|play|watch)\\s+.+\\s+(?:on|in)\\s+\\S+.*$")
                || clean.matches("^(?:navigate|directions)\\s+to\\b.*$")
                || clean.matches("^(?:go\\s+home|go\\s+back|recent\\s+apps|take\\s+(?:a\\s+)?screenshot|lock\\s+(?:the\\s+)?screen|read\\s+(?:the\\s+)?screen|press\\s+(?:home|back))\\b.*$")
                || clean.matches("^(?:tap|click|press|swipe|scroll|type|write|subscribe)\\b.*$")
                || clean.matches("^(?:save|add|store)\\s+(?:a\\s+)?(?:new\\s+)?(?:contact|number)\\b.*$")
                || clean.matches("^(?:send|text)\\s+.*\\b(?:sms|message|whatsapp)\\b.*$")
                || clean.matches("^(?:open|launch|start)\\s+.+\\b(?:and|then)\\s+(?:search|play|find|watch)\\b.*$");
    }

    private String stripWakePrefix(String raw) {
        if (raw == null) {
            return "";
        }
        return raw.replaceFirst("(?i)^(?:hey\\s+kyros|kyros|please|can\\s+you|could\\s+you)\\s+", "").trim();
    }

    public void beginTask() {
        stepCount = 0;
        aborted = false;
        pendingConfirmation = null;
        callCounts.clear();
        KyrosRuntime.clearAbort();
        KyrosAccessibilityService service = KyrosAccessibilityService.getInstance();
        if (service != null) {
            service.abortMacro();
        }
    }

    /** Hard abort path used by ShakeDetector and the overlay STOP control. */
    public void abort(String reason) {
        aborted = true;
        pendingConfirmation = null;
        callCounts.clear();
        KyrosRuntime.requestAbort();
        KyrosAccessibilityService service = KyrosAccessibilityService.getInstance();
        if (service != null) {
            service.abortMacro();
        }
        KyrosRuntime.setOrbState(OrbState.IDLE);
        ToolResult result = ToolResult.aborted("", reason == null ? "Aborted." : reason);
        if (listener != null) {
            listener.onToolResult(result);
        }
    }

    /** Direct tool invocation used by the JS bridge and tests. */
    public void executeTool(String tool, JSONObject arguments, boolean userConfirmed, Callback callback) {
        if (tool == null || !TOOL_NAMES.contains(tool)) {
            finish(callback, ToolResult.fail(tool, "Unknown or unbounded tool: " + tool));
            return;
        }
        executeSingle(new ToolCall(tool, arguments), userConfirmed, true, callback);
    }

    /** Parses a natural-language instruction and executes a bounded sequence of tools. */
    public void routeInstruction(String instruction, Callback callback) {
        beginTask();
        String clean = instruction == null ? "" : instruction.trim();
        if (clean.isEmpty()) {
            finish(callback, ToolResult.fail("", "Instruction is required."));
            return;
        }
        List<ToolCall> calls = parseDeterministicCalls(clean);
        if (!calls.isEmpty()) {
            runSequence(calls, 0, callback);
            return;
        }
        queryNeedleAsync(clean, callsResult -> {
            if (aborted) {
                finish(callback, ToolResult.aborted("", "Aborted."));
                return;
            }
            if (!callsResult.isEmpty()) {
                runSequence(callsResult, 0, callback);
                return;
            }
            // Needle tools outside the ten bounded native UI tools (flashlight, volume,
            // battery, sensors, SMS, Accessibility queue, ...) execute through the
            // local Kyros backend / Needle microservice.
            executeBackendAutomation(clean, false, callback);
        });
    }

    public void confirmPending(String id, boolean approved, Callback callback) {
        PendingConfirmation pending = pendingConfirmation;
        if (pending == null) {
            finish(callback, ToolResult.fail("", "No pending confirmation."));
            return;
        }
        if (!TextUtils.isEmpty(id) && !id.equals(pending.id)) {
            finish(callback, ToolResult.fail(pending.tool, "Confirmation id does not match."));
            return;
        }
        pendingConfirmation = null;
        if (!approved) {
            KyrosRuntime.setOrbState(OrbState.IDLE);
            finish(callback, ToolResult.ok(pending.tool, "Cancelled " + pending.tool + ".", new JSONObject()));
            return;
        }
        if (!TextUtils.isEmpty(pending.backendInstruction)) {
            KyrosRuntime.setOrbState(OrbState.EXECUTING);
            executeBackendAutomation(pending.backendInstruction, true, callback);
            return;
        }
        ToolCall call = new ToolCall(pending.tool, pending.arguments);
        executeInternal(call, true, false, result -> {
            if (!result.ok) {
                finish(callback, result);
                return;
            }
            if (pending.remaining.isEmpty()) {
                finish(callback, result);
            } else {
                runSequence(pending.remaining, 0, callback);
            }
        });
    }

    private void executeSingle(ToolCall call, boolean userConfirmed, boolean countStep, Callback callback) {
        if (aborted || KyrosRuntime.isAbortRequested()) {
            finish(callback, ToolResult.aborted(call.name, "Aborted before execution."));
            return;
        }
        if (countStep) {
            if (stepCount >= MAX_STEPS) {
                aborted = true;
                finish(callback, ToolResult.aborted(call.name,
                        "Loop guard tripped: maxSteps=" + MAX_STEPS + "."));
                return;
            }
            stepCount++;
            int seen = callCounts.getOrDefault(call.signature(), 0) + 1;
            callCounts.put(call.signature(), seen);
            if (seen > 3) {
                aborted = true;
                finish(callback, ToolResult.aborted(call.name,
                        "Repeated tool-call loop detected; aborting."));
                return;
            }
        }
        if (toolRequiresConfirmation(call.name) && !userConfirmed) {
            String gateError = confirmationGateError(call.name);
            if (!gateError.isEmpty()) {
                finish(callback, ToolResult.fail(call.name, gateError));
                return;
            }
            pendingConfirmation = new PendingConfirmation(
                    call.name, call.arguments, confirmationSummary(call), new ArrayList<>());
            KyrosRuntime.setOrbState(OrbState.IDLE);
            ToolResult result = ToolResult.confirmation(call.name,
                    confirmationSummary(call) + " Confirm before execution.", pendingConfirmation.toJson());
            finish(callback, result);
            return;
        }
        executeInternal(call, userConfirmed, countStep, callback);
    }

    private void executeInternal(ToolCall call, boolean confirmed, boolean countStep, Callback callback) {
        if (aborted || KyrosRuntime.isAbortRequested()) {
            finish(callback, ToolResult.aborted(call.name, "Aborted before execution."));
            return;
        }
        KyrosRuntime.setOrbState(OrbState.EXECUTING);
        if (TOOL_OPEN_APP.equals(call.name)) {
            launchApp(call.arguments, callback);
            return;
        }
        if (TOOL_DIAL_CONTACT.equals(call.name)) {
            String target = targetOf(call.arguments);
            CallDispatcher.dialContact(appContext, target, result ->
                    finish(callback, fromCallResult(call.name, result)));
            return;
        }
        if (TOOL_PLACE_CALL.equals(call.name)) {
            if (!KyrosPrefs.isCallConfirmationEnabled(appContext)) {
                finish(callback, ToolResult.fail(call.name,
                        "Call confirmation is disabled in Kyros settings."));
                return;
            }
            CallDispatcher.placeCall(appContext, targetOf(call.arguments), true, result ->
                    finish(callback, fromCallResult(call.name, result)));
            return;
        }
        if (TOOL_WHATSAPP_MESSAGE.equals(call.name)) {
            String target = targetOf(call.arguments);
            String text = call.arguments.optString("text",
                    call.arguments.optString("message", call.arguments.optString("body", "")));
            CallDispatcher.whatsappMessage(appContext, target, text, true, result ->
                    finish(callback, fromCallResult(call.name, result)));
            return;
        }
        if (TOOL_WHATSAPP_CALL.equals(call.name)) {
            boolean video = call.arguments.optBoolean("video", false);
            CallDispatcher.whatsappCall(appContext, targetOf(call.arguments), video, true, result ->
                    finish(callback, fromCallResult(call.name, result)));
            return;
        }

        KyrosAccessibilityService service = KyrosAccessibilityService.getInstance();
        if (service == null || !service.isConnected()) {
            finish(callback, ToolResult.fail(call.name,
                    "Kyros Accessibility Service is not enabled in Android Settings."));
            return;
        }
        if (TOOL_TAP_XY.equals(call.name)) {
            float x = (float) call.arguments.optDouble("x", 0);
            float y = (float) call.arguments.optDouble("y", 0);
            service.tapXY(x, y, result -> finish(callback, fromAccessibilityResult(call.name, result)));
            return;
        }
        if (TOOL_SWIPE.equals(call.name)) {
            service.swipe(
                    (float) call.arguments.optDouble("x1", 0),
                    (float) call.arguments.optDouble("y1", 0),
                    (float) call.arguments.optDouble("x2", 0),
                    (float) call.arguments.optDouble("y2", 0),
                    call.arguments.optLong("duration", 280L),
                    result -> finish(callback, fromAccessibilityResult(call.name, result)));
            return;
        }
        if (TOOL_SCROLL.equals(call.name)) {
            String direction = call.arguments.optString("direction",
                    call.arguments.optString("value", "down"));
            service.scroll(direction, result -> finish(callback, fromAccessibilityResult(call.name, result)));
            return;
        }
        if (TOOL_READ_NODES.equals(call.name)) {
            service.readNodes(result -> finish(callback, fromAccessibilityResult(call.name, result)));
            return;
        }
        if (TOOL_GAME_MACRO.equals(call.name)) {
            JSONArray steps = call.arguments.optJSONArray("steps");
            if (steps == null) {
                steps = parseMacroSteps(call.arguments.optString("macro", ""));
            }
            if (steps == null || steps.length() == 0) {
                finish(callback, ToolResult.fail(call.name, "game_macro requires a steps array."));
                return;
            }
            service.runGameMacro(steps, result -> finish(callback, fromAccessibilityResult(call.name, result)));
            return;
        }
        finish(callback, ToolResult.fail(call.name, "Tool is not implemented."));
    }

    private String targetOf(JSONObject args) {
        return args.optString("target",
                args.optString("contact",
                        args.optString("number",
                                args.optString("phone",
                                        args.optString("phone_number",
                                                args.optString("contact_name", ""))))));
    }

    private boolean toolRequiresConfirmation(String tool) {
        return TOOL_PLACE_CALL.equals(tool)
                || TOOL_WHATSAPP_MESSAGE.equals(tool)
                || TOOL_WHATSAPP_CALL.equals(tool);
    }

    private String confirmationGateError(String tool) {
        if (TOOL_PLACE_CALL.equals(tool) && !KyrosPrefs.isCallConfirmationEnabled(appContext)) {
            return "Call confirmation is disabled in Kyros settings.";
        }
        if ((TOOL_WHATSAPP_MESSAGE.equals(tool) || TOOL_WHATSAPP_CALL.equals(tool))
                && !KyrosPrefs.isMessagingConfirmationEnabled(appContext)) {
            return "Messaging confirmation is disabled in Kyros settings.";
        }
        return "";
    }

    private String confirmationSummary(ToolCall call) {
        if (TOOL_PLACE_CALL.equals(call.name)) {
            return "Place a phone call to " + targetOf(call.arguments) + ".";
        }
        if (TOOL_WHATSAPP_MESSAGE.equals(call.name)) {
            return "Open a WhatsApp draft to " + targetOf(call.arguments) + ". Send is never tapped automatically.";
        }
        if (TOOL_WHATSAPP_CALL.equals(call.name)) {
            return "Start a WhatsApp " + (call.arguments.optBoolean("video", false) ? "video" : "voice")
                    + " call to " + targetOf(call.arguments) + ".";
        }
        return "Run " + call.name + ".";
    }

    private ToolResult fromCallResult(String tool, CallDispatcher.Result result) {
        if (result == null) {
            return ToolResult.fail(tool, "Call dispatcher returned no result.");
        }
        if (result.requiresConfirmation) {
            return ToolResult.confirmation(tool, result.message, result.toJson());
        }
        if (!result.ok) {
            return ToolResult.fail(tool, result.error);
        }
        return ToolResult.ok(tool, result.message, result.toJson());
    }

    private ToolResult fromAccessibilityResult(String tool, KyrosAccessibilityService.ActionResult result) {
        if (result == null) {
            return ToolResult.fail(tool, "Accessibility service returned no result.");
        }
        if (!result.ok) {
            return ToolResult.fail(tool, result.error);
        }
        return ToolResult.ok(tool, "Accessibility action completed.", result.data);
    }

    private void runSequence(List<ToolCall> calls, int index, Callback callback) {
        if (aborted) {
            finish(callback, ToolResult.aborted("", "Aborted."));
            return;
        }
        if (index >= calls.size()) {
            finish(callback, ToolResult.ok("", "Task complete.", new JSONObject()));
            return;
        }
        ToolCall call = calls.get(index);
        executeSingle(call, false, true, result -> {
            if (result.requiresConfirmation) {
                if (pendingConfirmation != null) {
                    pendingConfirmation.remaining = new ArrayList<>(calls.subList(index + 1, calls.size()));
                }
                finish(callback, result);
                return;
            }
            if (!result.ok) {
                finish(callback, result);
                return;
            }
            runSequence(calls, index + 1, callback);
        });
    }

    private List<ToolCall> parseDeterministicCalls(String raw) {
        List<ToolCall> out = new ArrayList<>();
        String clean = raw.trim();
        String lower = clean.toLowerCase(Locale.ROOT);
        clean = clean.replaceFirst("(?i)^(?:hey\\s+kyros|kyros|please|can\\s+you|could\\s+you)\\s+", "").trim();
        lower = clean.toLowerCase(Locale.ROOT);

        try {
            java.util.regex.Matcher m;

            m = java.util.regex.Pattern.compile(
                    "^(?:send\\s+)?whatsapp\\s+(?:message\\s+)?(?:to\\s+)?(.+?)(?:\\s+(?:saying|that|message)\\s+|\\s*:\\s*)(.+)$",
                    java.util.regex.Pattern.CASE_INSENSITIVE).matcher(clean);
            if (m.matches()) {
                String target = stripOnWhatsApp(m.group(1));
                out.add(new ToolCall(TOOL_WHATSAPP_MESSAGE,
                        new JSONObject().put("target", target).put("text", m.group(2).trim())));
                return out;
            }

            m = java.util.regex.Pattern.compile(
                    "^(?:send\\s+)?(?:a\\s+)?(?:whatsapp\\s+)?(?:message|text)\\s+(?:to\\s+)?(.+?)(?:\\s+(?:saying|that)\\s+|\\s*:\\s*)(.+)$",
                    java.util.regex.Pattern.CASE_INSENSITIVE).matcher(clean);
            if (m.matches()) {
                out.add(new ToolCall(TOOL_WHATSAPP_MESSAGE,
                        new JSONObject().put("target", stripOnWhatsApp(m.group(1)))
                                .put("text", m.group(2).trim())));
                return out;
            }

            m = java.util.regex.Pattern.compile(
                    "^(?:whatsapp|wa)\\s+(video\\s+)?call\\s+(?:to\\s+)?(.+)$",
                    java.util.regex.Pattern.CASE_INSENSITIVE).matcher(clean);
            if (m.matches()) {
                out.add(new ToolCall(TOOL_WHATSAPP_CALL,
                        new JSONObject().put("target", stripOnWhatsApp(m.group(2)))
                                .put("video", m.group(1) != null)));
                return out;
            }

            m = java.util.regex.Pattern.compile(
                    "^(video|voice)\\s+call\\s+(?:to\\s+)?(.+?)\\s+on\\s+(?:whatsapp|wa)$",
                    java.util.regex.Pattern.CASE_INSENSITIVE).matcher(clean);
            if (m.matches()) {
                out.add(new ToolCall(TOOL_WHATSAPP_CALL,
                        new JSONObject().put("target", m.group(2).trim())
                                .put("video", "video".equalsIgnoreCase(m.group(1)))));
                return out;
            }

            m = java.util.regex.Pattern.compile(
                    "^(?:call|dial)\\s+(.+?)\\s+on\\s+(?:whatsapp|wa)$",
                    java.util.regex.Pattern.CASE_INSENSITIVE).matcher(clean);
            if (m.matches()) {
                out.add(new ToolCall(TOOL_WHATSAPP_CALL,
                        new JSONObject().put("target", m.group(1).trim()).put("video", false)));
                return out;
            }

            m = java.util.regex.Pattern.compile("^dial\\s+(.+)$",
                    java.util.regex.Pattern.CASE_INSENSITIVE).matcher(clean);
            if (m.matches()) {
                out.add(new ToolCall(TOOL_DIAL_CONTACT,
                        new JSONObject().put("target", m.group(1).trim())));
                return out;
            }

            m = java.util.regex.Pattern.compile(
                    "^(?:place|make)\\s+(?:a\\s+)?(?:phone\\s+)?call\\s+(?:to\\s+)?(.+)$",
                    java.util.regex.Pattern.CASE_INSENSITIVE).matcher(clean);
            if (m.matches()) {
                out.add(new ToolCall(TOOL_PLACE_CALL,
                        new JSONObject().put("target", m.group(1).trim())));
                return out;
            }

            m = java.util.regex.Pattern.compile("^call\\s+(.+)$",
                    java.util.regex.Pattern.CASE_INSENSITIVE).matcher(clean);
            if (m.matches()) {
                out.add(new ToolCall(TOOL_PLACE_CALL,
                        new JSONObject().put("target", m.group(1).trim())));
                return out;
            }

            m = java.util.regex.Pattern.compile(
                    "^(?:tap|click|press)\\s+(?:at\\s+)?(\\d+(?:\\.\\d+)?)[,\\s]+(\\d+(?:\\.\\d+)?)$",
                    java.util.regex.Pattern.CASE_INSENSITIVE).matcher(clean);
            if (m.matches()) {
                out.add(new ToolCall(TOOL_TAP_XY, new JSONObject()
                        .put("x", Double.parseDouble(m.group(1)))
                        .put("y", Double.parseDouble(m.group(2)))));
                return out;
            }

            m = java.util.regex.Pattern.compile(
                    "^swipe\\s+(?:from\\s+)?(\\d+)[,\\s]+(\\d+)\\s+(?:to\\s+)?(\\d+)[,\\s]+(\\d+)(?:\\s+(\\d+))?$",
                    java.util.regex.Pattern.CASE_INSENSITIVE).matcher(clean);
            if (m.matches()) {
                JSONObject args = new JSONObject()
                        .put("x1", Integer.parseInt(m.group(1)))
                        .put("y1", Integer.parseInt(m.group(2)))
                        .put("x2", Integer.parseInt(m.group(3)))
                        .put("y2", Integer.parseInt(m.group(4)));
                if (m.group(5) != null) {
                    args.put("duration", Integer.parseInt(m.group(5)));
                }
                out.add(new ToolCall(TOOL_SWIPE, args));
                return out;
            }

            m = java.util.regex.Pattern.compile("^scroll\\s+(down|up|left|right)$",
                    java.util.regex.Pattern.CASE_INSENSITIVE).matcher(clean);
            if (m.matches()) {
                out.add(new ToolCall(TOOL_SCROLL,
                        new JSONObject().put("direction", m.group(1).toLowerCase(Locale.ROOT))));
                return out;
            }

            m = java.util.regex.Pattern.compile(
                    "^(?:read|dump|show)\\s+(?:the\\s+)?(?:screen|nodes|ui|hierarchy)$",
                    java.util.regex.Pattern.CASE_INSENSITIVE).matcher(clean);
            if (m.matches()) {
                out.add(new ToolCall(TOOL_READ_NODES, new JSONObject()));
                return out;
            }

            m = java.util.regex.Pattern.compile("^(?:game\\s+macro|macro)\\s+(.+)$",
                    java.util.regex.Pattern.CASE_INSENSITIVE).matcher(clean);
            if (m.matches()) {
                JSONArray steps = parseMacroSteps(m.group(1));
                if (steps != null && steps.length() > 0) {
                    out.add(new ToolCall(TOOL_GAME_MACRO, new JSONObject().put("steps", steps)));
                    return out;
                }
            }

            m = java.util.regex.Pattern.compile(
                    "^(?:open|launch|start)\\s+(?:the\\s+)?([a-z0-9 ._:-]+?)\\s+(?:app\\s+)?(?:and\\s+(?:then\\s+)?)?(?:search|find|look\\s*up|play|watch)\\s+(.+)$",
                    java.util.regex.Pattern.CASE_INSENSITIVE).matcher(clean);
            if (m.matches()) {
                out.add(new ToolCall(TOOL_OPEN_APP, new JSONObject()
                        .put("app", m.group(1).trim())
                        .put("query", m.group(2).trim())));
                return out;
            }

            m = java.util.regex.Pattern.compile(
                    "^(?:search|find|look\\s*up|play|watch)\\s+(.+?)\\s+(?:on|in)\\s+([a-z0-9 ._:-]+)$",
                    java.util.regex.Pattern.CASE_INSENSITIVE).matcher(clean);
            if (m.matches()) {
                out.add(new ToolCall(TOOL_OPEN_APP, new JSONObject()
                        .put("app", m.group(2).trim())
                        .put("query", m.group(1).trim())));
                return out;
            }

            m = java.util.regex.Pattern.compile(
                    "^(?:open|launch|start)\\s+(?:the\\s+)?(.+?)(?:\\s+app)?$",
                    java.util.regex.Pattern.CASE_INSENSITIVE).matcher(clean);
            if (m.matches()) {
                String app = m.group(1).trim();
                if (!app.isEmpty()) {
                    out.add(new ToolCall(TOOL_OPEN_APP, new JSONObject().put("app", app)));
                    return out;
                }
            }
        } catch (Exception ignored) {
        }
        return out;
    }

    private String stripOnWhatsApp(String target) {
        return target == null ? "" : target.replaceFirst(
                "(?i)\\s+on\\s+(?:whatsapp|wa)$", "").trim();
    }

    private JSONArray parseMacroSteps(String raw) {
        if (raw == null || raw.trim().isEmpty()) {
            return new JSONArray();
        }
        String clean = raw.trim();
        if (clean.startsWith("[")) {
            try {
                return new JSONArray(clean);
            } catch (Exception ignored) {
                return new JSONArray();
            }
        }
        JSONArray steps = new JSONArray();
        String[] parts = clean.split("\\s*,\\s*|\\s+then\\s+");
        for (String part : parts) {
            if (steps.length() >= MAX_STEPS) {
                break;
            }
            String token = part.trim().toLowerCase(Locale.ROOT);
            if (token.isEmpty()) {
                continue;
            }
            try {
                java.util.regex.Matcher tap = java.util.regex.Pattern.compile(
                        "^tap\\s+(\\d+)\\s+(\\d+)$").matcher(token);
                java.util.regex.Matcher swipe = java.util.regex.Pattern.compile(
                        "^swipe\\s+(\\d+)\\s+(\\d+)\\s+(\\d+)\\s+(\\d+)$").matcher(token);
                java.util.regex.Matcher wait = java.util.regex.Pattern.compile(
                        "^wait\\s+(\\d+)$").matcher(token);
                if (tap.matches()) {
                    steps.put(new JSONObject().put("action", "tap")
                            .put("x", Integer.parseInt(tap.group(1)))
                            .put("y", Integer.parseInt(tap.group(2))));
                } else if (swipe.matches()) {
                    steps.put(new JSONObject().put("action", "swipe")
                            .put("x1", Integer.parseInt(swipe.group(1)))
                            .put("y1", Integer.parseInt(swipe.group(2)))
                            .put("x2", Integer.parseInt(swipe.group(3)))
                            .put("y2", Integer.parseInt(swipe.group(4))));
                } else if (wait.matches()) {
                    steps.put(new JSONObject().put("action", "wait")
                            .put("ms", Integer.parseInt(wait.group(1))));
                }
            } catch (Exception ignored) {
            }
        }
        return steps;
    }

    private void queryNeedleAsync(String instruction, CallsCallback callback) {
        ioExecutor.execute(() -> {
            List<ToolCall> mapped = new ArrayList<>();
            try {
                JSONObject body = new JSONObject();
                String base = KyrosPrefs.getBackendUrl(appContext).replaceAll("/+$", "");
                body.put("prompt", instruction);
                body.put("execute", false);
                body.put("confidence_threshold", 0.30);
                body.put("protected_tools", new JSONArray().put("send_sms").put("make_phone_call"));
                KyrosHttp.Response response = KyrosHttp.postJson(
                        needleRouterUrl(), body,
                        java.util.Collections.singletonMap("Origin", base),
                        4000, 20000);
                JSONObject obj = response.json();
                boolean routed = response.ok && "needle".equals(obj.optString("routed", ""));
                JSONArray calls = obj.optJSONArray("function_calls");
                if (routed && calls != null) {
                    boolean complete = true;
                    for (int i = 0; i < calls.length(); i++) {
                        JSONObject call = calls.optJSONObject(i);
                        if (call == null) {
                            continue;
                        }
                        ToolCall mappedCall = mapNeedleCall(call, instruction);
                        if (mappedCall == null) {
                            // A backend-only tool (flashlight, battery, volume, ...) is in the
                            // sequence. Execute the whole request through the Needle router so
                            // the native tools are not silently dropped.
                            complete = false;
                            break;
                        }
                        mapped.add(mappedCall);
                    }
                    if (!complete) {
                        mapped.clear();
                    }
                }
            } catch (Exception ignored) {
            }
            List<ToolCall> finalMapped = mapped;
            mainHandler.post(() -> callback.onCalls(finalMapped));
        });
    }

    private interface CallsCallback {
        void onCalls(List<ToolCall> calls);
    }

    private ToolCall mapNeedleCall(JSONObject call, String originalInstruction) {
        String name = call.optString("name", "");
        JSONObject args = call.optJSONObject("arguments");
        if (args == null) {
            args = new JSONObject();
        }
        try {
            if (TOOL_NAMES.contains(name)) {
                return new ToolCall(name, args);
            }
            if ("open_android_app".equals(name)) {
                String app = args.optString("app_name", args.optString("app", ""));
                String query = args.optString("query", args.optString("search_query", ""));
                JSONObject openArgs = new JSONObject().put("app", app);
                if (!TextUtils.isEmpty(query)) {
                    openArgs.put("query", query);
                }
                return new ToolCall(TOOL_OPEN_APP, openArgs);
            }
            if ("make_phone_call".equals(name)) {
                String target = args.optString("phone_number", args.optString("contact_name", ""));
                return new ToolCall(TOOL_PLACE_CALL, new JSONObject().put("target", target));
            }
            if ("forward_to_accessibility_service".equals(name)) {
                String instruction = args.optString("instruction", originalInstruction);
                List<ToolCall> parsed = parseDeterministicCalls(instruction);
                // Global actions (home/back/screenshot/lock) are queued and executed by
                // KyrosAccessibilityService through the backend fallback below.
                return parsed.isEmpty() ? null : parsed.get(0);
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    private void launchApp(JSONObject args, Callback callback) {
        String raw = args.optString("app", args.optString("name", "")).trim();
        if (raw.isEmpty()) {
            finish(callback, ToolResult.fail(TOOL_OPEN_APP, "App name is required."));
            return;
        }
        String key = raw.toLowerCase(Locale.ROOT);
        String query = args.optString("query", args.optString("search_query", "")).trim();
        PackageManager pm = appContext.getPackageManager();
        Intent launch = null;
        String packageName = APP_HINTS.get(key);
        if (!TextUtils.isEmpty(packageName)) {
            if (!query.isEmpty()) {
                launch = buildInAppQueryIntent(packageName, key, query);
            }
            if (launch == null) {
                launch = pm.getLaunchIntentForPackage(packageName);
            }
        }
        if (launch == null) {
            String normalized = key.replaceAll("[^a-z0-9]", "");
            Intent launcherQuery = new Intent(Intent.ACTION_MAIN);
            launcherQuery.addCategory(Intent.CATEGORY_LAUNCHER);
            List<ResolveInfo> apps = pm.queryIntentActivities(launcherQuery, 0);
            String bestPackage = "";
            for (ResolveInfo info : apps) {
                if (info.activityInfo == null) {
                    continue;
                }
                CharSequence labelCs = info.loadLabel(pm);
                String label = labelCs == null ? "" : labelCs.toString().toLowerCase(Locale.ROOT);
                String pkg = info.activityInfo.packageName.toLowerCase(Locale.ROOT);
                String normalizedLabel = label.replaceAll("[^a-z0-9]", "");
                String normalizedPkg = pkg.replaceAll("[^a-z0-9]", "");
                if (label.equals(key) || normalizedLabel.equals(normalized)
                        || normalizedPkg.contains(normalized) || normalized.contains(normalizedPkg)) {
                    bestPackage = info.activityInfo.packageName;
                    break;
                }
                if (bestPackage.isEmpty() && normalizedLabel.contains(normalized)) {
                    bestPackage = info.activityInfo.packageName;
                }
            }
            if (!bestPackage.isEmpty()) {
                launch = pm.getLaunchIntentForPackage(bestPackage);
                packageName = bestPackage;
            }
        }
        if (launch == null) {
            finish(callback, ToolResult.fail(TOOL_OPEN_APP, "Could not resolve app: " + raw));
            return;
        }
        launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            appContext.startActivity(launch);
            JSONObject data = new JSONObject();
            data.put("app", raw);
            data.put("package", packageName == null ? "" : packageName);
            finish(callback, ToolResult.ok(TOOL_OPEN_APP, "Opened " + raw + ".", data));
        } catch (Exception exc) {
            finish(callback, ToolResult.fail(TOOL_OPEN_APP, "Could not open " + raw + ": " + exc.getMessage()));
        }
    }

    private Intent buildInAppQueryIntent(String packageName, String key, String query) {
        try {
            Intent view = new Intent(Intent.ACTION_VIEW);
            view.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            String pkg = packageName == null ? "" : packageName;
            String encoded = Uri.encode(query);
            if (pkg.contains("youtube")) {
                view.setData(Uri.parse("https://www.youtube.com/results?search_query=" + encoded));
            } else if (pkg.contains("spotify")) {
                view.setData(Uri.parse("spotify:search:" + encoded));
            } else if (pkg.contains("maps")) {
                view.setData(Uri.parse("geo:0,0?q=" + encoded));
            } else if (pkg.contains("chrome") || "browser".equals(key)) {
                view.setData(Uri.parse("https://www.google.com/search?q=" + encoded));
            } else if (pkg.contains("vending")) {
                view.setData(Uri.parse("market://search?q=" + encoded));
            } else if (pkg.contains("whatsapp")) {
                view.setData(Uri.parse("https://wa.me/?text=" + encoded));
            } else if (pkg.contains("settings")) {
                String action = settingsActionFor(query);
                if (action.isEmpty()) {
                    return null;
                }
                view.setAction(action);
                view.setData(null);
            } else {
                return null;
            }
            view.setPackage(pkg);
            return view;
        } catch (Exception ignored) {
            return null;
        }
    }

    private String settingsActionFor(String query) {
        String q = query == null ? "" : query.toLowerCase(Locale.ROOT);
        if (q.contains("wifi") || q.contains("wi-fi")) {
            return android.provider.Settings.ACTION_WIFI_SETTINGS;
        }
        if (q.contains("bluetooth")) {
            return android.provider.Settings.ACTION_BLUETOOTH_SETTINGS;
        }
        if (q.contains("display")) {
            return android.provider.Settings.ACTION_DISPLAY_SETTINGS;
        }
        if (q.contains("sound")) {
            return android.provider.Settings.ACTION_SOUND_SETTINGS;
        }
        if (q.contains("battery")) {
            return android.provider.Settings.ACTION_BATTERY_SAVER_SETTINGS;
        }
        if (q.contains("app")) {
            return android.provider.Settings.ACTION_APPLICATION_SETTINGS;
        }
        if (q.contains("storage")) {
            return android.provider.Settings.ACTION_INTERNAL_STORAGE_SETTINGS;
        }
        if (q.contains("accessibility")) {
            return android.provider.Settings.ACTION_ACCESSIBILITY_SETTINGS;
        }
        if (q.contains("location")) {
            return android.provider.Settings.ACTION_LOCATION_SOURCE_SETTINGS;
        }
        return "";
    }

    /**
     * The local Needle router microservice listens on port 8085 without auth, while the
     * main backend /api/device-action route requires a paired browser session. Native
     * overlays therefore talk to the loopback router directly.
     */
    private String needleRouterUrl() {
        String base = KyrosPrefs.getBackendUrl(appContext).trim();
        try {
            java.net.URI uri = java.net.URI.create(base);
            String host = uri.getHost();
            if (host == null || host.isEmpty()) {
                host = "127.0.0.1";
            }
            return "http://" + host + ":8085/device-action";
        } catch (Exception ignored) {
            return "http://127.0.0.1:8085/device-action";
        }
    }

    private void executeBackendAutomation(String instruction, boolean approved, Callback callback) {
        ioExecutor.execute(() -> {
            ToolResult result;
            try {
                String base = KyrosPrefs.getBackendUrl(appContext).replaceAll("/+$", "");
                JSONObject body = new JSONObject();
                body.put("prompt", instruction);
                body.put("execute", true);
                body.put("confidence_threshold", 0.30);
                if (!approved) {
                    body.put("protected_tools", new JSONArray().put("send_sms").put("make_phone_call"));
                }
                KyrosHttp.Response response = KyrosHttp.postJson(
                        needleRouterUrl(), body,
                        java.util.Collections.singletonMap("Origin", base),
                        4000, 20000);
                JSONObject obj = response.json();
                if (!response.ok || !obj.optBoolean("ok", false)) {
                    String err = obj.optString("error", "");
                    result = ToolResult.fail("needle",
                            err.isEmpty() ? "Needle 3 backend unreachable (HTTP " + response.code + ")." : err);
                } else if (obj.optBoolean("requires_approval", false)) {
                    JSONArray blocked = obj.optJSONArray("blocked_tools");
                    StringBuilder blockedBuilder = new StringBuilder();
                    if (blocked != null) {
                        for (int i = 0; i < blocked.length(); i++) {
                            if (blockedBuilder.length() > 0) {
                                blockedBuilder.append(", ");
                            }
                            blockedBuilder.append(blocked.optString(i));
                        }
                    }
                    String blockedText = blockedBuilder.length() == 0
                            ? "protected action" : blockedBuilder.toString();
                    JSONObject args = new JSONObject();
                    args.put("blocked_tools", blocked == null ? new JSONArray() : blocked);
                    PendingConfirmation pending = new PendingConfirmation(
                            "needle", args,
                            "Needle action requires confirmation: " + blockedText,
                            new ArrayList<>());
                    pending.backendInstruction = instruction;
                    pendingConfirmation = pending;
                    result = ToolResult.confirmation("needle",
                            "Confirm before running " + blockedText + ".", pending.toJson());
                } else if (!"needle".equals(obj.optString("routed", ""))) {
                    result = ToolResult.fail("needle",
                            "Needle 3 could not match this automation request.");
                } else {
                    String tool = "needle";
                    JSONArray calls = obj.optJSONArray("function_calls");
                    if (calls != null && calls.length() > 0) {
                        JSONObject first = calls.optJSONObject(0);
                        if (first != null) {
                            tool = first.optString("name", tool);
                        }
                    }
                    result = ToolResult.ok(tool, summarizeNeedleResults(obj), obj);
                }
            } catch (Exception exc) {
                result = ToolResult.fail("needle",
                        "Needle 3 backend error: " + (exc.getMessage() == null
                                ? exc.getClass().getSimpleName() : exc.getMessage()));
            }
            ToolResult finalResult = result;
            mainHandler.post(() -> finish(callback, finalResult));
        });
    }

    private String summarizeNeedleResults(JSONObject obj) {
        StringBuilder out = new StringBuilder();
        JSONArray results = obj.optJSONArray("results");
        if (results != null) {
            for (int i = 0; i < results.length(); i++) {
                JSONObject item = results.optJSONObject(i);
                if (item == null) {
                    continue;
                }
                String tool = item.optString("tool", "device_action");
                JSONObject output = item.optJSONObject("output");
                String detail = "";
                if (output != null) {
                    if (!output.optBoolean("ok", true)) {
                        detail = output.optString("error", output.optString("stderr", "failed"));
                    } else if (output.opt("data") != null) {
                        detail = output.opt("data").toString();
                    } else if (!TextUtils.isEmpty(output.optString("stdout", ""))) {
                        detail = output.optString("stdout", "");
                    } else if (!TextUtils.isEmpty(output.optString("state", ""))) {
                        detail = output.optString("state", "");
                    } else {
                        detail = output.toString();
                    }
                } else {
                    detail = item.optString("error", item.toString());
                }
                if (out.length() > 0) {
                    out.append("\n");
                }
                out.append(tool).append(": ").append(detail);
            }
        }
        if (out.length() == 0) {
            JSONArray calls = obj.optJSONArray("function_calls");
            if (calls != null && calls.length() > 0) {
                out.append("Needle 3 executed ").append(calls.length()).append(" action(s).");
            } else {
                out.append("Needle 3 completed the request.");
            }
        }
        return out.toString();
    }

    private void finish(Callback callback, ToolResult result) {
        if (listener != null && result != null) {
            listener.onToolResult(result);
        }
        if (result != null && !result.requiresConfirmation && !result.aborted) {
            KyrosRuntime.setOrbState(OrbState.IDLE);
        }
        if (callback != null) {
            if (Looper.myLooper() == Looper.getMainLooper()) {
                callback.onResult(result);
            } else {
                mainHandler.post(() -> callback.onResult(result));
            }
        }
    }

    public void shutdown() {
        abort("Router shutting down.");
        ioExecutor.shutdownNow();
    }
}
