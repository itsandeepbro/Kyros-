package com.sandeep.kyros;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.provider.Settings;

/**
 * Receives the Termux/Python wake-word broadcast and accelerometer shake wake events.
 *
 * adb/Termux contract:
 *   am broadcast -a com.sandeep.kyros.WAKE --es source "openwakeword" \
 *       -n com.sandeep.kyros/.WakeReceiver
 */
public class WakeReceiver extends BroadcastReceiver {
    public static final String ACTION_WAKE = "com.sandeep.kyros.WAKE";
    public static final String EXTRA_SOURCE = "source";
    public static final String SOURCE_OPENWAKEWORD = "openwakeword";
    public static final String SOURCE_SHAKE = "shake";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) {
            return;
        }
        String action = intent.getAction();
        if (action != null && !ACTION_WAKE.equals(action)
                && !KyrosOverlayService.ACTION_SHOW_WAKE.equals(action)) {
            return;
        }
        // Call-state observer: mute wake-word/TTS while a call is ringing or active.
        if (KyrosRuntime.isCallActive()) {
            return;
        }
        String source = intent.getStringExtra(EXTRA_SOURCE);
        if (source == null || source.trim().isEmpty()) {
            source = "unknown";
        }
        String mode = intent.getStringExtra(KyrosOverlayService.EXTRA_MODE);
        if (mode == null || mode.trim().isEmpty()) {
            mode = "small";
        }
        KyrosRuntime.setLastWakeSource(source);
        context.getApplicationContext();

        // Always start the service: even without overlay permission it registers the
        // accelerometer shake detector and its showWakePopup() path opens the popup activity.
        Intent serviceIntent = new Intent(context, KyrosOverlayService.class);
        serviceIntent.setAction(KyrosOverlayService.ACTION_SHOW_WAKE);
        serviceIntent.putExtra(EXTRA_SOURCE, source);
        serviceIntent.putExtra(KyrosOverlayService.EXTRA_MODE, mode);
        boolean serviceStarted = false;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(serviceIntent);
            } else {
                context.startService(serviceIntent);
            }
            serviceStarted = true;
        } catch (Exception exc) {
            serviceStarted = false;
        }
        if (!serviceStarted || !Settings.canDrawOverlays(context)) {
            // Android 12+ blocks startForegroundService() from background broadcast
            // receivers, and overlay permission may not be granted yet. Fall back to the
            // popup activity so the wake is never lost.
            try {
                Intent popup = new Intent(context, KyrosPopupActivity.class);
                popup.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                popup.putExtra("wake", true);
                popup.putExtra(EXTRA_SOURCE, source);
                popup.putExtra(KyrosOverlayService.EXTRA_MODE, mode);
                context.startActivity(popup);
            } catch (Exception ignored) {
            }
        }
    }

    /** Fires the exact same WAKE intent used by the Python openWakeWord bridge. */
    public static void dispatchWake(Context context, String source) {
        if (context == null || KyrosRuntime.isCallActive()) {
            return;
        }
        String cleanSource = source == null || source.trim().isEmpty() ? "unknown" : source.trim();
        KyrosRuntime.setLastWakeSource(cleanSource);
        Intent wake = new Intent(ACTION_WAKE);
        wake.setClassName(context.getPackageName(), WakeReceiver.class.getName());
        wake.putExtra(EXTRA_SOURCE, cleanSource);
        wake.putExtra(KyrosOverlayService.EXTRA_MODE, "small");
        context.sendBroadcast(wake);
    }
}
