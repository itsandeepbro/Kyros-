package com.sandeep.kyros;

import android.content.Context;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.SystemClock;

/**
 * Accelerometer shake detector: 2.4g magnitude threshold with a hard 2500ms cooldown.
 * Shake fires the same WAKE intent as the openWakeWord bridge and aborts running tool macros.
 */
public class ShakeDetector implements SensorEventListener {
    public interface Listener {
        void onShake(float magnitudeG);
    }

    public static final float THRESHOLD_G = 2.4f;
    public static final long COOLDOWN_MS = 2500L;

    private final Context context;
    private final Listener listener;
    private SensorManager sensorManager;
    private Sensor accelerometer;
    private long lastShakeElapsedMs = 0L;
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
            // FASTEST catches short acceleration peaks that a 50 Hz game-rate
            // listener can miss on some devices.
            registered = sensorManager.registerListener(
                    this, accelerometer, SensorManager.SENSOR_DELAY_FASTEST);
            lastShakeElapsedMs = 0L;
        } catch (Exception ignored) {
            registered = false;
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
        lastShakeElapsedMs = now;
        if (listener != null) {
            listener.onShake(magnitudeG);
        }
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {
        // No-op.
    }
}
