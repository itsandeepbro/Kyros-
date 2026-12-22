package com.sandeep.kyros;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

/** Process-wide runtime flags shared between services, receivers, and tool routers. */
public final class KyrosRuntime {
    public interface OrbStateListener {
        void onOrbStateChanged(OrbState state);
    }

    private static volatile boolean callActive = false;
    private static volatile boolean micRecording = false;
    private static volatile boolean screenRecording = false;
    private static volatile boolean dnd = false;
    private static volatile boolean fullscreenGaming = false;
    private static volatile boolean abortRequested = false;
    private static volatile String lastWakeSource = "";
    private static volatile OrbState orbState = OrbState.IDLE;
    private static final CopyOnWriteArrayList<OrbStateListener> ORB_LISTENERS = new CopyOnWriteArrayList<>();

    private KyrosRuntime() {
    }

    public static boolean isCallActive() {
        return callActive;
    }

    public static void setCallActive(boolean active) {
        callActive = active;
    }

    public static boolean isMicRecording() {
        return micRecording;
    }

    public static boolean isScreenRecording() {
        return screenRecording;
    }

    public static boolean isDnd() {
        return dnd;
    }

    public static boolean isFullscreenGaming() {
        return fullscreenGaming;
    }

    public static boolean isPresenceGuardActive() {
        return callActive || micRecording || screenRecording || dnd || fullscreenGaming;
    }

    public static void updateActivityGuard(boolean call, boolean mic, boolean screen,
                                           boolean doNotDisturb, boolean gaming) {
        callActive = call;
        micRecording = mic;
        screenRecording = screen;
        dnd = doNotDisturb;
        fullscreenGaming = gaming;
    }

    public static void requestAbort() {
        abortRequested = true;
    }

    public static void clearAbort() {
        abortRequested = false;
    }

    public static boolean isAbortRequested() {
        return abortRequested;
    }

    public static String getLastWakeSource() {
        return lastWakeSource;
    }

    public static void setLastWakeSource(String source) {
        lastWakeSource = source == null ? "" : source;
    }

    public static OrbState getOrbState() {
        return orbState;
    }

    public static void setOrbState(OrbState state) {
        OrbState next = state == null ? OrbState.IDLE : state;
        if (orbState == next) {
            return;
        }
        orbState = next;
        for (OrbStateListener listener : ORB_LISTENERS) {
            listener.onOrbStateChanged(next);
        }
    }

    public static void addOrbStateListener(OrbStateListener listener) {
        if (listener != null && !ORB_LISTENERS.contains(listener)) {
            ORB_LISTENERS.add(listener);
            listener.onOrbStateChanged(orbState);
        }
    }

    public static void removeOrbStateListener(OrbStateListener listener) {
        if (listener != null) {
            ORB_LISTENERS.remove(listener);
        }
    }

    /** Test/diagnostic helper: only returns the configured orb labels. */
    public static List<String> orbLabels() {
        return java.util.Arrays.asList(
                OrbState.IDLE.label(),
                OrbState.LISTENING.label(),
                OrbState.THINKING.label(),
                OrbState.SPEAKING.label(),
                OrbState.EXECUTING.label()
        );
    }
}
