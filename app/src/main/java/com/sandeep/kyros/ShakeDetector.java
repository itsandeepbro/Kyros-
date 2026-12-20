package com.sandeep.kyros;

import android.content.Context;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.SystemClock;

/**
 * Accelerometer shake detector tuned for Android 12+ / targetSdk 34 devices:
 * uses SENSOR_DELAY_GAME (falling back cleanly to SENSOR_DELAY_UI) so it never
 * fails on high-rate sensor permission guards, and triggers on either two quick
 * shake peaks (>= 1.85g within 700ms) or a single brisk flick (>= 2.35g).
 */
public class ShakeDetector implements SensorEventListener {
    public interface Listener {
        void onShake(float magnitudeG);
    }

    public static final float THRESHOLD_G = 1.85f;
    public static final float SINGLE_FLICK_G = 2.35f;
    public static final long COOLDOWN_MS = 2200L;
    private static final long SHAKE_WINDOW_MS = 700L;
    private static final long MIN_PEAK_GAP_MS = 80L;

    private final Context context;
    private final Listener listener;
    private SensorManager sensorManager;
    private Sensor accelerometer;
    private long lastShakeElapsedMs = 0L;
    private long windowStartElapsedMs = 0L;
    private long lastPeakElapsedMs = 0L;
    private int peakCount = 0;
    private boolean registered = false;

    public ShakeDetector(Context context, Listener listener) {
        this.context = context.getApplicationContext();
        this.listener = listener;
    }

    public void start() {
        if (registered) {
            return;
        }
        try {
            sensorManager = (SensorManager) context.getSystemService(Context.SENSOR_SERVICE);
            if (sensorManager == null) {
                return;
            }
            accelerometer = sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
            if (accelerometer == null) {
                return;
            }
            registered = registerAtRate(SensorManager.SENSOR_DELAY_GAME);
            if (!registered) {
                registered = registerAtRate(SensorManager.SENSOR_DELAY_UI);
            }
            lastShakeElapsedMs = 0L;
            windowStartElapsedMs = 0L;
            lastPeakElapsedMs = 0L;
            peakCount = 0;
        } catch (Exception ignored) {
            registered = false;
        }
    }

    private boolean registerAtRate(int samplingPeriodUs) {
        try {
            return sensorManager.registerListener(this, accelerometer, samplingPeriodUs);
        } catch (SecurityException | IllegalArgumentException ignored) {
            return false;
        }
    }

    public void stop() {
        if (sensorManager != null) {
            try {
                sensorManager.unregisterListener(this);
            } catch (Exception ignored) {
            }
        }
        registered = false;
    }

    public boolean isRegistered() {
        return registered;
    }

    @Override
    public void onSensorChanged(SensorEvent event) {
        if (event == null || event.sensor == null
                || event.sensor.getType() != Sensor.TYPE_ACCELEROMETER) {
            return;
        }
        float x = event.values[0];
        float y = event.values[1];
        float z = event.values[2];
        float magnitudeG = (float) (Math.sqrt(x * x + y * y + z * z) / SensorManager.GRAVITY_EARTH);
        if (magnitudeG < THRESHOLD_G) {
            return;
        }
        long now = SystemClock.elapsedRealtime();
        if (lastShakeElapsedMs != 0L && (now - lastShakeElapsedMs) < COOLDOWN_MS) {
            return;
        }
        if (windowStartElapsedMs == 0L || (now - windowStartElapsedMs) > SHAKE_WINDOW_MS) {
            windowStartElapsedMs = now;
            lastPeakElapsedMs = now;
            peakCount = 1;
        } else if ((now - lastPeakElapsedMs) >= MIN_PEAK_GAP_MS) {
            lastPeakElapsedMs = now;
            peakCount++;
        }

        if (magnitudeG >= SINGLE_FLICK_G || peakCount >= 2) {
            lastShakeElapsedMs = now;
            windowStartElapsedMs = 0L;
            lastPeakElapsedMs = 0L;
            peakCount = 0;
            if (listener != null) {
                listener.onShake(magnitudeG);
            }
        }
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {
        // No-op.
    }
}
