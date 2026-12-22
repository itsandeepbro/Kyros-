package com.sandeep.kyros;

import android.annotation.TargetApi;
import android.app.AppOpsManager;
import android.app.NotificationManager;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.media.AudioManager;
import android.media.AudioRecordingConfiguration;
import android.media.MediaRecorder;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;

import org.json.JSONObject;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Native presence guard observer: detects phone calls (MODE_IN_CALL / MODE_RINGTONE only,
 * MODE_IN_COMMUNICATION is intentionally ignored so WebView/audio apps do not false-mute),
 * microphone/screen recordings (AudioRecordingCallback, API 24+), DND interruption filter,
 * and best-effort fullscreen gaming. Posts the guard snapshot to the local backend.
 */
public class ActivityGuardObserver {
    public interface Listener {
        void onGuardChanged(GuardSnapshot snapshot);
    }

    public static final class GuardSnapshot {
        public final boolean callActive;
        public final boolean micRecording;
        public final boolean screenRecording;
        public final boolean dnd;
        public final boolean fullscreenGaming;
        public final boolean shouldSpeak;

        GuardSnapshot(boolean callActive, boolean micRecording, boolean screenRecording,
                      boolean dnd, boolean fullscreenGaming) {
            this.callActive = callActive;
            this.micRecording = micRecording;
            this.screenRecording = screenRecording;
            this.dnd = dnd;
            this.fullscreenGaming = fullscreenGaming;
            this.shouldSpeak = !(callActive || micRecording || screenRecording || dnd || fullscreenGaming);
        }

        public JSONObject toJson(String source) {
            JSONObject obj = new JSONObject();
            try {
                obj.put("call_active", callActive);
                obj.put("mic_recording", micRecording);
                obj.put("screen_recording", screenRecording);
                obj.put("dnd", dnd);
                obj.put("fullscreen_gaming", fullscreenGaming);
                obj.put("source", source == null ? "android" : source);
            } catch (Exception ignored) {
            }
            return obj;
        }
    }

    private static final long POLL_MS = 500L;
    private static final String[] GAME_PACKAGE_PREFIXES = new String[]{
            "com.tencent.ig", "com.pubg", "com.activision", "com.mojang.minecraftpe",
            "com.supercell", "com.epicgames", "com.riotgames", "com.gameloft",
            "com.ea.", "com.rockstargames", "com.kiloo", "com.dreamgames",
            "com.roblox.client", "com.vng", "com.garena"
    };

    private final Context context;
    private final Listener listener;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    private AudioManager audioManager;
    private NotificationManager notificationManager;
    private UsageStatsManager usageStatsManager;

    private boolean telephonyCallActive = false;
    private boolean micRecording = false;
    private boolean screenRecording = false;
    private boolean dnd = false;
    private boolean fullscreenGaming = false;
    private boolean started = false;
    private int lastFlags = -1;
    private Object recordingCallback;

    private final Runnable pollRunnable = new Runnable() {
        @Override
        public void run() {
            if (!started) {
                return;
            }
            evaluate();
            mainHandler.postDelayed(this, POLL_MS);
        }
    };

    public ActivityGuardObserver(Context context, Listener listener) {
        this.context = context.getApplicationContext();
        this.listener = listener;
    }

    public void start() {
        if (started) {
            return;
        }
        started = true;
        try {
            audioManager = (AudioManager) context.getSystemService(Context.AUDIO_SERVICE);
            notificationManager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                usageStatsManager = (UsageStatsManager) context.getSystemService(Context.USAGE_STATS_SERVICE);
            }
        } catch (Exception ignored) {
        }
        registerRecordingCallback();
        mainHandler.post(pollRunnable);
    }

    @TargetApi(Build.VERSION_CODES.N)
    private void registerRecordingCallback() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N || audioManager == null) {
            return;
        }
        try {
            AudioManager.AudioRecordingCallback callback = new AudioManager.AudioRecordingCallback() {
                @Override
                public void onRecordingConfigChanged(List<AudioRecordingConfiguration> configs) {
                    handleRecordingConfigs(configs);
                }
            };
            recordingCallback = callback;
            audioManager.registerAudioRecordingCallback(callback, mainHandler);
        } catch (Exception ignored) {
        }
    }

    private void unregisterRecordingCallback() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N || audioManager == null || recordingCallback == null) {
            return;
        }
        try {
            if (recordingCallback instanceof AudioManager.AudioRecordingCallback) {
                audioManager.unregisterAudioRecordingCallback(
                        (AudioManager.AudioRecordingCallback) recordingCallback);
            }
        } catch (Exception ignored) {
        }
        recordingCallback = null;
    }

    @TargetApi(Build.VERSION_CODES.N)
    void handleRecordingConfigs(List<AudioRecordingConfiguration> configs) {
        boolean mic = false;
        boolean screen = false;
        if (configs != null) {
            for (AudioRecordingConfiguration cfg : configs) {
                if (cfg == null) {
                    continue;
                }
                int source = cfg.getClientAudioSource();
                if (source == MediaRecorder.AudioSource.REMOTE_SUBMIX) {
                    screen = true;
                } else {
                    mic = true;
                }
            }
            if (!configs.isEmpty() && !mic && !screen) {
                mic = true;
            }
        }
        micRecording = mic;
        screenRecording = screen;
        evaluate();
    }

    /** Called by CallStateObserver whenever telephony ringing/off-hook changes. */
    public void updateCallState(boolean inCall) {
        telephonyCallActive = inCall;
        evaluate();
    }

    public void setFullscreenGaming(boolean gaming) {
        fullscreenGaming = gaming;
        evaluate();
    }

    private boolean isDndActive() {
        if (notificationManager == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
            return false;
        }
        try {
            int filter = notificationManager.getCurrentInterruptionFilter();
            return filter != NotificationManager.INTERRUPTION_FILTER_ALL
                    && filter != NotificationManager.INTERRUPTION_FILTER_UNKNOWN;
        } catch (Exception ignored) {
            return false;
        }
    }

    private boolean isCallAudioMode() {
        if (audioManager == null) {
            return false;
        }
        try {
            int mode = audioManager.getMode();
            // MODE_IN_COMMUNICATION is intentionally excluded (WebView/audio apps).
            return mode == AudioManager.MODE_IN_CALL || mode == AudioManager.MODE_RINGTONE;
        } catch (Exception ignored) {
            return false;
        }
    }

    private boolean hasUsageStatsPermission() {
        try {
            AppOpsManager appOps = (AppOpsManager) context.getSystemService(Context.APP_OPS_SERVICE);
            if (appOps == null) {
                return false;
            }
            int mode;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                mode = appOps.unsafeCheckOpNoThrow(
                        AppOpsManager.OPSTR_GET_USAGE_STATS,
                        android.os.Process.myUid(), context.getPackageName());
            } else {
                mode = appOps.checkOpNoThrow(
                        AppOpsManager.OPSTR_GET_USAGE_STATS,
                        android.os.Process.myUid(), context.getPackageName());
            }
            return mode == AppOpsManager.MODE_ALLOWED;
        } catch (Exception ignored) {
            return false;
        }
    }

    private boolean detectFullscreenGaming() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.LOLLIPOP || usageStatsManager == null) {
            return fullscreenGaming;
        }
        if (!hasUsageStatsPermission()) {
            return fullscreenGaming;
        }
        try {
            long now = System.currentTimeMillis();
            UsageEvents events = usageStatsManager.queryEvents(now - 10000L, now);
            if (events == null) {
                return false;
            }
            String lastPackage = "";
            boolean lastResumed = false;
            UsageEvents.Event event = new UsageEvents.Event();
            while (events.hasNextEvent()) {
                events.getNextEvent(event);
                int type = event.getEventType();
                if (type == UsageEvents.Event.MOVE_TO_FOREGROUND
                        || (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                        && type == UsageEvents.Event.ACTIVITY_RESUMED)) {
                    lastPackage = event.getPackageName() == null ? "" : event.getPackageName();
                    lastResumed = true;
                } else if (type == UsageEvents.Event.MOVE_TO_BACKGROUND
                        || (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                        && type == UsageEvents.Event.ACTIVITY_PAUSED)) {
                    if (lastPackage.equals(event.getPackageName())) {
                        lastResumed = false;
                    }
                }
            }
            if (!lastResumed || lastPackage.isEmpty() || lastPackage.equals(context.getPackageName())) {
                return false;
            }
            for (String prefix : GAME_PACKAGE_PREFIXES) {
                if (lastPackage.startsWith(prefix)) {
                    return true;
                }
            }
        } catch (Exception ignored) {
        }
        return false;
    }

    private void evaluate() {
        boolean call = telephonyCallActive || isCallAudioMode();
        dnd = isDndActive();
        fullscreenGaming = detectFullscreenGaming();
        int flags = (call ? 1 : 0)
                | (micRecording ? 2 : 0)
                | (screenRecording ? 4 : 0)
                | (dnd ? 8 : 0)
                | (fullscreenGaming ? 16 : 0);
        if (flags == lastFlags) {
            return;
        }
        lastFlags = flags;
        GuardSnapshot snapshot = new GuardSnapshot(call, micRecording, screenRecording, dnd, fullscreenGaming);
        if (listener != null) {
            listener.onGuardChanged(snapshot);
        }
        postGuardJson(snapshot);
    }

    private void postGuardJson(GuardSnapshot snapshot) {
        try {
            String base = KyrosPrefs.getBackendUrl(context).replaceAll("/+$", "");
            Map<String, String> headers = new HashMap<>();
            headers.put("Origin", base);
            headers.put("X-Kyros-Native", "1");
            KyrosHttp.postAsync(base + "/api/voice/guard", snapshot.toJson("android"), headers);
        } catch (Exception ignored) {
        }
    }

    public GuardSnapshot snapshot() {
        boolean call = telephonyCallActive || isCallAudioMode();
        return new GuardSnapshot(call, micRecording, screenRecording, dnd, fullscreenGaming);
    }

    public boolean isCallActive() {
        return telephonyCallActive || isCallAudioMode();
    }

    public void stop() {
        started = false;
        mainHandler.removeCallbacks(pollRunnable);
        unregisterRecordingCallback();
    }
}
